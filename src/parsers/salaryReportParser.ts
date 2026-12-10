import * as XLSX from 'xlsx';
import type {
  AttendanceRecord,
  BoronganRecord,
  GenericExtraSheet,
  MonthlyReportDataset,
  MonthlyResignRecord,
  OverallCostBlock,
  OvertimeRecord,
  PayrollRecord,
  RevisionRecord,
  SheetParseLog,
} from '../types/hrga';
import {
  detectHeaderAnchor,
  extractPeriodFromRowsAndFilename,
  normalizeAccountNumber,
  normalizeCellString,
  normalizeClassification,
  normalizeEmploymentStatus,
  normalizeHeaderKey,
  normalizeNik,
  parseDateToIso,
  parseGenericExtraSheet,
  parseNumeric,
  parsePercentage,
  parseShiftGroup,
} from './schemaDetector';

const PAYROLL_FIELD_ALIASES: Record<string, string[]> = {
  no: ['no', 'no.'],
  employeeId: ['employee id', 'employee code', 'nik', 'id karyawan'],
  name: ['name', 'nama', 'nama karyawan'],
  department: ['department', 'departemen', 'dept'],
  jobPosition: ['job position', 'position', 'jabatan'],
  jobClassification: ['job classification', 'classification', 'klasifikasi', 'kategori'],
  employmentStatus: ['employment status', 'status karyawan', 'status'],
  salaryScheme: ['salary scheme', 'salary type', 'skema gaji'],
  basicSalary: ['basic salary', 'gaji pokok', 'gapok'],
  insentif: ['insentif', 'incentive', 'tunjangan'],
  overtimePay: ['overtime', 'upah lembur', 'lembur'],
  revisiPay: ['revisi', 'revision', 'koreksi'],
  bpjsKesPerusahaan: ['bpjs kesehatan perusahaan (4%)', 'bpjs kesehatan perusahaan', 'bpjs kes 4%'],
  jhtPerusahaan: ['jht perusahaan (3,7%)', 'jht perusahaan (3.7%)', 'jht perusahaan', 'jht 3,7%'],
  jkkPerusahaan: ['jkk (0,89%)', 'jkk (0.89%)', 'jkk'],
  jkmPerusahaan: ['jkm(0,3%)', 'jkm (0,3%)', 'jkm (0.3%)', 'jkm'],
  grossSalary: ['gross salary', 'gaji bruto', 'bruto'],
  potonganKehadiran: ['potongan kehadiran', 'pot. kehadiran', 'pot kehadiran'],
  potonganBarangHilang: ['potongan barang hilang / rusak', 'potongan barang hilang', 'barang hilang'],
  bpjsKesKaryawan: ['bpjs kesehatan karyawan (1%)', 'bpjs kesehatan karyawan', 'bpjs kes 1%'],
  jhtPekerja: ['jht pekerja (2%)', 'jht karyawan (2%)', 'jht pekerja', 'jht 2%'],
  pph21: ['pph21', 'pph 21', 'pajak'],
  totalDeduction: ['total deduction', 'total potongan'],
  takeHomePay: ['take home pay', 'thp', 'net salary'],
  grossForTax: ['gross for tax'],
  roundedThp: ['rounded thp', 'thp bulat'],
  inDays: ['in', 'hadir'],
  shift3Days: ['shift 3', 's3'],
  sdDays: ['sd', 'sakit dokter'],
  sDays: ['s', 'sakit'],
  iDays: ['i', 'izin'],
  aDays: ['a', 'alpa', 'alpha'],
  hdDays: ['hd', 'half day', '1/2 hari'],
  ctDays: ['ct', 'cuti'],
  overtimeRate: ['overtime rate', 'tarif lembur'],
  overtimeDuration: ['overtime duration', 'jam lembur', 'durasi lembur'],
  bank: ['bank', 'nama bank'],
  accountNumber: ['account number', 'no rekening', 'rekening'],
};

const ABSENSI_FIELD_ALIASES: Record<string, string[]> = {
  nik: ['nik', 'employee id', 'employee code'],
  name: ['nama karyawan', 'nama', 'name'],
  kategori: ['kategori', 'kategori (direct/indirect/opex)', 'job classification', 'klasifikasi'],
  grup: ['grup', 'group', 'regu'],
  department: ['department', 'departemen', 'dept'],
  status: ['status', 'employment status', 'status kerja'],
  shift1: ['shift 1', 's1'],
  shift2: ['shift 2', 's2'],
  shift3: ['shift 3', 's3'],
  halfDay: ['½ hari (d)', '1/2 hari (d)', '½ hari', '1/2 hari', 'half day', 'd'],
  actualWorkDays: ['actual hari kerja', 'actual work days', 'hari kerja aktual'],
  offDays: ['off', 'libur'],
  lhbDays: ['lhb', 'libur nasional', 'hari besar'],
  ctDays: ['cuti (ct)', 'ct', 'cuti'],
  sdDays: ['sakit dokter (sd)', 'sd', 'sakit dokter'],
  kkDays: ['kecelakaan kerja (kk)', 'kk', 'kecelakaan kerja'],
  sDays: ['sakit (s)', 'sakit', 's'],
  iDays: ['izin (i)', 'izin', 'i'],
  aDays: ['alpa (a)', 'alpa', 'alpha', 'a'],
  targetWorkDays: ['target hari kerja', 'target work days', 'hari kerja target'],
  attendancePct: ['% kehadiran', 'persentase kehadiran', 'kehadiran %', 'attendance %'],
  totalPotonganDays: ['total hari potongan', 'hari potongan', 'potongan hari'],
};

