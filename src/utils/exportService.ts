import * as XLSX from 'xlsx';
import type {
  AnalyticsSnapshot,
  MasterDatabaseDataset,
  MonthlyReportDataset,
  NikAliasMap,
} from '../types/hrga';
import {
  extractMasterCatalogs,
  normalizeEmploymentStatus,
  normalizeMasterDepartment,
  parseShiftGroup,
  resolveDepartmentSSoT,
  resolveEmploymentStatusSSoT,
  UNREGISTERED_DB_LABEL,
} from '../parsers/schemaDetector';
import { resolveCanonicalNik } from '../engine/reconciliationEngine';

export const MASTER_CLEAN_HEADERS = [
  'NIK',
  'Nama',
  'Departemen',
  'Jabatan',
  'Work_Section',
  'Klasifikasi',
  'Status_Kerja',
  'Salary_Type',
  'Join_Date',
  'Contract_Effective',
  'Contract_Deadline',
  'Last_Date',
  'Status_Aktif',
  'PTKP',
  'Gender',
  'Age',
  'No_Rekening',
] as const;

export const PAYROLL_REKAP_HEADERS = [
  'Periode_Bulan',
  'NIK',
  'Nama',
  'Departemen',
  'Status_Kerja',
  'Source_Payroll',
  'Basic_Salary',
  'Insentif',
  'Biaya_Lembur',
  'Jam_Lembur',
  'Revisi',
  'BPJS_Perusahaan',
  'Gross_Salary',
  'Potongan_Kehadiran',
  'Potongan_Barang',
  'Total_Deduction',
  'Take_Home_Pay',
] as const;

export const ABSENSI_REKAP_HEADERS = [
  'Periode_Bulan',
  'NIK',
  'Nama',
  'Departemen',
  'Grup_Shift',
  'Target_Hari_Kerja',
  'Actual_Hari_Kerja',
  'Persen_Kehadiran',
  'Shift_1',
  'Shift_2',
  'Shift_3',
  'Cuti_CT',
  'Sakit_Dokter_SD',
  'Sakit_S',
  'Izin_I',
  'Alpa_A',
  'Kecelakaan_Kerja_KK',
  'Total_Hari_Potongan',
] as const;

export const MUTASI_HEADERS = [
  'Periode_Bulan',
  'Tipe_Mutasi',
  'NIK',
  'Nama',
  'Departemen',
  'Tanggal_Efektif',
  'Sumber_Deteksi',
] as const;

function buildSheetFromRows<T extends Record<string, unknown>>(
  rows: T[],
  headers: readonly string[]
): XLSX.WorkSheet {
  if (rows.length === 0) {
    return XLSX.utils.aoa_to_sheet([[...headers]]);
  }
  return XLSX.utils.json_to_sheet(rows, { header: [...headers] });
}

