import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseMasterDatabaseWorkbook } from './databaseParser';
import { parseSalaryReportWorkbook } from './salaryReportParser';
import { extractPeriodFromRowsAndFilename, normalizeNik } from './schemaDetector';

test('normalizeNik trims whitespace and strips trailing .0 decimals', () => {
  assert.equal(normalizeNik(' 10045.0 '), '10045');
  assert.equal(normalizeNik('djs1002'), 'DJS1002');
  assert.equal(normalizeNik(202601), '202601');
});

test('extractPeriodFromRowsAndFilename parses Indonesian cut-off range and filename fallback', () => {
  const fromHeader = extractPeriodFromRowsAndFilename(
    [
      ['PT DINITO JAYA SAKTI'],
      ['SALARY REPORT'],
      ['Period : 21 Oktober 2026 - 20 November 2026'],
    ],
    'SALARY REPORT_TEMP.xlsx'
  );
  assert.equal(fromHeader.periodKey, '2026-11');
  assert.equal(fromHeader.periodLabel, 'November 2026');

  const fromFilename = extractPeriodFromRowsAndFilename(
    [['No header date']],
    'SALARY REPORT_03. MARET 2026.xlsx'
  );
  assert.equal(fromFilename.periodKey, '2026-03');
  assert.equal(fromFilename.month, 3);
});

test('parseMasterDatabaseWorkbook handles shifted header rows, sub-headers, completeness score, and RESIGNED sheet', () => {
  const wb = XLSX.utils.book_new();
  const activeAoa = [
    ['PT DINITO JAYA SAKTI - KAPUK PLANT'],
    ['DATABASE KARYAWAN MASTER 2026'],
    [],
    [
      'Employee code', 'Name', 'Gender', 'Education', 'Marital status', 'NPWP',
      'BPJS KESEHATAN', 'BPJS Ketenagakerjaan', 'Emergency Contact', 'Department',
      'Job Classification', 'Job position', 'Join date', 'Employment status',
      'Contract', '', 'Bank Info', '', '',
    ],
    [
      '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      'Effective date', 'Deadline date', 'Bank', 'Account Number', 'Bank account holder',
    ],
    [
      '1001.0', 'Andi Wijaya', 'L', 'SMA/SMK', 'Menikah', '92.111.222.4-034.000',
      '0002100011122', '2104001122', '081299887766', 'Produksi',
      'DIRECT LABOUR', 'Operator Produksi', '2024-01-15', 'PKWT',
      '2026-01-01', '2026-12-25', 'BCA', '5270112233.0', 'Andi Wijaya',
    ],
    [
      '1002.0', 'Siti Rahayu', 'P', '', 'Belum Menikah', '',
      '0002100099988', '', '', 'QC / QA',
      'INDIRECT', 'QC Inspector', '2025-05-01', 'PKWT',
      '2025-05-01', '2026-11-30', 'BCA', '5270445566', 'Siti Rahayu',
    ],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(activeAoa), 'DATA KARYAWAN');

  const resignedAoa = [
    ['Employee code', 'Name', 'Department', 'Job position', 'Join date', 'Last Date', 'Reason'],
    ['0901', 'Dedi Mulyadi', 'Injection', 'Operator', '2025-02-01', '2026-06-15', 'Mengundurkan Diri'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resignedAoa), 'RESIGNED');

  const parsed = parseMasterDatabaseWorkbook(wb, 'Data Karyawan_2026.xlsx', new Date('2026-12-09'));
  assert.equal(parsed.activeEmployees.length, 2);
  assert.equal(parsed.resignedEmployees.length, 1);

  const andi = parsed.activeEmployees[0];
  assert.equal(andi.employeeCode, '1001');
  assert.equal(andi.accountNumber, '5270112233');
  assert.equal(andi.completenessScore, 100);
  assert.equal(andi.contractDeadlineDate, '2026-12-25');

  const siti = parsed.activeEmployees[1];
  assert.equal(siti.completenessScore < 60, true);
  assert.equal(siti.missingFields.includes('NPWP'), true);
  assert.equal(siti.missingFields.includes('Pendidikan'), true);
});