const LEMBUR_FIELD_ALIASES: Record<string, string[]> = {
  nik: ['nik', 'employee id', 'employee code'],
  name: ['nama', 'nama karyawan', 'name'],
  status: ['status', 'employment status'],
  gajiPokok: ['gaji pokok', 'basic salary', 'gapok'],
  department: ['department', 'departemen', 'dept'],
  jobPosition: ['job position', 'position', 'jabatan'],
  description: ['overtime description', 'keterangan lembur', 'uraian pekerjaan', 'keterangan', 'description'],
  tanggalIn: ['tanggal in', 'tgl in', 'date in', 'tanggal'],
  jamIn: ['jam in', 'time in', 'mulai'],
  tanggalOut: ['tanggal out', 'tgl out', 'date out'],
  jamOut: ['jam out', 'time out', 'selesai'],
  hoursWithBreak: ['jumlah jam -dengan istirahat-', 'jam dengan istirahat', 'dengan istirahat', 'hours with break'],
  hoursWithoutBreak: ['jumlah jam -tanpa istirahat-', 'jam tanpa istirahat', 'tanpa istirahat', 'hours without break'],
  jenisLembur: ['jenis lembur', 'overtime type', 'kategori lembur'],
  paidHours: ['jumlah jam dibayar', 'jam dibayar', 'paid hours'],
  upahLembur: ['upah lembur', 'overtime pay', 'total lembur', 'biaya lembur'],
};

const REVISI_FIELD_ALIASES: Record<string, string[]> = {
  employeeId: ['employee id', 'employee code', 'nik'],
  name: ['name', 'nama', 'nama karyawan'],
  amount: ['unpaid overtime / attendance', 'unpaid overtime', 'nominal', 'amount', 'jumlah', 'revisi', 'nilai'],
  keterangan: ['keterangan', 'remarks', 'catatan', 'alasan', 'description'],
};

const RESIGN_FIELD_ALIASES: Record<string, string[]> = {
  nik: ['nik', 'employee id', 'employee code'],
  name: ['nama', 'nama karyawan', 'name'],
  department: ['departemen', 'department', 'dept'],
  jobPosition: ['jabatan', 'job position', 'position'],
  joinDate: ['tanggal masuk', 'tgl masuk', 'join date'],
  exitDate: ['tanggal keluar', 'tgl keluar', 'last date', 'resign date'],
  status: ['status', 'keterangan', 'alasan', 'reason'],
};

function rowContainsText(row: unknown[], needle: string): boolean {
  const lower = needle.toLowerCase();
  return row.some((cell) => normalizeCellString(cell).toLowerCase().includes(lower));
}

function isTotalRow(row: unknown[], colIdxA?: number, colIdxB?: number): boolean {
  const checkIndices = [0, 1, 2, colIdxA, colIdxB].filter((i): i is number => i !== undefined && i >= 0);
  for (const idx of checkIndices) {
    const val = normalizeCellString(row[idx]).toUpperCase();
    if (
      val === 'TOTAL' ||
      val === 'GRAND TOTAL' ||
      val.startsWith('TOTAL &') ||
      val.startsWith('TOTAL DAN') ||
      val.startsWith('SUBTOTAL')
    ) {
      return true;
    }
  }
  return false;
}