export function buildConsolidatedMasterWorkbook(
  analytics: AnalyticsSnapshot,
  masterDb: MasterDatabaseDataset | null,
  monthlyReports: MonthlyReportDataset[] = [],
  nikAliases: NikAliasMap = {}
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const { kpis } = analytics;

  const { departments: canonicalDepartments, statuses: canonicalStatuses } = extractMasterCatalogs(masterDb);
  const masterByNik = new Map(
    [...(masterDb?.resignedEmployees ?? []), ...(masterDb?.activeEmployees ?? [])].map((e) => [
      resolveCanonicalNik(e.employeeCode, nikAliases),
      e,
    ])
  );

  // 1. Executive_KPIs (read-only summary tab)
  const kpiRows = [
    { Metrik: 'Perusahaan / Plant', Nilai: 'PT Dinito Jaya Sakti — Kapuk Plant', Satuan: '-' },
    { Metrik: 'Tanggal Ekspor', Nilai: new Date().toLocaleDateString('id-ID'), Satuan: '-' },
    { Metrik: 'Active Headcount Akhir Periode', Nilai: kpis.activeHeadcountEnd, Satuan: 'Orang' },
    { Metrik: 'Headcount HR Payroll', Nilai: kpis.hrPayrollHeadcount, Satuan: 'Orang' },
    { Metrik: 'Headcount Hitung di FAT', Nilai: kpis.fatPayrollHeadcount, Satuan: 'Orang' },
    { Metrik: 'Headcount Office / Non-Plant', Nilai: kpis.officeNonPlantHeadcount, Satuan: 'Orang' },
    { Metrik: 'Total Rekrutmen (Masuk)', Nilai: kpis.totalJoins, Satuan: 'Orang' },
    { Metrik: 'Total Terminasi (Keluar)', Nilai: kpis.totalExits, Satuan: 'Orang' },
    { Metrik: 'Annualized Turnover Rate', Nilai: kpis.annualizedTurnoverRate, Satuan: '%' },
    { Metrik: 'Early Attrition Rate (< 1 Thn)', Nilai: kpis.earlyAttritionRate, Satuan: '%' },
    { Metrik: 'Retention Rate', Nilai: kpis.retentionRate, Satuan: '%' },
    { Metrik: 'Tingkat Kehadiran Rata-Rata', Nilai: kpis.avgAttendancePct, Satuan: '%' },
    { Metrik: 'Total Hari Alpa (A)', Nilai: kpis.totalAlpaDays, Satuan: 'Hari' },
    { Metrik: 'Insiden Kecelakaan Kerja (KK)', Nilai: kpis.totalKkIncidents, Satuan: 'Hari' },
    { Metrik: 'Total Jam Lembur Dibayar', Nilai: kpis.totalOvertimeHoursPaid, Satuan: 'Jam' },
    { Metrik: 'Total Biaya Lembur', Nilai: kpis.totalOvertimeCost, Satuan: 'IDR' },
    { Metrik: 'Total Beban Payroll Bruto', Nilai: kpis.totalGrossPayroll, Satuan: 'IDR' },
    { Metrik: 'Total Take Home Pay (THP)', Nilai: kpis.totalTakeHomePay, Satuan: 'IDR' },
    { Metrik: 'Total Beban Statutory Perusahaan (BPJS)', Nilai: kpis.totalStatutoryCompany, Satuan: 'IDR' },
    { Metrik: 'Potongan Barang Hilang / Rusak', Nilai: kpis.totalPotonganBarangHilang, Satuan: 'IDR' },
    { Metrik: 'Total Pembayaran Borongan (Produksi + MPC)', Nilai: kpis.totalBoronganPayout, Satuan: 'IDR' },
    { Metrik: 'Rata-rata Gaji Pokok HR (Non-FAT)', Nilai: kpis.avgHrBasicSalary, Satuan: 'IDR' },
    { Metrik: 'Skor Kelengkapan Master Database', Nilai: analytics.completenessAvg, Satuan: '%' },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'Executive_KPIs');

  // 2. Master_Karyawan_Clean (editable round-trip sheet with standardized Row-1 headers)
  const seenMasterNiks = new Set<string>();
  const combinedMaster = [
    ...(masterDb?.activeEmployees ?? []).map((e) => ({ emp: e, statusAktif: 'AKTIF' })),
    ...(masterDb?.resignedEmployees ?? []).map((e) => ({ emp: e, statusAktif: 'RESIGNED' })),
  ];
  const masterRows: Array<Record<string, unknown>> = [];
  for (const { emp, statusAktif } of combinedMaster) {
    const canonNik = resolveCanonicalNik(emp.employeeCode, nikAliases);
    if (seenMasterNiks.has(canonNik)) continue;
    seenMasterNiks.add(canonNik);
    masterRows.push({
      NIK: canonNik,
      Nama: emp.name,
      Departemen: normalizeMasterDepartment(emp.department) || UNREGISTERED_DB_LABEL,
      Jabatan: emp.jobPosition,
      Work_Section: emp.workSection,
      Klasifikasi: emp.jobClassification,
      Status_Kerja: normalizeEmploymentStatus(emp.employmentStatus),
      Salary_Type: emp.salaryType,
      Join_Date: emp.joinDate || '',
      Contract_Effective: emp.contractEffectiveDate || '',
      Contract_Deadline: emp.contractDeadlineDate || '',
      Last_Date: emp.lastDate || '',
      Status_Aktif: statusAktif,
      PTKP: emp.statusPtkp,
      Gender: emp.gender,
      Age: emp.age ?? '',
      No_Rekening: emp.accountNumber || '',
    });
  }
  XLSX.utils.book_append_sheet(
    wb,
    buildSheetFromRows(masterRows, MASTER_CLEAN_HEADERS),
    'Master_Karyawan_Clean'
  );

  // 3. Mutasi_In_Out (editable round-trip sheet with standardized Row-1 headers)
  const movementRows = analytics.movements.map((m) => ({
    Periode_Bulan: m.periodKey,
    Tipe_Mutasi: m.type === 'JOIN' ? 'MASUK' : 'KELUAR',
    NIK: m.nik,
    Nama: m.name,
    Departemen: m.department,
    Tanggal_Efektif: m.eventDate || '',
    Sumber_Deteksi: m.signalSource,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    buildSheetFromRows(movementRows, MUTASI_HEADERS),
    'Mutasi_In_Out'
  );

  // 4. Rekap_Payroll_Bulanan (employee-level editable round-trip sheet with 2-way reconciled overtime)
  const sortedReports = [...monthlyReports].sort((a, b) => a.periodKey.localeCompare(b.periodKey));
  const payrollRows: Array<Record<string, unknown>> = [];

  for (const rep of sortedReports) {
    // Build per-month LEMBUR lookup for 2-way fallback on export
    const lemburByNik = new Map<string, { upah: number; jam: number }>();
    const lemburByName = new Map<string, { upah: number; jam: number }>();
    for (const o of rep.overtimeRecords) {
      const cNik = resolveCanonicalNik(o.nik, nikAliases);
      if (cNik && !cNik.startsWith('NONIK-')) {
        const cur = lemburByNik.get(cNik) ?? { upah: 0, jam: 0 };
        cur.upah += o.upahLembur;
        cur.jam += o.paidHours;
        lemburByNik.set(cNik, cur);
      }
      const normName = o.name.trim().toLowerCase();
      if (normName) {
        const cur = lemburByName.get(normName) ?? { upah: 0, jam: 0 };
        cur.upah += o.upahLembur;
        cur.jam += o.paidHours;
        lemburByName.set(normName, cur);
      }
    }

    for (const p of rep.payrollRecords) {
      const cNik = resolveCanonicalNik(p.employeeId, nikAliases);
      const m = masterByNik.get(cNik);
      const dept = resolveDepartmentSSoT(p.department, m, canonicalDepartments);
      const status = resolveEmploymentStatusSSoT(p.employmentStatus, m, canonicalStatuses);

      const otMatch =
        (cNik && !cNik.startsWith('NONIK-') ? lemburByNik.get(cNik) : undefined) ||
        lemburByName.get(p.name.trim().toLowerCase());

      const biayaLembur =
        !rep.isCorrectionImport && p.sourceType === 'HR_CALCULATED' && p.overtimePay <= 0 && otMatch && otMatch.upah > 0
          ? Math.round(otMatch.upah)
          : Math.round(p.overtimePay);
      const jamLembur =
        !rep.isCorrectionImport && p.overtimeDuration <= 0 && otMatch && otMatch.jam > 0
          ? Number(otMatch.jam.toFixed(1))
          : Number(p.overtimeDuration.toFixed(1));

      const bpjsPerusahaan = Math.round(
        p.bpjsKesPerusahaan + p.jhtPerusahaan + p.jkkPerusahaan + p.jkmPerusahaan
      );

      payrollRows.push({
        Periode_Bulan: rep.periodKey,
        NIK: cNik,
        Nama: p.name,
        Departemen: dept,
        Status_Kerja: status,
        Source_Payroll: p.sourceType,
        Basic_Salary: Math.round(p.basicSalary),
        Insentif: Math.round(p.insentif),
        Biaya_Lembur: biayaLembur,
        Jam_Lembur: jamLembur,
        Revisi: Math.round(p.revisiPay),
        BPJS_Perusahaan: bpjsPerusahaan,
        Gross_Salary: Math.round(p.grossSalary),
        Potongan_Kehadiran: Math.round(p.potonganKehadiran),
        Potongan_Barang: Math.round(p.potonganBarangHilang),
        Total_Deduction: Math.round(p.totalDeduction),
        Take_Home_Pay: Math.round(p.takeHomePay),
      });
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    buildSheetFromRows(payrollRows, PAYROLL_REKAP_HEADERS),
    'Rekap_Payroll_Bulanan'
  );

  // 5. Rekap_Absensi_Bulanan (employee-level editable round-trip sheet)
  const absensiRows: Array<Record<string, unknown>> = [];
  for (const rep of sortedReports) {
    for (const a of rep.attendanceRecords) {
      const cNik = resolveCanonicalNik(a.nik, nikAliases);
      const m = masterByNik.get(cNik);
      const dept = resolveDepartmentSSoT(a.department, m, canonicalDepartments);
      const parsedGrup = parseShiftGroup(a.grup);

      absensiRows.push({
        Periode_Bulan: rep.periodKey,
        NIK: cNik,
        Nama: a.name,
        Departemen: dept,
        Grup_Shift: parsedGrup.isShiftGroup ? parsedGrup.normalizedLabel : '',
        Target_Hari_Kerja: a.targetWorkDays,
        Actual_Hari_Kerja: a.actualWorkDays,
        Persen_Kehadiran: a.attendancePct,
        Shift_1: a.shift1,
        Shift_2: a.shift2,
        Shift_3: a.shift3,
        Cuti_CT: a.ctDays,
        Sakit_Dokter_SD: a.sdDays,
        Sakit_S: a.sDays,
        Izin_I: a.iDays,
        Alpa_A: a.aDays,
        Kecelakaan_Kerja_KK: a.kkDays,
        Total_Hari_Potongan: a.totalPotonganDays,
      });
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    buildSheetFromRows(absensiRows, ABSENSI_REKAP_HEADERS),
    'Rekap_Absensi_Bulanan'
  );

  // 6. Rekap_Lembur_Dept (read-only summary tab)
  const lemburRows = analytics.overtimeByDept.map((d) => ({
    Departemen: d.department,
    Jam_Dengan_Istirahat: d.hoursWithBreak,
    Jam_Tanpa_Istirahat: d.hoursWithoutBreak,
    Jam_Dibayar: d.paidHours,
    Jam_Hari_Kerja: d.hariKerjaHours,
    Jam_Libur_Nasional: d.liburNasionalHours,
    Rata_Rata_Multiplier: d.avgMultiplier,
    Total_Upah_Lembur_IDR: d.upahLembur,
    Baris_FAT_Upah_Nol: d.fatZeroCount,
    Temuan_Multiplier: d.nonCompliantCount,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(lemburRows.length > 0 ? lemburRows : [{ Info: 'Belum ada data lembur' }]),
    'Rekap_Lembur_Dept'
  );

  // 7. Audit_Data_Anomalies (read-only summary tab)
  const anomalyRows = analytics.conflicts.map((c) => ({
    ID_Temuan: c.id,
    Tipe_Anomali: c.conflictType,
    Tingkat: c.severity,
    NIK_Utama: c.canonicalNik,
    Nama_Utama: c.canonicalName,
    NIK_Sekunder: c.secondaryNik,
    Nama_Sekunder: c.secondaryName,
    Departemen: c.department,
    Rekening_Tersamar: c.accountNumberMasked,
    Kemiripan_Pct: Math.round(c.similarityScore * 100),
    Status: c.resolved ? 'TERSELESAIKAN' : 'TERBUKA',
    Penjelasan: c.explanation,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      anomalyRows.length > 0 ? anomalyRows : [{ Info: 'Tidak ditemukan anomali integritas data' }]
    ),
    'Audit_Data_Anomalies'
  );

  return wb;
}

export function exportConsolidatedMasterExcel(
  analytics: AnalyticsSnapshot,
  masterDb: MasterDatabaseDataset | null,
  monthlyReports: MonthlyReportDataset[] = [],
  nikAliases: NikAliasMap = {}
): void {
  const wb = buildConsolidatedMasterWorkbook(analytics, masterDb, monthlyReports, nikAliases);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `DJS_HRGA_Konsolidasi_Tahunan_${stamp}.xlsx`);
}