test('parseSalaryReportWorkbook parses dual-table PAYROLL, Overall Cost variance, FAT sub-table, ABSENSI, LEMBUR, REVISI, BORONGAN, RESIGN', () => {
  const wb = XLSX.utils.book_new();

  // PAYROLL sheet with HR Table, TOTAL, Overall Cost block, and Hitung di FAT sub-table
  const payrollAoa = [
    ['PT DINITO JAYA SAKTI'],
    ['Period : 21 Oktober 2026 - 20 November 2026'],
    [
      'No', 'Employee ID', 'Name', 'Department', 'Job Position', 'Job Classification',
      'Employment Status', 'Basic Salary', 'Insentif', 'Overtime', 'Revisi',
      'BPJS Kesehatan Perusahaan (4%)', 'JHT Perusahaan (3,7%)', 'JKK (0,89%)', 'JKM(0,3%)',
      'Gross Salary', 'Potongan Kehadiran', 'Potongan Barang Hilang / Rusak',
      'BPJS Kesehatan Karyawan (1%)', 'JHT Pekerja (2%)', 'PPh21', 'Total Deduction',
      'Take Home Pay', 'Account Number',
    ],
    [
      1, '1001.0', 'Andi Wijaya', 'Produksi', 'Operator', 'DIRECT LABOUR',
      'PKWT', 5400000, 250000, 500000, 0,
      216000, 199800, 48060, 16200,
      6630060, 0, 50000,
      54000, 108000, 0, 212000,
      5938000, '5270112233',
    ],
    [
      2, '1002', 'Siti Rahayu', 'QC / QA', 'QC Inspector', 'INDIRECT',
      'PKWT', 5800000, 300000, 200000, 0,
      232000, 214600, 51620, 17400,
      6815620, 100000, 0,
      58000, 116000, 50000, 324000,
      5976000, '5270445566',
    ],
    ['TOTAL', '', '', '', '', '', '', 11200000, 550000, 700000, 0, 448000, 414400, 99680, 33600, 13445680],
    [],
    ['Overall Cost'],
    ['DIRECT LABOUR', 6730060], // Deliberate +100,000 variance
    ['INDIRECT LABOUR', 6815620],
    [],
    ['Hitung di FAT'],
    ['No', 'Employee ID', 'Name', 'Department', 'Job Position', 'Salary Scheme', 'Employment Status'],
    [1, '2001', 'Bambang FAT', 'Produksi', 'Supervisor', 'Hitung di FAT', 'PERMANENT'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(payrollAoa), 'PAYROLL');

  // ABSENSI sheet stopping before TOTAL & RATA-RATA
  const absensiAoa = [
    [
      'NIK', 'NAMA KARYAWAN', 'KATEGORI', 'GRUP', 'DEPARTMENT', 'STATUS',
      '21', '22', 'Shift 1', 'Shift 2', 'Shift 3', '½ Hari (D)', 'Actual Hari Kerja',
      'OFF', 'LHB', 'Cuti (CT)', 'Sakit Dokter (SD)', 'Kecelakaan Kerja (KK)',
      'Sakit (S)', 'Izin (I)', 'Alpa (A)', 'Target Hari Kerja', '% Kehadiran', 'Total Hari Potongan',
    ],
    [
      '1001', 'Andi Wijaya', 'DIRECT LABOUR', 'A', 'Produksi', 'PKWT',
      'S1', 'S1', 12, 6, 3, 0, 21, 8, 0, 0, 0, 1, 0, 0, 1, 22, 0.9545, 1,
    ],
    ['TOTAL & RATA-RATA', '', '', '', '', '', '', '', 12, 6, 3, 0, 21],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(absensiAoa), 'ABSENSI');

  // LEMBUR sheet ignoring trailing "Hitung di FAT" note in NIK column
  const lemburAoa = [
    [
      'NIK', 'Nama', 'Status', 'Gaji Pokok', 'Department', 'Job Position',
      'Overtime Description', 'Tanggal In', 'Jam IN', 'Tanggal Out', 'Jam Out',
      'Jumlah Jam -dengan Istirahat-', 'Jumlah Jam -tanpa Istirahat-', 'Jenis Lembur',
      'Jumlah Jam Dibayar', 'UPAH LEMBUR',
    ],
    [
      '1001', 'Andi Wijaya', 'PKWT', 5400000, 'Produksi', 'Operator',
      'Perbaikan mesin injection & ganti mould', '2026-11-10', '16:30', '2026-11-10', '20:30',
      4, 3, 'Hari Kerja', 5.5, 171676,
    ],
    [
      '2001', 'Bambang FAT', 'PERMANENT', 0, 'Produksi', 'Supervisor',
      'Pengawasan shift malam', '2026-11-11', '17:00', '2026-11-11', '19:00',
      2, 2, 'Hari Kerja', 3.5, 0,
    ],
    ['Hitung di FAT', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lemburAoa), 'LEMBUR');

  // BORONGAN PRODUKSI horizontal worker layout
  const boronganAoa = [
    ['TGL', 'Supriyadi', 'Tarsono', 'TOTAL'],
    ['2026-11-01', 150000, 140000, 290000],
    ['2026-11-02', 160000, 0, 160000],
    ['TOTAL', 310000, 140000, 450000],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(boronganAoa), 'BORONGAN PRODUKSI');

  const parsed = parseSalaryReportWorkbook(wb, 'SALARY REPORT_11. NOVEMBER 2026.xlsx');
  assert.equal(parsed.periodKey, '2026-11');
  assert.equal(parsed.payrollRecords.length, 3);
  assert.equal(parsed.payrollRecords.filter((p) => p.sourceType === 'HR_CALCULATED').length, 2);
  assert.equal(parsed.payrollRecords.filter((p) => p.sourceType === 'FAT_CALCULATED').length, 1);
  assert.equal(parsed.overallCost.varianceDirect, 100000);
  assert.equal(parsed.overallCost.varianceTotal, 100000);

  assert.equal(parsed.attendanceRecords.length, 1);
  assert.equal(parsed.attendanceRecords[0].attendancePct, 95.45);
  assert.equal(parsed.attendanceRecords[0].kkDays, 1);

  assert.equal(parsed.overtimeRecords.length, 2);
  assert.equal(parsed.overtimeRecords[0].isMultiplierCompliant, true);
  assert.equal(parsed.overtimeRecords[1].isFatZeroWage, true);

  assert.equal(parsed.boronganProduksi.length, 2);
  assert.equal(parsed.boronganProduksi[0].totalAmount, 310000);
  assert.equal(parsed.boronganProduksi[0].activeDays, 2);
});

test('parseShiftGroup accepts only Shift Regu A/B/C with optional sub-groups and excludes all non-shift labels', async () => {
  const { parseShiftGroup } = await import('./schemaDetector');

  assert.deepEqual(parseShiftGroup('A'), {
    isShiftGroup: true,
    baseGroup: 'A',
    subGroup: '',
    normalizedLabel: 'A',
  });
  assert.deepEqual(parseShiftGroup('B'), {
    isShiftGroup: true,
    baseGroup: 'B',
    subGroup: '',
    normalizedLabel: 'B',
  });
  assert.deepEqual(parseShiftGroup('C'), {
    isShiftGroup: true,
    baseGroup: 'C',
    subGroup: '',
    normalizedLabel: 'C',
  });
  assert.deepEqual(parseShiftGroup('a (operator)'), {
    isShiftGroup: true,
    baseGroup: 'A',
    subGroup: 'Operator',
    normalizedLabel: 'A (Operator)',
  });
  assert.deepEqual(parseShiftGroup('B (MPC)'), {
    isShiftGroup: true,
    baseGroup: 'B',
    subGroup: 'MPC',
    normalizedLabel: 'B (MPC)',
  });
  assert.deepEqual(parseShiftGroup('C (Leadershift)'), {
    isShiftGroup: true,
    baseGroup: 'C',
    subGroup: 'Leadershift',
    normalizedLabel: 'C (Leadershift)',
  });

  const nonShiftValues = [
    'Engineering', 'OPEX', 'PPIC', 'GA', 'MPC', 'ADMIN', 'ADM MPC',
    'WORKSHOP', 'HRGA', 'R&D', 'SALES', 'NS', 'printing', 'NON-SHIFT', '',
  ];
  for (const val of nonShiftValues) {
    assert.equal(parseShiftGroup(val).isShiftGroup, false, `Expected non-shift value "${val}" to be excluded`);
  }
});

test('resolveDepartmentSSoT and resolveEmploymentStatusSSoT enforce Master DB as Single Source of Truth', async () => {
  const {
    resolveDepartmentSSoT,
    resolveEmploymentStatusSSoT,
    normalizeEmploymentStatus,
    UNREGISTERED_DB_LABEL,
  } = await import('./schemaDetector');

  const validDepts = new Set([
    'PRODUKSI', 'MPC', 'ENGINEERING', 'PPIC', 'QSHE',
    'HRGA', 'MARKETING', 'PURCHASING', 'MANAGEMENT', 'RND', 'FAT',
  ]);
  const validStatuses = new Set<'PERMANENT' | 'PKWT' | 'PKHL' | 'MAGANG' | 'BORONGAN'>([
    'PERMANENT', 'PKWT', 'PKHL', 'MAGANG', 'BORONGAN',
  ]);

  const masterEng = { department: 'ENGINEERING', employmentStatus: 'PERMANENT' } as never;
  const masterProd = { department: 'PRODUKSI', employmentStatus: 'PKWT' } as never;

  // Matched Master DB employee ALWAYS overrides raw monthly department & status
  assert.equal(resolveDepartmentSSoT('PRD', masterEng, validDepts), 'ENGINEERING');
  assert.equal(resolveDepartmentSSoT('BUBUT', masterProd, validDepts), 'PRODUKSI');
  assert.equal(resolveEmploymentStatusSSoT('PKHL', masterEng, validStatuses), 'PERMANENT');

  // Unmatched worker normalizes known aliases to canonical Master DB departments
  assert.equal(resolveDepartmentSSoT('PRD', undefined, validDepts), 'PRODUKSI');
  assert.equal(resolveDepartmentSSoT('QC / QA', undefined, validDepts), 'QSHE');
  assert.equal(resolveDepartmentSSoT('SALES & MARKETING', undefined, validDepts), 'MARKETING');
  assert.equal(resolveDepartmentSSoT('R&D', undefined, validDepts), 'RND');
  assert.equal(resolveDepartmentSSoT('GA', undefined, validDepts), 'HRGA');

  // Invalid strings (numbers, headers, work sections, addresses) become "Belum Terdaftar di DB"
  for (const bad of ['1', 'DEPT.', 'BUBUT', 'GILING & MIXING B', 'Jl. Kapuk Kamal Raya No. 18, Jakarta Barat', '']) {
    assert.equal(
      resolveDepartmentSSoT(bad, undefined, validDepts),
      UNREGISTERED_DB_LABEL,
      `Expected invalid department "${bad}" to resolve to "${UNREGISTERED_DB_LABEL}"`
    );
  }

  // Employment status normalizes PKWTT -> PERMANENT, and unmatched workers with Master DB loaded map to Belum Terdaftar di DB
  assert.equal(normalizeEmploymentStatus('PKWTT'), 'PERMANENT');
  assert.equal(normalizeEmploymentStatus('OUTSOURCE'), UNREGISTERED_DB_LABEL);
  assert.equal(resolveEmploymentStatusSSoT('PKHL', undefined, validStatuses), UNREGISTERED_DB_LABEL);
});

test('parseSalaryReportWorkbook disambiguates 2-row PAYROLL Overtime header (col P Rupiah vs col AR Overtime Rate) and excludes LEMBUR summary rows', () => {
  const wb = XLSX.utils.book_new();

  // Mimic real DJS Kapuk PAYROLL sheet:
  // Row 6 (index 5) has merged group header "Overtime" above "Overtime Rate" & "Overtime Duration" (far right),
  // while Row 7 (index 6) has the actual Rupiah "Overtime" column right between "Insentif" and "Revisi" / "Gross Salary".
  const payrollAoa = [
    ['PT DINITO JAYA SAKTI'],
    ['SALARY REPORT'],
    ['Period : 21 September 2026 - 20 Oktober 2026'],
    [],
    [],
    [
      'No', 'Employee ID', 'Name', 'Department', 'Job Position', 'Job Classification',
      'Employment Status', 'Income', '', '', '', 'BPJS Perusahaan', '', '', '',
      'Gross Salary', 'Deduction', '', 'Take Home Pay', 'Account Number', 'Overtime', '',
    ],
    [
      '', '', '', '', '', '',
      '', 'Basic Salary', 'Insentif', 'Overtime', 'Revisi', 'BPJS Kesehatan Perusahaan (4%)', 'JHT Perusahaan (3,7%)', 'JKK (0,89%)', 'JKM(0,3%)',
      '', 'Potongan Kehadiran', 'Total Deduction', '', '', 'Overtime Rate', 'Overtime Duration',
    ],
    [
      1, '1001', 'Andi Wijaya', 'PRODUKSI', 'Operator', 'DIRECT LABOUR',
      'PKWT', 5400000, 200000, 1450000, 0, 216000, 199800, 48060, 16200,
      7530060, 0, 162000, 6888000, '5270112233', 31214, 46.5,
    ],
    [
      // Employee 2 has Overtime = 0 in PAYROLL, should auto-fallback from LEMBUR sheet!
      2, '1002', 'Budi Santoso', 'MPC', 'Operator Gudang', 'DIRECT LABOUR',
      'PKWT', 5200000, 150000, 0, 0, 208000, 192400, 46280, 15600,
      5812280, 0, 156000, 5194000, '5270998877', 30058, 0,
    ],
    ['TOTAL', '', '', '', '', '', '', 10600000, 350000, 1450000, 0, 424000, 392200, 94340, 31800, 13342340, 0, 318000, 12082000],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(payrollAoa), 'PAYROLL');

  // LEMBUR sheet with summary/footer rows containing "Total", "Grand Total", "Jumlah", "Rata-rata", "Prepared by", "Jakarta, ..."
  // in middle columns while NO and NIK are blank, plus blank/NaN NIK & Nama rows.
  const lemburAoa = [
    [
      'NO', 'NIK', 'Nama', 'Status', 'Gaji Pokok', 'Department', 'Job Position',
      'Overtime Description', 'Tanggal In', 'Jam IN', 'Tanggal Out', 'Jam Out',
      'Jumlah Jam -dengan Istirahat-', 'Jumlah Jam -tanpa Istirahat-', 'Jenis Lembur',
      'Jumlah Jam Dibayar', 'UPAH LEMBUR',
    ],
    [
      1, '1001', 'Andi Wijaya', 'PKWT', 5400000, 'PRODUKSI', 'Operator',
      'Perbaikan mesin & target produksi', '2026-10-05', '16:30', '2026-10-05', '20:30',
      4, 3, 'Hari Kerja', 46.5, 1450000,
    ],
    [
      2, '1002', 'Budi Santoso', 'PKWT', 5200000, 'MPC', 'Operator Gudang',
      'Bongkar muat container malam', '2026-10-08', '17:00', '2026-10-08', '21:00',
      4, 4, 'Hari Kerja', 7.5, 225434,
    ],
    [
      3, '1002', 'Budi Santoso', 'PKWT', 5200000, 'MPC', 'Operator Gudang',
      'Stock opname akhir bulan', '2026-10-18', '08:00', '2026-10-18', '16:00',
      8, 7, 'Hari Libur', 14, 420809,
    ],
    // Summary row with "Total" in middle column (Jam Out) and blank NO/NIK
    ['', '', '', '', '', '', '', '', '', '', '', 'Total', 16, 14, '', 68, 2096243],
    // Grand Total in Overtime Description column
    ['', '', '', '', '', '', '', 'Grand Total', '', '', '', '', '', '', '', 68, 2096243],
    // Jumlah / Rata-rata / Prepared by / Jakarta date footer rows
    ['', '', '', '', '', '', '', 'Jumlah', '', '', '', '', '', '', '', 68, 2096243],
    ['', '', '', '', '', '', '', 'Rata-rata', '', '', '', '', '', '', '', 22.6, 698747],
    ['', '', '', '', '', '', '', 'Prepared by HRGA', '', '', '', '', '', '', '', 0, 0],
    ['', '', '', '', '', '', '', 'Jakarta, 20 Oktober 2026', '', '', '', '', '', '', '', 0, 0],
    // Row with both NIK and Nama empty/NaN
    [4, '', 'NaN', 'PKWT', 0, 'PRODUKSI', '', 'Baris rusak', '', '', '', '', 0, 0, '', 10, 999999],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lemburAoa), 'LEMBUR');

  const parsed = parseSalaryReportWorkbook(wb, 'SALARY REPORT_10. OKTOBER 2026.xlsx');

  // 1. LEMBUR must strictly exclude all summary/footer/empty rows (only 3 real transactions kept)
  assert.equal(parsed.overtimeRecords.length, 3);
  const totalLemburUpah = parsed.overtimeRecords.reduce((s, o) => s + o.upahLembur, 0);
  assert.equal(totalLemburUpah, 1450000 + 225434 + 420809);

  // 2. PAYROLL Andi Wijaya must pick col P Rupiah (1,450,000), NOT col AR Overtime Rate (31,214), and pick Overtime Duration (46.5)
  const andi = parsed.payrollRecords.find((p) => p.employeeId === '1001');
  assert.ok(andi);
  assert.equal(andi.overtimePay, 1450000);
  assert.equal(andi.overtimeDuration, 46.5);

  // 3. PAYROLL Budi Santoso had Overtime = 0 in PAYROLL, must auto-populate from LEMBUR (225,434 + 420,809 = 646,243 & 21.5 jam)
  const budi = parsed.payrollRecords.find((p) => p.employeeId === '1002');
  assert.ok(budi);
  assert.equal(budi.overtimePay, 225434 + 420809);
  assert.equal(budi.overtimeDuration, 21.5);
});