function parsePayrollSheet(
  rows: unknown[][],
  periodKey: string,
  periodLabel: string
): {
  records: PayrollRecord[];
  overallCost: OverallCostBlock;
  headerRowIndex: number;
  notes: string[];
} {
  const notes: string[] = [];
  const anchor = detectHeaderAnchor(rows, PAYROLL_FIELD_ALIASES, ['employeeId', 'name'], 20, 0);
  const emptyOverall: OverallCostBlock = {
    reportedDirectLabour: null,
    reportedIndirectLabour: null,
    reportedTotal: null,
    calculatedDirectLabour: 0,
    calculatedIndirectLabour: 0,
    calculatedTotal: 0,
    varianceDirect: 0,
    varianceIndirect: 0,
    varianceTotal: 0,
    hasSummaryBlock: false,
  };

  if (!anchor) {
    return {
      records: [],
      overallCost: emptyOverall,
      headerRowIndex: -1,
      notes: ['Header Employee ID & Name tidak ditemukan di sheet PAYROLL.'],
    };
  }

  const col = { ...anchor.columnMap };

  // Strict Overtime Column Disambiguation:
  // Row 6 often has a merged group header "Overtime" above "Overtime Rate" (col AR) & "Overtime Duration" (col AS),
  // while Row 7 (main field header row) has the Rupiah amount column "Overtime" (col P, between Basic Salary/Insentif and Gross Salary).
  const headerRow = rows[anchor.headerRowIndex] ?? [];
  const nextRow = rows[anchor.headerRowIndex + 1] ?? [];
  const nextRowStrs = nextRow.map((c) => normalizeCellString(c));
  const nextRowHasFieldHeaders = nextRowStrs.some((s) =>
    /^(overtime(\s*rate|\s*duration)?|basic\s*salary|insentif|revisi|gross\s*salary|take\s*home\s*pay|tarif\s*lembur|jam\s*lembur|durasi\s*lembur)$/i.test(
      s
    )
  );
  const nextRowHasEmployee =
    col.name !== undefined &&
    normalizeCellString(nextRow[col.name]) !== '' &&
    !/^(name|nama|nama karyawan)$/i.test(normalizeCellString(nextRow[col.name])) &&
    !nextRowHasFieldHeaders;
  const hasPayrollSubHeader = nextRowHasFieldHeaders && !nextRowHasEmployee;
  const dataStartRow = anchor.headerRowIndex + (hasPayrollSubHeader ? 2 : 1);

  const OVERTIME_RATE_RX = /^(overtime\s*rate|tarif\s*lembur)$/i;
  const OVERTIME_DURATION_RX = /^(overtime\s*duration|jam\s*lembur|durasi\s*lembur)$/i;
  const OVERTIME_PAY_RX = /^(overtime|upah\s*lembur|lembur|ot)$/i;

  const scanRows = hasPayrollSubHeader ? [nextRow, headerRow] : [headerRow, nextRow];
  let detectedRateCol: number | undefined = col.overtimeRate;
  let detectedDurCol: number | undefined = col.overtimeDuration;

  for (const rCells of scanRows) {
    rCells.forEach((cell, cIdx) => {
      const text = normalizeCellString(cell);
      if (!text) return;
      if (OVERTIME_RATE_RX.test(text)) {
        detectedRateCol = cIdx;
      } else if (OVERTIME_DURATION_RX.test(text)) {
        detectedDurCol = cIdx;
      }
    });
  }
  if (detectedRateCol !== undefined) col.overtimeRate = detectedRateCol;
  if (detectedDurCol !== undefined) col.overtimeDuration = detectedDurCol;

  const isOvertimeGroupHeaderCell = (rowIdx: number, colIdx: number): boolean => {
    if (colIdx === col.overtimeRate || colIdx === col.overtimeDuration) return true;
    const cellBelow = normalizeCellString(rows[rowIdx + 1]?.[colIdx]);
    if (OVERTIME_RATE_RX.test(cellBelow) || OVERTIME_DURATION_RX.test(cellBelow)) return true;
    const cellBelowRight = normalizeCellString(rows[rowIdx + 1]?.[colIdx + 1]);
    if (OVERTIME_DURATION_RX.test(cellBelowRight) && OVERTIME_RATE_RX.test(cellBelow)) return true;
    return false;
  };

  const lowerBoundCol =
    col.insentif !== undefined
      ? col.insentif
      : col.basicSalary !== undefined
        ? col.basicSalary
        : -1;
  const upperBoundCol =
    col.grossSalary !== undefined
      ? col.grossSalary
      : col.takeHomePay !== undefined
        ? col.takeHomePay
        : Number.MAX_SAFE_INTEGER;

  // Search main field header row first (sub-header row if 2-row header, else primary header row)
  const headerSearchOrder: Array<{ rowIdx: number; cells: unknown[] }> = hasPayrollSubHeader
    ? [
        { rowIdx: anchor.headerRowIndex + 1, cells: nextRow },
        { rowIdx: anchor.headerRowIndex, cells: headerRow },
      ]
    : [{ rowIdx: anchor.headerRowIndex, cells: headerRow }];

  const overtimePayCandidates: Array<{ colIdx: number; priority: number }> = [];
  for (let hPass = 0; hPass < headerSearchOrder.length; hPass++) {
    const { rowIdx, cells } = headerSearchOrder[hPass];
    cells.forEach((cell, cIdx) => {
      const text = normalizeCellString(cell);
      if (!text || !OVERTIME_PAY_RX.test(text)) return;
      if (isOvertimeGroupHeaderCell(rowIdx, cIdx)) return;

      const betweenBasicAndGross = cIdx > lowerBoundCol && cIdx < upperBoundCol;
      const beforeRate =
        col.overtimeRate === undefined || cIdx < col.overtimeRate;
      const priority =
        (betweenBasicAndGross ? 100 : 0) +
        (hPass === 0 ? 20 : 0) +
        (beforeRate ? 10 : -50);
      overtimePayCandidates.push({ colIdx: cIdx, priority });
    });
  }

  if (overtimePayCandidates.length > 0) {
    overtimePayCandidates.sort((a, b) => b.priority - a.priority || a.colIdx - b.colIdx);
    col.overtimePay = overtimePayCandidates[0].colIdx;
  } else if (
    col.overtimePay !== undefined &&
    (col.overtimePay === col.overtimeRate || col.overtimePay === col.overtimeDuration)
  ) {
    delete col.overtimePay;
  }

  const records: PayrollRecord[] = [];
  let totalRowIndex = rows.length;

  // Table 1: HR-Calculated Payroll (stops strictly at TOTAL row)
  for (let r = dataStartRow; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    if (isTotalRow(row, col.employeeId, col.name)) {
      totalRowIndex = r;
      notes.push(`Tabel 1 (HR Payroll) berhenti di baris TOTAL (baris ${r + 1}).`);
      break;
    }
    if (rowContainsText(row, 'hitung di fat') || rowContainsText(row, 'overall cost')) {
      totalRowIndex = r;
      break;
    }

    const getCell = (k: string) => (col[k] !== undefined ? row[col[k]] : undefined);
    const empId = normalizeNik(getCell('employeeId'));
    const name = normalizeCellString(getCell('name'));
    if (!empId && !name) continue;
    if (!name || name.toUpperCase() === 'NAME') continue;

    const basicSalary = parseNumeric(getCell('basicSalary'));
    const insentif = parseNumeric(getCell('insentif'));
    const overtimePay = parseNumeric(getCell('overtimePay'));
    const revisiPay = parseNumeric(getCell('revisiPay'));
    const bpjsKesPerusahaan = parseNumeric(getCell('bpjsKesPerusahaan'));
    const jhtPerusahaan = parseNumeric(getCell('jhtPerusahaan'));
    const jkkPerusahaan = parseNumeric(getCell('jkkPerusahaan'));
    const jkmPerusahaan = parseNumeric(getCell('jkmPerusahaan'));
    const rawGross = parseNumeric(getCell('grossSalary'));
    const grossSalary =
      rawGross > 0
        ? rawGross
        : basicSalary +
          insentif +
          overtimePay +
          revisiPay +
          bpjsKesPerusahaan +
          jhtPerusahaan +
          jkkPerusahaan +
          jkmPerusahaan;

    const potonganKehadiran = Math.abs(parseNumeric(getCell('potonganKehadiran')));
    const potonganBarangHilang = Math.abs(parseNumeric(getCell('potonganBarangHilang')));
    const bpjsKesKaryawan = Math.abs(parseNumeric(getCell('bpjsKesKaryawan')));
    const jhtPekerja = Math.abs(parseNumeric(getCell('jhtPekerja')));
    const pph21 = Math.abs(parseNumeric(getCell('pph21')));
    const rawDeduction = Math.abs(parseNumeric(getCell('totalDeduction')));
    const totalDeduction =
      rawDeduction > 0
        ? rawDeduction
        : potonganKehadiran + potonganBarangHilang + bpjsKesKaryawan + jhtPekerja + pph21;

    const rawThp = parseNumeric(getCell('takeHomePay'));
    const takeHomePay = rawThp > 0 ? rawThp : Math.max(0, basicSalary + insentif + overtimePay + revisiPay - totalDeduction);
    const roundedThp = parseNumeric(getCell('roundedThp')) || Math.round(takeHomePay / 100) * 100;

    records.push({
      periodKey,
      periodLabel,
      employeeId: empId || `NONIK-P-${r}`,
      name,
      department: normalizeCellString(getCell('department')),
      jobPosition: normalizeCellString(getCell('jobPosition')) || 'Operator',
      jobClassification: normalizeClassification(normalizeCellString(getCell('jobClassification'))),
      employmentStatus: normalizeEmploymentStatus(normalizeCellString(getCell('employmentStatus'))),
      salaryScheme: normalizeCellString(getCell('salaryScheme')) || 'Bulanan',
      sourceType: 'HR_CALCULATED',
      basicSalary,
      insentif,
      overtimePay,
      revisiPay,
      bpjsKesPerusahaan,
      jhtPerusahaan,
      jkkPerusahaan,
      jkmPerusahaan,
      grossSalary,
      potonganKehadiran,
      potonganBarangHilang,
      bpjsKesKaryawan,
      jhtPekerja,
      pph21,
      totalDeduction,
      takeHomePay,
      grossForTax: parseNumeric(getCell('grossForTax')) || grossSalary,
      roundedThp,
      inDays: parseNumeric(getCell('inDays')),
      shift3Days: parseNumeric(getCell('shift3Days')),
      sdDays: parseNumeric(getCell('sdDays')),
      sDays: parseNumeric(getCell('sDays')),
      iDays: parseNumeric(getCell('iDays')),
      aDays: parseNumeric(getCell('aDays')),
      hdDays: parseNumeric(getCell('hdDays')),
      ctDays: parseNumeric(getCell('ctDays')),
      overtimeRate: parseNumeric(getCell('overtimeRate')),
      overtimeDuration: parseNumeric(getCell('overtimeDuration')),
      bank: normalizeCellString(getCell('bank')),
      accountNumber: normalizeAccountNumber(getCell('accountNumber')),
    });
  }

  // Scan below TOTAL for "Overall Cost" block and "Hitung di FAT" Table 2
  let reportedDirect: number | null = null;
  let reportedIndirect: number | null = null;
  let hasSummaryBlock = false;
  let fatMarkerRow = -1;

  for (let r = totalRowIndex; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    if (rowContainsText(row, 'overall cost')) {
      hasSummaryBlock = true;
    }

    if (hasSummaryBlock && fatMarkerRow === -1) {
      const rowText = row.map((c) => normalizeCellString(c).toUpperCase()).join(' | ');
      if (rowText.includes('DIRECT LABOUR') && !rowText.includes('INDIRECT')) {
        const nums = row.map((c) => parseNumeric(c)).filter((n) => n > 0);
        if (nums.length > 0) reportedDirect = nums[nums.length - 1];
      } else if (rowText.includes('INDIRECT LABOUR') || rowText.includes('INDIRECT')) {
        const nums = row.map((c) => parseNumeric(c)).filter((n) => n > 0);
        if (nums.length > 0) reportedIndirect = nums[nums.length - 1];
      }
    }

    if (rowContainsText(row, 'hitung di fat')) {
      fatMarkerRow = r;
      notes.push(`Sub-tabel "Hitung di FAT" terdeteksi di baris ${r + 1}.`);
      break;
    }
  }

  // Table 2: "Hitung di FAT" Sub-Table
  if (fatMarkerRow !== -1) {
    const fatAnchor = detectHeaderAnchor(rows, PAYROLL_FIELD_ALIASES, ['employeeId', 'name'], 8, fatMarkerRow);
    const fatCol = fatAnchor ? fatAnchor.columnMap : col;
    const fatStart = fatAnchor ? fatAnchor.headerRowIndex + 1 : fatMarkerRow + 1;
    let fatCount = 0;

    for (let r = fatStart; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      if (isTotalRow(row, fatCol.employeeId, fatCol.name)) break;

      const getCell = (k: string) => (fatCol[k] !== undefined ? row[fatCol[k]] : undefined);
      const empId = normalizeNik(getCell('employeeId'));
      const name = normalizeCellString(getCell('name'));
      if (!empId && !name) continue;
      if (!name || name.toUpperCase() === 'NAME' || name.toUpperCase().includes('HITUNG DI FAT')) continue;

      fatCount++;
      records.push({
        periodKey,
        periodLabel,
        employeeId: empId || `NONIK-FAT-${r}`,
        name,
        department: normalizeCellString(getCell('department')),
        jobPosition: normalizeCellString(getCell('jobPosition')) || 'Staff / Leader',
        jobClassification: normalizeClassification(normalizeCellString(getCell('jobClassification')) || 'INDIRECT'),
        employmentStatus: normalizeEmploymentStatus(normalizeCellString(getCell('employmentStatus'))),
        salaryScheme: normalizeCellString(getCell('salaryScheme')) || 'Hitung di FAT',
        sourceType: 'FAT_CALCULATED',
        basicSalary: 0,
        insentif: 0,
        overtimePay: 0,
        revisiPay: 0,
        bpjsKesPerusahaan: 0,
        jhtPerusahaan: 0,
        jkkPerusahaan: 0,
        jkmPerusahaan: 0,
        grossSalary: 0,
        potonganKehadiran: 0,
        potonganBarangHilang: 0,
        bpjsKesKaryawan: 0,
        jhtPekerja: 0,
        pph21: 0,
        totalDeduction: 0,
        takeHomePay: 0,
        grossForTax: 0,
        roundedThp: 0,
        inDays: parseNumeric(getCell('inDays')),
        shift3Days: parseNumeric(getCell('shift3Days')),
        sdDays: parseNumeric(getCell('sdDays')),
        sDays: parseNumeric(getCell('sDays')),
        iDays: parseNumeric(getCell('iDays')),
        aDays: parseNumeric(getCell('aDays')),
        hdDays: parseNumeric(getCell('hdDays')),
        ctDays: parseNumeric(getCell('ctDays')),
        overtimeRate: 0,
        overtimeDuration: parseNumeric(getCell('overtimeDuration')),
        bank: normalizeCellString(getCell('bank')),
        accountNumber: normalizeAccountNumber(getCell('accountNumber')),
      });
    }
    notes.push(`${fatCount} karyawan ditandai FAT_CALCULATED (dihitung di headcount, dikecualikan dari rata-rata gaji HR).`);
  }

  // Cross-check Overall Cost block against HR summed rows
  const hrOnly = records.filter((r) => r.sourceType === 'HR_CALCULATED');
  const calculatedDirectLabour = hrOnly
    .filter((r) => r.jobClassification === 'DIRECT LABOUR')
    .reduce((sum, r) => sum + r.grossSalary, 0);
  const calculatedIndirectLabour = hrOnly
    .filter((r) => r.jobClassification !== 'DIRECT LABOUR')
    .reduce((sum, r) => sum + r.grossSalary, 0);
  const calculatedTotal = calculatedDirectLabour + calculatedIndirectLabour;

  const reportedTotal =
    reportedDirect !== null || reportedIndirect !== null
      ? (reportedDirect ?? 0) + (reportedIndirect ?? 0)
      : null;

  const overallCost: OverallCostBlock = {
    reportedDirectLabour: reportedDirect,
    reportedIndirectLabour: reportedIndirect,
    reportedTotal,
    calculatedDirectLabour,
    calculatedIndirectLabour,
    calculatedTotal,
    varianceDirect: reportedDirect !== null ? reportedDirect - calculatedDirectLabour : 0,
    varianceIndirect: reportedIndirect !== null ? reportedIndirect - calculatedIndirectLabour : 0,
    varianceTotal: reportedTotal !== null ? reportedTotal - calculatedTotal : 0,
    hasSummaryBlock,
  };

  if (hasSummaryBlock) {
    notes.push(
      `Overall Cost Block ditemukan. Selisih total: Rp ${Math.round(overallCost.varianceTotal).toLocaleString('id-ID')}.`
    );
  }

  return {
    records,
    overallCost,
    headerRowIndex: anchor.headerRowIndex,
    notes,
  };
}

function parseAbsensiSheet(
  rows: unknown[][],
  periodKey: string,
  periodLabel: string
): { records: AttendanceRecord[]; headerRowIndex: number; notes: string[] } {
  const notes: string[] = [];
  const anchor = detectHeaderAnchor(rows, ABSENSI_FIELD_ALIASES, ['nik', 'name'], 20, 0);
  if (!anchor) {
    return {
      records: [],
      headerRowIndex: -1,
      notes: ['Header NIK & NAMA KARYAWAN tidak ditemukan di sheet ABSENSI.'],
    };
  }

  const col = anchor.columnMap;
  // Detect daily columns 21..31 and 1..20 in header row or row below
  const dailyCols: Array<{ colIdx: number; dayLabel: string }> = [];
  const headerRowsToCheck = [rows[anchor.headerRowIndex] ?? [], rows[anchor.headerRowIndex + 1] ?? []];
  for (const hRow of headerRowsToCheck) {
    hRow.forEach((cell, idx) => {
      const s = normalizeCellString(cell);
      if (/^\d{1,2}$/.test(s)) {
        const dayNum = Number(s);
        if (dayNum >= 1 && dayNum <= 31 && !dailyCols.some((d) => d.colIdx === idx)) {
          dailyCols.push({ colIdx: idx, dayLabel: String(dayNum) });
        }
      }
    });
  }

  const nextRow = rows[anchor.headerRowIndex + 1] ?? [];
  const nextRowName = col.name !== undefined ? normalizeCellString(nextRow[col.name]) : '';
  const nextRowDayCount = nextRow.filter((c) => {
    const s = normalizeCellString(c);
    if (!/^\d{1,2}$/.test(s)) return false;
    const n = Number(s);
    return n >= 1 && n <= 31;
  }).length;
  const hasSubHeader = !nextRowName && nextRowDayCount >= 3;
  const startRow = anchor.headerRowIndex + (hasSubHeader ? 2 : 1);
  const records: AttendanceRecord[] = [];

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    if (isTotalRow(row, col.nik, col.name) || rowContainsText(row, 'total & rata-rata') || rowContainsText(row, 'rata-rata')) {
      notes.push(`Berhenti sebelum baris TOTAL & RATA-RATA (baris ${r + 1}).`);
      break;
    }

    const getCell = (k: string) => (col[k] !== undefined ? row[col[k]] : undefined);
    const nik = normalizeNik(getCell('nik'));
    const name = normalizeCellString(getCell('name'));
    if (!nik && !name) continue;
    if (!name || name.toUpperCase() === 'NAMA KARYAWAN') continue;

    const shift1 = parseNumeric(getCell('shift1'));
    const shift2 = parseNumeric(getCell('shift2'));
    const shift3 = parseNumeric(getCell('shift3'));
    const halfDay = parseNumeric(getCell('halfDay'));
    const actualRaw = parseNumeric(getCell('actualWorkDays'));
    const actualWorkDays = actualRaw > 0 ? actualRaw : shift1 + shift2 + shift3 + halfDay * 0.5;
    const targetRaw = parseNumeric(getCell('targetWorkDays'));
    const targetWorkDays = targetRaw > 0 ? targetRaw : Math.max(actualWorkDays, 22);
    const rawPct = parsePercentage(getCell('attendancePct'));
    const attendancePct =
      rawPct > 0
        ? Math.min(100, rawPct)
        : targetWorkDays > 0
          ? Number(Math.min(100, (actualWorkDays / targetWorkDays) * 100).toFixed(2))
          : 0;

    const dailyGrid: Record<string, string> = {};
    for (const dc of dailyCols) {
      const code = normalizeCellString(row[dc.colIdx]).toUpperCase();
      if (code) dailyGrid[dc.dayLabel] = code;
    }

    const parsedGrup = parseShiftGroup(normalizeCellString(getCell('grup')));

    records.push({
      periodKey,
      periodLabel,
      nik: nik || `NONIK-A-${r}`,
      name,
      kategori: normalizeClassification(normalizeCellString(getCell('kategori'))),
      grup: parsedGrup.isShiftGroup ? parsedGrup.normalizedLabel : '',
      department: normalizeCellString(getCell('department')),
      status: normalizeEmploymentStatus(normalizeCellString(getCell('status'))),
      shift1,
      shift2,
      shift3,
      halfDay,
      actualWorkDays,
      offDays: parseNumeric(getCell('offDays')),
      lhbDays: parseNumeric(getCell('lhbDays')),
      ctDays: parseNumeric(getCell('ctDays')),
      sdDays: parseNumeric(getCell('sdDays')),
      kkDays: parseNumeric(getCell('kkDays')),
      sDays: parseNumeric(getCell('sDays')),
      iDays: parseNumeric(getCell('iDays')),
      aDays: parseNumeric(getCell('aDays')),
      targetWorkDays,
      attendancePct,
      totalPotonganDays: parseNumeric(getCell('totalPotonganDays')),
      dailyGrid,
    });
  }

  return { records, headerRowIndex: anchor.headerRowIndex, notes };
}

function parseLemburSheet(
  rows: unknown[][],
  periodKey: string,
  periodLabel: string
): { records: OvertimeRecord[]; headerRowIndex: number; notes: string[] } {
  const notes: string[] = [];
  const anchor = detectHeaderAnchor(rows, LEMBUR_FIELD_ALIASES, ['nik', 'name'], 20, 0);
  if (!anchor) {
    return {
      records: [],
      headerRowIndex: -1,
      notes: ['Header NIK & Nama tidak ditemukan di sheet LEMBUR.'],
    };
  }

  const col = anchor.columnMap;
  const records: OvertimeRecord[] = [];
  let ignoredTrailing = 0;
  const LEMBUR_SUMMARY_CELL_REGEX = /^(total|grand\s*total|jumlah|rata-rata|prepared\s*by|jakarta\s*,)/i;
  const isEmptyOrNaN = (val: string) => {
    const clean = val.trim().toLowerCase();
    return !clean || clean === 'nan' || clean === 'undefined' || clean === 'null' || clean === '-';
  };

  for (let r = anchor.headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    // Strictly exclude any summary/signature row where ANY cell matches Total / Grand Total / Jumlah / Rata-rata / Prepared by / Jakarta,
    const hasSummaryCell = row.some((cell) => {
      const s = normalizeCellString(cell);
      return s !== '' && LEMBUR_SUMMARY_CELL_REGEX.test(s);
    });
    if (hasSummaryCell || isTotalRow(row, col.nik, col.name)) {
      ignoredTrailing++;
      continue;
    }

    const getCell = (k: string) => (col[k] !== undefined ? row[col[k]] : undefined);
    const rawNikCell = normalizeCellString(getCell('nik'));
    const name = normalizeCellString(getCell('name'));

    // Strictly exclude rows where BOTH NIK and Nama are empty/NaN
    if (isEmptyOrNaN(rawNikCell) && isEmptyOrNaN(name)) continue;

    // Ignore trailing non-employee notes like "Hitung di FAT" in the NIK column
    if (
      rawNikCell.toLowerCase().includes('hitung di fat') ||
      rawNikCell.toLowerCase().includes('catatan') ||
      rawNikCell.toLowerCase().includes('note') ||
      rawNikCell.toLowerCase().includes('total')
    ) {
      ignoredTrailing++;
      continue;
    }

    const nik = isEmptyOrNaN(rawNikCell) ? '' : normalizeNik(rawNikCell);
    if (!nik && isEmptyOrNaN(name)) continue;
    if (isEmptyOrNaN(name) || name.toUpperCase() === 'NAMA' || name.toUpperCase() === 'NAME') continue;

    const hoursWithBreak = parseNumeric(getCell('hoursWithBreak'));
    const hoursWithoutBreak = parseNumeric(getCell('hoursWithoutBreak')) || hoursWithBreak;
    const paidHours = parseNumeric(getCell('paidHours'));
    const upahLembur = parseNumeric(getCell('upahLembur'));
    const rawJenis = normalizeCellString(getCell('jenisLembur')).toLowerCase();
    const jenisLembur: OvertimeRecord['jenisLembur'] =
      rawJenis.includes('libur') || rawJenis.includes('nasional') || rawJenis.includes('off')
        ? 'Hari Libur Nasional'
        : rawJenis.includes('kerja') || rawJenis.includes('biasa') || rawJenis.includes('normal')
          ? 'Hari Kerja'
          : 'Hari Kerja';

    const paidMultiplier = hoursWithoutBreak > 0 ? Number((paidHours / hoursWithoutBreak).toFixed(2)) : 0;
    const isFatZeroWage = paidHours > 0 && upahLembur === 0;

    // Kemenaker PP 35/2021 multiplier audit:
    // Hari Kerja: 1st hr 1.5x, subsequent 2.0x -> expected avg multiplier between 1.5 and 2.1
    // Hari Libur Nasional: 2.0x up to 7/8h, 3.0x, 4.0x -> expected avg multiplier between 1.95 and 3.5
    let isMultiplierCompliant = true;
    if (hoursWithoutBreak > 0 && paidHours > 0) {
      if (jenisLembur === 'Hari Kerja') {
        isMultiplierCompliant = paidMultiplier >= 1.45 && paidMultiplier <= 2.15;
      } else {
        isMultiplierCompliant = paidMultiplier >= 1.9 && paidMultiplier <= 3.6;
      }
    }

    records.push({
      id: `${periodKey}-OT-${r}`,
      periodKey,
      periodLabel,
      nik: nik || `NONIK-L-${r}`,
      name,
      status: normalizeEmploymentStatus(normalizeCellString(getCell('status'))),
      gajiPokok: parseNumeric(getCell('gajiPokok')),
      department: normalizeCellString(getCell('department')),
      jobPosition: normalizeCellString(getCell('jobPosition')) || 'Operator',
      description: normalizeCellString(getCell('description')) || 'Lembur Operasional Produksi',
      tanggalIn: parseDateToIso(getCell('tanggalIn')) || normalizeCellString(getCell('tanggalIn')),
      jamIn: normalizeCellString(getCell('jamIn')),
      tanggalOut: parseDateToIso(getCell('tanggalOut')) || normalizeCellString(getCell('tanggalOut')),
      jamOut: normalizeCellString(getCell('jamOut')),
      hoursWithBreak,
      hoursWithoutBreak,
      jenisLembur,
      paidHours,
      upahLembur,
      paidMultiplier,
      isFatZeroWage,
      isMultiplierCompliant,
    });
  }

  if (ignoredTrailing > 0) {
    notes.push(`${ignoredTrailing} baris catatan non-karyawan (mis. "Hitung di FAT") dilewati secara otomatis.`);
  }

  return { records, headerRowIndex: anchor.headerRowIndex, notes };
}

function parseRevisiSheet(
  rows: unknown[][],
  periodKey: string,
  periodLabel: string
): { records: RevisionRecord[]; headerRowIndex: number; notes: string[] } {
  const anchor = detectHeaderAnchor(rows, REVISI_FIELD_ALIASES, ['employeeId', 'name'], 20, 0);
  if (!anchor) {
    return { records: [], headerRowIndex: -1, notes: ['Header REVISI tidak ditemukan.'] };
  }

  const col = anchor.columnMap;
  const records: RevisionRecord[] = [];
  for (let r = anchor.headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || isTotalRow(row, col.employeeId, col.name)) continue;

    const getCell = (k: string) => (col[k] !== undefined ? row[col[k]] : undefined);
    const employeeId = normalizeNik(getCell('employeeId'));
    const name = normalizeCellString(getCell('name'));
    const amount = parseNumeric(getCell('amount'));
    const keterangan = normalizeCellString(getCell('keterangan'));

    if (!employeeId && !name) continue;
    if (!name || (amount === 0 && !keterangan)) continue;

    records.push({
      periodKey,
      periodLabel,
      employeeId: employeeId || `NONIK-R-${r}`,
      name,
      amount,
      keterangan: keterangan || 'Koreksi Payroll / Absensi',
    });
  }

  return { records, headerRowIndex: anchor.headerRowIndex, notes: [] };
}

function parseBoronganSheet(
  rows: unknown[][],
  unit: 'PRODUKSI' | 'MPC',
  periodKey: string,
  periodLabel: string
): { records: BoronganRecord[]; headerRowIndex: number; notes: string[] } {
  let headerRowIndex = -1;
  let dateColIdx = -1;

  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const idx = row.findIndex((c) => {
      const k = normalizeHeaderKey(c);
      return k === 'tgl' || k === 'tanggal' || k === 'date';
    });
    if (idx !== -1) {
      headerRowIndex = r;
      dateColIdx = idx;
      break;
    }
  }

  if (headerRowIndex === -1 || dateColIdx === -1) {
    return {
      records: [],
      headerRowIndex: -1,
      notes: [`Kolom TGL / TANGGAL tidak ditemukan di sheet BORONGAN ${unit}.`],
    };
  }

  const headerRow = rows[headerRowIndex] ?? [];
  const workerColumns: Array<{ colIdx: number; workerName: string }> = [];

  for (let c = dateColIdx + 1; c < headerRow.length; c++) {
    const label = normalizeCellString(headerRow[c]);
    const upper = label.toUpperCase();
    if (!label) continue;
    if (
      upper === 'TOTAL' ||
      upper === 'JUMLAH' ||
      upper === 'GRAND TOTAL' ||
      upper.startsWith('TOTAL ') ||
      upper === 'KETERANGAN'
    ) {
      continue;
    }
    workerColumns.push({ colIdx: c, workerName: label });
  }

  const workerTotals = new Map<
    string,
    { totalAmount: number; activeDays: number; dailyBreakdown: Array<{ date: string; amount: number }> }
  >();

  for (const wc of workerColumns) {
    workerTotals.set(wc.workerName, { totalAmount: 0, activeDays: 0, dailyBreakdown: [] });
  }

  for (let r = headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    if (isTotalRow(row, dateColIdx, 0)) break;

    const rawDate = row[dateColIdx];
    const dateStr = parseDateToIso(rawDate) || normalizeCellString(rawDate);
    if (!dateStr) continue;

    for (const wc of workerColumns) {
      const val = parseNumeric(row[wc.colIdx]);
      if (val > 0) {
        const entry = workerTotals.get(wc.workerName)!;
        entry.totalAmount += val;
        entry.activeDays += 1;
        entry.dailyBreakdown.push({ date: dateStr, amount: val });
      }
    }
  }

  const records: BoronganRecord[] = [];
  workerTotals.forEach((stats, workerName) => {
    if (stats.totalAmount > 0 || stats.activeDays > 0) {
      records.push({
        periodKey,
        periodLabel,
        unit,
        workerName,
        matchedNik: null,
        totalAmount: stats.totalAmount,
        activeDays: stats.activeDays,
        dailyBreakdown: stats.dailyBreakdown,
      });
    }
  });

  return {
    records,
    headerRowIndex,
    notes: [`${records.length} pekerja borongan ${unit} terdeteksi secara horizontal.`],
  };
}

function parseResignSheet(
  rows: unknown[][],
  periodKey: string,
  periodLabel: string
): { records: MonthlyResignRecord[]; headerRowIndex: number; notes: string[] } {
  const anchor = detectHeaderAnchor(rows, RESIGN_FIELD_ALIASES, ['nik', 'name'], 20, 0);
  if (!anchor) {
    return { records: [], headerRowIndex: -1, notes: ['Header sheet RESIGN tidak ditemukan.'] };
  }

  const col = anchor.columnMap;
  const records: MonthlyResignRecord[] = [];
  for (let r = anchor.headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || isTotalRow(row, col.nik, col.name)) continue;

    const getCell = (k: string) => (col[k] !== undefined ? row[col[k]] : undefined);
    const nik = normalizeNik(getCell('nik'));
    const name = normalizeCellString(getCell('name'));
    if (!nik && !name) continue;
    if (!name || name.toUpperCase() === 'NAMA') continue;

    records.push({
      periodKey,
      periodLabel,
      nik: nik || `NONIK-RES-${r}`,
      name,
      department: normalizeCellString(getCell('department')),
      jobPosition: normalizeCellString(getCell('jobPosition')) || 'Operator',
      joinDate: parseDateToIso(getCell('joinDate')),
      exitDate: parseDateToIso(getCell('exitDate')),
      status: normalizeCellString(getCell('status')) || 'Mengundurkan Diri',
    });
  }

  return { records, headerRowIndex: anchor.headerRowIndex, notes: [] };
}

export function parseSalaryReportWorkbook(
  workbook: XLSX.WorkBook,
  fileName: string
): MonthlyReportDataset {
  // Collect top rows from PAYROLL or ABSENSI or first sheet to extract reporting period
  const primarySheetName =
    workbook.SheetNames.find((s) => s.toUpperCase().includes('PAYROLL')) ||
    workbook.SheetNames.find((s) => s.toUpperCase().includes('ABSENSI')) ||
    workbook.SheetNames[0];

  const primaryRows = primarySheetName
    ? XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[primarySheetName], {
        header: 1,
        defval: '',
        raw: true,
      })
    : [];

  const periodInfo = extractPeriodFromRowsAndFilename(primaryRows, fileName);

  let payrollRecords: PayrollRecord[] = [];
  let overallCost: OverallCostBlock = {
    reportedDirectLabour: null,
    reportedIndirectLabour: null,
    reportedTotal: null,
    calculatedDirectLabour: 0,
    calculatedIndirectLabour: 0,
    calculatedTotal: 0,
    varianceDirect: 0,
    varianceIndirect: 0,
    varianceTotal: 0,
    hasSummaryBlock: false,
  };
  let attendanceRecords: AttendanceRecord[] = [];
  let overtimeRecords: OvertimeRecord[] = [];
  let revisionRecords: RevisionRecord[] = [];
  let boronganProduksi: BoronganRecord[] = [];
  let boronganMpc: BoronganRecord[] = [];
  let resignRecords: MonthlyResignRecord[] = [];
  const extraSheets: GenericExtraSheet[] = [];
  const parseLogs: SheetParseLog[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: true,
    });
    const upper = sheetName.toUpperCase().trim();

    if (upper.includes('PAYROLL') || upper === 'GAJI') {
      const parsed = parsePayrollSheet(rows, periodInfo.periodKey, periodInfo.periodLabel);
      payrollRecords = payrollRecords.concat(parsed.records);
      overallCost = parsed.overallCost;
      parseLogs.push({
        sheetName,
        detectedType: 'PAYROLL',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('ABSEN')) {
      const parsed = parseAbsensiSheet(rows, periodInfo.periodKey, periodInfo.periodLabel);
      attendanceRecords = attendanceRecords.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'ABSENSI',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('LEMBUR') || upper.includes('OVERTIME')) {
      const parsed = parseLemburSheet(rows, periodInfo.periodKey, periodInfo.periodLabel);
      overtimeRecords = overtimeRecords.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'LEMBUR',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('REVISI') || upper.includes('KOREKSI')) {
      const parsed = parseRevisiSheet(rows, periodInfo.periodKey, periodInfo.periodLabel);
      revisionRecords = revisionRecords.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'REVISI',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('BORONGAN') && upper.includes('MPC')) {
      const parsed = parseBoronganSheet(rows, 'MPC', periodInfo.periodKey, periodInfo.periodLabel);
      boronganMpc = boronganMpc.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'BORONGAN_MPC',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('BORONGAN')) {
      const parsed = parseBoronganSheet(rows, 'PRODUKSI', periodInfo.periodKey, periodInfo.periodLabel);
      boronganProduksi = boronganProduksi.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'BORONGAN_PRODUKSI',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('RESIGN') || upper.includes('KELUAR')) {
      const parsed = parseResignSheet(rows, periodInfo.periodKey, periodInfo.periodLabel);
      resignRecords = resignRecords.concat(parsed.records);
      parseLogs.push({
        sheetName,
        detectedType: 'RESIGN',
        status: parsed.records.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.records.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else {
      const extra = parseGenericExtraSheet(sheetName, rows);
      extraSheets.push(extra);
      parseLogs.push({
        sheetName,
        detectedType: 'GENERIC_EXTRA',
        status: 'FALLBACK',
        rowCount: extra.rowCount,
        headerRowIndex: 0,
        notes: [`Sheet tambahan diparsing dengan fallback generik (${extra.headers.length} kolom).`],
      });
    }
  }

  // 2-Way Overtime Reconciliation (Parse-Time):
  // If PAYROLL reports Overtime = 0 (or missing) while LEMBUR has valid UPAH LEMBUR > 0 for the same employee/month,
  // automatically populate/fallback monthly overtime cost & paid hours from LEMBUR.
  if (payrollRecords.length > 0 && overtimeRecords.length > 0) {
    const lemburByNik = new Map<string, { upahLembur: number; paidHours: number }>();
    const lemburByName = new Map<string, { upahLembur: number; paidHours: number }>();

    for (const o of overtimeRecords) {
      if (o.nik && !o.nik.startsWith('NONIK-')) {
        const cur = lemburByNik.get(o.nik) ?? { upahLembur: 0, paidHours: 0 };
        cur.upahLembur += o.upahLembur;
        cur.paidHours += o.paidHours;
        lemburByNik.set(o.nik, cur);
      }
      const normName = o.name.trim().toLowerCase();
      if (normName) {
        const cur = lemburByName.get(normName) ?? { upahLembur: 0, paidHours: 0 };
        cur.upahLembur += o.upahLembur;
        cur.paidHours += o.paidHours;
        lemburByName.set(normName, cur);
      }
    }

    let reconciledRows = 0;
    payrollRecords = payrollRecords.map((p) => {
      const match =
        (p.employeeId && !p.employeeId.startsWith('NONIK-') ? lemburByNik.get(p.employeeId) : undefined) ||
        lemburByName.get(p.name.trim().toLowerCase());
      if (!match) return p;

      let nextOtPay = p.overtimePay;
      let nextOtDur = p.overtimeDuration;
      let changed = false;

      if (p.sourceType === 'HR_CALCULATED' && nextOtPay <= 0 && match.upahLembur > 0) {
        nextOtPay = Math.round(match.upahLembur);
        changed = true;
      }
      if (nextOtDur <= 0 && match.paidHours > 0) {
        nextOtDur = Number(match.paidHours.toFixed(1));
        changed = true;
      }

      if (!changed) return p;
      reconciledRows++;
      return {
        ...p,
        overtimePay: nextOtPay,
        overtimeDuration: nextOtDur,
      };
    });

    if (reconciledRows > 0) {
      const payrollLog = parseLogs.find((l) => l.detectedType === 'PAYROLL');
      if (payrollLog) {
        payrollLog.notes.push(
          `Rekonsiliasi 2-arah PAYROLL ↔ LEMBUR: ${reconciledRows} baris karyawan otomatis dilengkapi biaya/jam lembur dari sheet LEMBUR.`
        );
      }
    }
  }

  return {
    id: `${periodInfo.periodKey}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName,
    uploadedAt: new Date().toISOString(),
    periodKey: periodInfo.periodKey,
    periodLabel: periodInfo.periodLabel,
    year: periodInfo.year,
    month: periodInfo.month,
    cutoffRange: periodInfo.cutoffRange,
    payrollRecords,
    overallCost,
    attendanceRecords,
    overtimeRecords,
    revisionRecords,
    boronganProduksi,
    boronganMpc,
    resignRecords,
    extraSheets,
    parseLogs,
  };
}

export async function parseSalaryReportFile(file: File): Promise<MonthlyReportDataset> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseSalaryReportWorkbook(workbook, file.name);
}
