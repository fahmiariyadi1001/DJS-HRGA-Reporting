import * as XLSX from 'xlsx';
import type {
  AttendanceRecord,
  MasterDatabaseDataset,
  MasterEmployee,
  MonthlyReportDataset,
  MonthlyResignRecord,
  OvertimeRecord,
  PayrollRecord,
} from '../types/hrga';
import {
  INDONESIAN_MONTHS,
  MONTH_LABELS_ID,
  normalizeAccountNumber,
  normalizeCellString,
  normalizeClassification,
  normalizeEmploymentStatus,
  normalizeGender,
  normalizeMasterDepartment,
  normalizeNik,
  parseDateToIso,
  parseNumeric,
  parsePercentage,
  parseShiftGroup,
  UNREGISTERED_DB_LABEL,
} from './schemaDetector';

export interface MasterCorrectionSummary {
  fileName: string;
  importedAt: string;
  sheetsDetected: string[];
  masterEmployeeCount: number;
  masterActiveCount: number;
  masterResignedCount: number;
  payrollMonthsUpdated: number;
  payrollRowsUpdated: number;
  attendanceMonthsUpdated: number;
  attendanceRowsUpdated: number;
  movementRowsUpdated: number;
  message: string;
}

export interface MasterCorrectionImportResult {
  masterDb: MasterDatabaseDataset | null;
  monthlyReports: MonthlyReportDataset[];
  summary: MasterCorrectionSummary;
}

function findSheetByCanonicalName(wb: XLSX.WorkBook, target: string): string | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = norm(target);
  return wb.SheetNames.find((name) => norm(name) === want);
}

function normalizeColMap(headerRow: unknown[]): Record<string, number> {
  const map: Record<string, number> = {};
  headerRow.forEach((cell, idx) => {
    const key = normalizeCellString(cell)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (key && map[key] === undefined) {
      map[key] = idx;
    }
  });
  return map;
}

function readRowCell(row: unknown[], colMap: Record<string, number>, ...keys: string[]): unknown {
  for (const k of keys) {
    const idx = colMap[k];
    if (idx !== undefined && idx < row.length) {
      return row[idx];
    }
  }
  return undefined;
}

function parsePeriodValue(raw: unknown): {
  periodKey: string;
  periodLabel: string;
  year: number;
  month: number;
  cutoffRange: string;
} | null {
  const str = normalizeCellString(raw);
  if (!str) return null;

  let year: number | null = null;
  let month: number | null = null;

  // YYYY-MM or YYYY/MM
  const ym = str.match(/^(20\d{2})[-/](\d{1,2})/);
  if (ym) {
    year = Number(ym[1]);
    month = Number(ym[2]);
  }

  // Month Name YYYY (e.g. "November 2026" or "Nov 2026")
  if (!year || !month) {
    const textMatch = str.match(/([A-Za-z]+)\s+(20\d{2})/);
    if (textMatch) {
      const m = INDONESIAN_MONTHS[textMatch[1].toLowerCase()];
      if (m) {
        month = m;
        year = Number(textMatch[2]);
      }
    }
  }

  // Excel Date serial or ISO date
  if (!year || !month) {
    const iso = parseDateToIso(raw);
    if (iso) {
      const parts = iso.split('-');
      year = Number(parts[0]);
      month = Number(parts[1]);
    }
  }

  if (!year || !month || month < 1 || month > 12) return null;

  const periodKey = `${year}-${String(month).padStart(2, '0')}`;
  const periodLabel = `${MONTH_LABELS_ID[month - 1]} ${year}`;
  const prevIdx = month === 1 ? 11 : month - 2;
  const prevYear = month === 1 ? year - 1 : year;
  const cutoffRange = `21 ${MONTH_LABELS_ID[prevIdx]} ${prevYear} - 20 ${periodLabel}`;

  return { periodKey, periodLabel, year, month, cutoffRange };
}

function createEmptyMonthlyReport(
  period: { periodKey: string; periodLabel: string; year: number; month: number; cutoffRange: string },
  fileName: string
): MonthlyReportDataset {
  return {
    id: `CORR-${period.periodKey}-${Date.now()}`,
    fileName,
    uploadedAt: new Date().toISOString(),
    periodKey: period.periodKey,
    periodLabel: period.periodLabel,
    year: period.year,
    month: period.month,
    cutoffRange: period.cutoffRange,
    payrollRecords: [],
    overallCost: {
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
    },
    attendanceRecords: [],
    overtimeRecords: [],
    revisionRecords: [],
    boronganProduksi: [],
    boronganMpc: [],
    resignRecords: [],
    extraSheets: [],
    parseLogs: [],
    isCorrectionImport: true,
  };
}

function computeDaysDiff(targetIso: string | null, refDate: Date): number | null {
  if (!targetIso) return null;
  const target = new Date(`${targetIso}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) return null;
  const refUtc = Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate());
  return Math.round((target.getTime() - refUtc) / 86400000);
}

function computeYearsOfService(joinIso: string | null, endDate: Date): number | null {
  if (!joinIso) return null;
  const join = new Date(`${joinIso}T00:00:00Z`);
  if (Number.isNaN(join.getTime())) return null;
  const diffDays = (endDate.getTime() - join.getTime()) / 86400000;
  if (diffDays < 0) return 0;
  return Number((diffDays / 365.25).toFixed(2));
}

function splitCompanyBpjs(
  totalBpjs: number,
  prior?: PayrollRecord
): { bpjsKes: number; jht: number; jkk: number; jkm: number } {
  const cleanTotal = Math.max(0, Math.round(totalBpjs));
  if (prior) {
    const priorSum = Math.round(
      prior.bpjsKesPerusahaan + prior.jhtPerusahaan + prior.jkkPerusahaan + prior.jkmPerusahaan
    );
    if (priorSum === cleanTotal) {
      return {
        bpjsKes: prior.bpjsKesPerusahaan,
        jht: prior.jhtPerusahaan,
        jkk: prior.jkkPerusahaan,
        jkm: prior.jkmPerusahaan,
      };
    }
  }
  if (cleanTotal === 0) return { bpjsKes: 0, jht: 0, jkk: 0, jkm: 0 };
  const jht = Math.round(cleanTotal * (3.7 / 8.89));
  const jkk = Math.round(cleanTotal * (0.89 / 8.89));
  const jkm = Math.round(cleanTotal * (0.3 / 8.89));
  const bpjsKes = Math.max(0, cleanTotal - jht - jkk - jkm);
  return { bpjsKes, jht, jkk, jkm };
}

function syncPeriodOvertimeRecords(
  periodKey: string,
  periodLabel: string,
  editedPayrollRows: PayrollRecord[],
  existingOvertime: OvertimeRecord[]
): OvertimeRecord[] {
  const existingByNik = new Map<string, OvertimeRecord[]>();
  for (const o of existingOvertime) {
    const list = existingByNik.get(o.nik) ?? [];
    list.push(o);
    existingByNik.set(o.nik, list);
  }

  const nextOvertime: OvertimeRecord[] = [];
  const handledNiks = new Set<string>();

  for (const p of editedPayrollRows) {
    const nik = p.employeeId;
    handledNiks.add(nik);
    const priorList = existingByNik.get(nik) ?? [];
    const targetPay = Math.max(0, Math.round(p.overtimePay));
    const targetHours = Math.max(0, Number(p.overtimeDuration.toFixed(1)));

    if (targetPay === 0 && targetHours === 0) {
      // User explicitly zeroed out overtime for this employee/month -> omit prior overtime rows
      continue;
    }

    if (priorList.length > 0) {
      const priorPaySum = priorList.reduce((s, r) => s + r.upahLembur, 0);
      const priorHoursSum = priorList.reduce((s, r) => s + r.paidHours, 0);

      // Keep detailed transactions intact when totals match (within Rp 5 / 0.1 jam tolerance)
      if (Math.abs(priorPaySum - targetPay) <= 5 && Math.abs(priorHoursSum - targetHours) <= 0.15) {
        priorList.forEach((r) =>
          nextOvertime.push({
            ...r,
            name: p.name,
            department: p.department,
            status: p.employmentStatus,
          })
        );
        continue;
      }

      // Scale existing transactions proportionally so root-cause descriptions stay intact while exact sums match edited numbers
      let remainingPay = targetPay;
      let remainingHours = targetHours;
      priorList.forEach((r, idx) => {
        const isLast = idx === priorList.length - 1;
        const payShare = isLast
          ? remainingPay
          : priorPaySum > 0
            ? Math.round((r.upahLembur / priorPaySum) * targetPay)
            : Math.round(targetPay / priorList.length);
        const hrsShare = isLast
          ? Number(Math.max(0, remainingHours).toFixed(1))
          : priorHoursSum > 0
            ? Number(((r.paidHours / priorHoursSum) * targetHours).toFixed(1))
            : Number((targetHours / priorList.length).toFixed(1));

        remainingPay -= payShare;
        remainingHours = Number((remainingHours - hrsShare).toFixed(1));
        const actualHrs = r.hoursWithoutBreak > 0 ? r.hoursWithoutBreak : Number((hrsShare / 1.8).toFixed(1));

        nextOvertime.push({
          ...r,
          name: p.name,
          department: p.department,
          status: p.employmentStatus,
          paidHours: hrsShare,
          upahLembur: payShare,
          paidMultiplier: actualHrs > 0 ? Number((hrsShare / actualHrs).toFixed(2)) : r.paidMultiplier,
          isFatZeroWage: p.sourceType === 'FAT_CALCULATED' && hrsShare > 0 && payShare === 0,
        });
      });
    } else {
      // Synthesize a clean reconciled overtime transaction for newly added/edited overtime figures
      const estActual = targetHours > 0 ? Number((targetHours / 1.8).toFixed(1)) : 0;
      nextOvertime.push({
        id: `${periodKey}-OT-CORR-${nik}`,
        periodKey,
        periodLabel,
        nik,
        name: p.name,
        status: p.employmentStatus,
        gajiPokok: p.basicSalary,
        department: p.department,
        jobPosition: p.jobPosition || 'Operator',
        description: 'Koreksi Lembur (Import Master Excel)',
        tanggalIn: `${periodKey}-15`,
        jamIn: '16:30',
        tanggalOut: `${periodKey}-15`,
        jamOut: '20:00',
        hoursWithBreak: estActual,
        hoursWithoutBreak: estActual,
        jenisLembur: 'Hari Kerja',
        paidHours: targetHours,
        upahLembur: targetPay,
        paidMultiplier: estActual > 0 ? Number((targetHours / estActual).toFixed(2)) : 1.8,
        isFatZeroWage: p.sourceType === 'FAT_CALCULATED' && targetHours > 0 && targetPay === 0,
        isMultiplierCompliant: true,
      });
    }
  }

  return nextOvertime;
}

export function parseMasterCorrectionWorkbook(
  workbook: XLSX.WorkBook,
  fileName: string,
  currentMasterDb: MasterDatabaseDataset | null,
  currentMonthlyReports: MonthlyReportDataset[],
  referenceDate = new Date()
): MasterCorrectionImportResult {
  const masterSheetName = findSheetByCanonicalName(workbook, 'Master_Karyawan_Clean');
  const payrollSheetName = findSheetByCanonicalName(workbook, 'Rekap_Payroll_Bulanan');
  const absensiSheetName = findSheetByCanonicalName(workbook, 'Rekap_Absensi_Bulanan');
  const mutasiSheetName = findSheetByCanonicalName(workbook, 'Mutasi_In_Out');

  const sheetsDetected = [masterSheetName, payrollSheetName, absensiSheetName, mutasiSheetName].filter(
    (s): s is string => Boolean(s)
  );

  if (sheetsDetected.length === 0) {
    throw new Error(
      `File "${fileName}" tidak mengandung sheet koreksi yang dikenali (Master_Karyawan_Clean, Rekap_Payroll_Bulanan, Rekap_Absensi_Bulanan, atau Mutasi_In_Out). Gunakan file hasil Export Master Excel.`
    );
  }

  let nextMasterDb: MasterDatabaseDataset | null = currentMasterDb
    ? {
        ...currentMasterDb,
        activeEmployees: [...currentMasterDb.activeEmployees],
        resignedEmployees: [...currentMasterDb.resignedEmployees],
        parseLogs: [...currentMasterDb.parseLogs],
      }
    : null;

  const existingMasterByNik = new Map<string, MasterEmployee>();
  if (currentMasterDb) {
    [...currentMasterDb.resignedEmployees, ...currentMasterDb.activeEmployees].forEach((e) => {
      existingMasterByNik.set(normalizeNik(e.employeeCode), e);
    });
  }

  let masterActiveCount = 0;
  let masterResignedCount = 0;

  // 1. Parse Master_Karyawan_Clean (authoritative override)
  if (masterSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[masterSheetName], {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.length >= 1) {
      const colMap = normalizeColMap(rows[0] ?? []);
      const activeEmployees: MasterEmployee[] = [];
      const resignedEmployees: MasterEmployee[] = [];

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;

        const nik = normalizeNik(readRowCell(row, colMap, 'nik', 'employee_code', 'employee_id'));
        const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name'));
        if (!nik && !name) continue;
        if (name.toLowerCase().includes('tidak ada data master')) continue;

        const prior = nik ? existingMasterByNik.get(nik) : undefined;
        const department =
          normalizeMasterDepartment(
            normalizeCellString(readRowCell(row, colMap, 'departemen', 'department'))
          ) || UNREGISTERED_DB_LABEL;
        const jobPosition =
          normalizeCellString(readRowCell(row, colMap, 'jabatan', 'job_position')) ||
          prior?.jobPosition ||
          'Operator';
        const workSection =
          normalizeCellString(readRowCell(row, colMap, 'work_section', 'section')) ||
          prior?.workSection ||
          department;
        const rawCls = normalizeCellString(readRowCell(row, colMap, 'klasifikasi', 'job_classification'));
        const jobClassification = rawCls
          ? normalizeClassification(rawCls)
          : prior?.jobClassification || 'DIRECT LABOUR';
        const rawStatus = normalizeCellString(readRowCell(row, colMap, 'status_kerja', 'employment_status'));
        const employmentStatus = rawStatus
          ? normalizeEmploymentStatus(rawStatus)
          : prior?.employmentStatus || UNREGISTERED_DB_LABEL;
        const salaryType =
          normalizeCellString(readRowCell(row, colMap, 'salary_type', 'salary_scheme')) ||
          prior?.salaryType ||
          'Bulanan';
        const joinDate = parseDateToIso(readRowCell(row, colMap, 'join_date', 'tanggal_masuk')) ?? prior?.joinDate ?? null;
        const contractEffectiveDate =
          parseDateToIso(readRowCell(row, colMap, 'contract_effective', 'effective_date')) ??
          prior?.contractEffectiveDate ??
          null;
        const contractDeadlineDate =
          parseDateToIso(readRowCell(row, colMap, 'contract_deadline', 'akhir_kontrak', 'deadline_date')) ??
          prior?.contractDeadlineDate ??
          null;
        const lastDate = parseDateToIso(readRowCell(row, colMap, 'last_date', 'tanggal_keluar')) ?? null;
        const statusAktifRaw = normalizeCellString(readRowCell(row, colMap, 'status_aktif')).toUpperCase();
        const isResigned =
          statusAktifRaw === 'RESIGNED' ||
          statusAktifRaw === 'KELUAR' ||
          statusAktifRaw === 'NONAKTIF' ||
          statusAktifRaw === 'TIDAK AKTIF' ||
          statusAktifRaw === 'INACTIVE' ||
          (statusAktifRaw === '' && Boolean(lastDate));

        const statusPtkp =
          normalizeCellString(readRowCell(row, colMap, 'ptkp', 'status_ptkp')) ||
          prior?.statusPtkp ||
          'TK/0';
        const rawGender = normalizeCellString(readRowCell(row, colMap, 'gender'));
        const gender = rawGender ? normalizeGender(rawGender) : prior?.gender || 'TIDAK DIKETAHUI';
        const rawAgeVal = readRowCell(row, colMap, 'age', 'usia');
        const parsedAge = normalizeCellString(rawAgeVal) !== '' ? parseNumeric(rawAgeVal) : null;
        const age = parsedAge && parsedAge > 0 ? Math.round(parsedAge) : prior?.age ?? null;
        const accountNumber =
          normalizeAccountNumber(readRowCell(row, colMap, 'no_rekening', 'account_number')) ||
          prior?.accountNumber ||
          '';

        const endDate = isResigned && lastDate ? new Date(`${lastDate}T00:00:00Z`) : referenceDate;
        const lengthOfServiceYears = computeYearsOfService(joinDate, endDate) ?? prior?.lengthOfServiceYears ?? null;
        const deadlineDays = isResigned ? null : computeDaysDiff(contractDeadlineDate, referenceDate);

        const kategoriPph21 =
          prior?.kategoriPph21 ||
          (statusPtkp === 'TK/0' || statusPtkp === 'K/0'
            ? 'TER A'
            : statusPtkp === 'K/1' || statusPtkp === 'K/2'
              ? 'TER B'
              : 'TER C');

        const emp: MasterEmployee = {
          employeeCode: nik || `CORR-M-${r}`,
          name: name || prior?.name || 'Tanpa Nama',
          birthplace: prior?.birthplace || '',
          birthDate: prior?.birthDate || null,
          age,
          gender,
          religion: prior?.religion || 'Tidak Tercatat',
          idCardAddress: prior?.idCardAddress || '',
          domicileCity: prior?.domicileCity || 'Tidak Tercatat',
          maritalStatus: prior?.maritalStatus || 'Tidak Tercatat',
          education: prior?.education || 'Tidak Tercatat',
          statusPtkp,
          kategoriPph21,
          npwp: prior?.npwp || '',
          bpjsKesehatan: prior?.bpjsKesehatan || '',
          bpjsKetenagakerjaan: prior?.bpjsKetenagakerjaan || '',
          emergencyContact: prior?.emergencyContact || '',
          workArea: prior?.workArea || 'Kapuk Plant',
          jobClassification,
          workSection,
          jobPosition,
          department,
          costCenter: prior?.costCenter || `CC-${department.slice(0, 3)}`,
          joinDate,
          lengthOfServiceYears,
          contractEffectiveDate,
          contractDeadlineDate,
          deadlineDays,
          employmentStatus,
          salaryType,
          bank: prior?.bank || 'BCA',
          accountNumber,
          bankAccountHolder: prior?.bankAccountHolder || name,
          completenessScore: prior?.completenessScore ?? 90,
          missingFields: prior?.missingFields ?? [],
          isActivePool: !isResigned,
          lastDate,
          exitReason: prior?.exitReason || (isResigned ? 'Koreksi Master Excel' : ''),
        };

        if (isResigned) {
          resignedEmployees.push(emp);
        } else {
          activeEmployees.push(emp);
        }
      }

      if (activeEmployees.length > 0 || resignedEmployees.length > 0) {
        masterActiveCount = activeEmployees.length;
        masterResignedCount = resignedEmployees.length;
        nextMasterDb = {
          fileName: `${fileName} (Koreksi Master)`,
          uploadedAt: new Date().toISOString(),
          activeEmployees,
          resignedEmployees,
          extraSheets: currentMasterDb?.extraSheets ?? [],
          parseLogs: [
            {
              sheetName: masterSheetName,
              detectedType: 'DATA_KARYAWAN',
              status: 'OK',
              rowCount: activeEmployees.length + resignedEmployees.length,
              headerRowIndex: 0,
              notes: [
                `Import Koreksi Excel: ${activeEmployees.length} karyawan aktif, ${resignedEmployees.length} resigned dimuat sebagai data otoritatif.`,
              ],
            },
          ],
        };
      }
    }
  }

  // Build updated master lookup for enriching monthly records
  const updatedMasterByNik = new Map<string, MasterEmployee>();
  if (nextMasterDb) {
    [...nextMasterDb.resignedEmployees, ...nextMasterDb.activeEmployees].forEach((e) => {
      updatedMasterByNik.set(normalizeNik(e.employeeCode), e);
    });
  }

  // Clone existing monthly reports keyed by periodKey
  const reportsByPeriod = new Map<string, MonthlyReportDataset>();
  for (const rep of currentMonthlyReports) {
    reportsByPeriod.set(rep.periodKey, {
      ...rep,
      payrollRecords: [...rep.payrollRecords],
      attendanceRecords: [...rep.attendanceRecords],
      overtimeRecords: [...rep.overtimeRecords],
      resignRecords: [...rep.resignRecords],
      parseLogs: [...rep.parseLogs],
    });
  }

  // 2. Parse Rekap_Payroll_Bulanan
  let payrollMonthsUpdated = 0;
  let payrollRowsUpdated = 0;

  if (payrollSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[payrollSheetName], {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.length >= 2) {
      const colMap = normalizeColMap(rows[0] ?? []);
      const grouped = new Map<
        string,
        {
          period: NonNullable<ReturnType<typeof parsePeriodValue>>;
          rows: Array<{ row: unknown[]; rowIndex: number }>;
        }
      >();

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;
        const period = parsePeriodValue(readRowCell(row, colMap, 'periode_bulan', 'periode'));
        const nik = normalizeNik(readRowCell(row, colMap, 'nik', 'employee_id', 'employee_code'));
        const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name'));
        if (!period || (!nik && !name)) continue;

        const bucket = grouped.get(period.periodKey) ?? { period, rows: [] };
        bucket.rows.push({ row, rowIndex: r });
        grouped.set(period.periodKey, bucket);
      }

      grouped.forEach(({ period, rows: periodRows }, periodKey) => {
        const existing = reportsByPeriod.get(periodKey) ?? createEmptyMonthlyReport(period, fileName);
        const priorByNik = new Map(existing.payrollRecords.map((p) => [normalizeNik(p.employeeId), p]));

        const editedPayroll: PayrollRecord[] = periodRows.map(({ row, rowIndex }) => {
          const nik = normalizeNik(readRowCell(row, colMap, 'nik', 'employee_id', 'employee_code')) || `CORR-P-${rowIndex}`;
          const prior = priorByNik.get(nik);
          const masterEmp = updatedMasterByNik.get(nik);

          const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name')) || prior?.name || masterEmp?.name || 'Tanpa Nama';
          const rawDept = normalizeCellString(readRowCell(row, colMap, 'departemen', 'department'));
          const department = masterEmp
            ? normalizeMasterDepartment(masterEmp.department) || UNREGISTERED_DB_LABEL
            : normalizeMasterDepartment(rawDept) || prior?.department || UNREGISTERED_DB_LABEL;

          const rawStatus = normalizeCellString(readRowCell(row, colMap, 'status_kerja', 'employment_status'));
          const employmentStatus = masterEmp
            ? normalizeEmploymentStatus(masterEmp.employmentStatus)
            : rawStatus
              ? normalizeEmploymentStatus(rawStatus)
              : prior?.employmentStatus || UNREGISTERED_DB_LABEL;

          const rawSource = normalizeCellString(readRowCell(row, colMap, 'source_payroll', 'source_type')).toUpperCase();
          const sourceType: PayrollRecord['sourceType'] =
            rawSource.includes('FAT') ? 'FAT_CALCULATED' : 'HR_CALCULATED';

          const basicSalary = parseNumeric(readRowCell(row, colMap, 'basic_salary', 'gaji_pokok'));
          const insentif = parseNumeric(readRowCell(row, colMap, 'insentif'));
          const overtimePay = parseNumeric(readRowCell(row, colMap, 'biaya_lembur', 'overtime', 'lembur'));
          const overtimeDuration = parseNumeric(readRowCell(row, colMap, 'jam_lembur', 'overtime_duration'));
          const revisiPay = parseNumeric(readRowCell(row, colMap, 'revisi', 'revisi_pay'));
          const bpjsTotal = parseNumeric(readRowCell(row, colMap, 'bpjs_perusahaan', 'company_bpjs'));
          const bpjsParts = splitCompanyBpjs(bpjsTotal, prior);

          const rawGross = parseNumeric(readRowCell(row, colMap, 'gross_salary', 'payroll_bruto'));
          const computedGross =
            basicSalary + insentif + overtimePay + revisiPay + bpjsParts.bpjsKes + bpjsParts.jht + bpjsParts.jkk + bpjsParts.jkm;
          const grossSalary = sourceType === 'FAT_CALCULATED' ? 0 : rawGross > 0 ? rawGross : computedGross;

          const potonganKehadiran = Math.abs(parseNumeric(readRowCell(row, colMap, 'potongan_kehadiran')));
          const potonganBarangHilang = Math.abs(
            parseNumeric(readRowCell(row, colMap, 'potongan_barang', 'potongan_barang_hilang'))
          );
          const rawTotalDeduction = Math.abs(parseNumeric(readRowCell(row, colMap, 'total_deduction', 'total_potongan')));
          const bpjsKesKaryawan = prior?.bpjsKesKaryawan ?? 0;
          const jhtPekerja = prior?.jhtPekerja ?? 0;
          const pph21 = prior?.pph21 ?? 0;
          const totalDeduction =
            sourceType === 'FAT_CALCULATED'
              ? 0
              : rawTotalDeduction > 0
                ? rawTotalDeduction
                : potonganKehadiran + potonganBarangHilang + bpjsKesKaryawan + jhtPekerja + pph21;

          const rawThp = parseNumeric(readRowCell(row, colMap, 'take_home_pay', 'thp'));
          const takeHomePay =
            sourceType === 'FAT_CALCULATED'
              ? 0
              : rawThp > 0
                ? rawThp
                : Math.max(0, basicSalary + insentif + overtimePay + revisiPay - totalDeduction);

          return {
            periodKey: period.periodKey,
            periodLabel: period.periodLabel,
            employeeId: nik,
            name,
            department,
            jobPosition: masterEmp?.jobPosition || prior?.jobPosition || 'Operator',
            jobClassification: masterEmp?.jobClassification || prior?.jobClassification || 'DIRECT LABOUR',
            employmentStatus,
            salaryScheme: masterEmp?.salaryType || prior?.salaryScheme || (sourceType === 'FAT_CALCULATED' ? 'Hitung di FAT' : 'Bulanan'),
            sourceType,
            basicSalary,
            insentif,
            overtimePay,
            revisiPay,
            bpjsKesPerusahaan: bpjsParts.bpjsKes,
            jhtPerusahaan: bpjsParts.jht,
            jkkPerusahaan: bpjsParts.jkk,
            jkmPerusahaan: bpjsParts.jkm,
            grossSalary,
            potonganKehadiran,
            potonganBarangHilang,
            bpjsKesKaryawan,
            jhtPekerja,
            pph21,
            totalDeduction,
            takeHomePay,
            grossForTax: grossSalary,
            roundedThp: Math.round(takeHomePay / 100) * 100,
            inDays: prior?.inDays ?? 22,
            shift3Days: prior?.shift3Days ?? 0,
            sdDays: prior?.sdDays ?? 0,
            sDays: prior?.sDays ?? 0,
            iDays: prior?.iDays ?? 0,
            aDays: prior?.aDays ?? 0,
            hdDays: prior?.hdDays ?? 0,
            ctDays: prior?.ctDays ?? 0,
            overtimeRate: prior?.overtimeRate ?? (basicSalary > 0 ? Math.round(basicSalary / 173) : 0),
            overtimeDuration,
            bank: masterEmp?.bank || prior?.bank || 'BCA',
            accountNumber: masterEmp?.accountNumber || prior?.accountNumber || '',
          };
        });

        const hrOnly = editedPayroll.filter((p) => p.sourceType === 'HR_CALCULATED');
        const calcDirect = hrOnly
          .filter((p) => p.jobClassification === 'DIRECT LABOUR')
          .reduce((s, p) => s + p.grossSalary, 0);
        const calcIndirect = hrOnly
          .filter((p) => p.jobClassification !== 'DIRECT LABOUR')
          .reduce((s, p) => s + p.grossSalary, 0);
        const calcTotal = calcDirect + calcIndirect;

        const syncedOvertime = syncPeriodOvertimeRecords(
          period.periodKey,
          period.periodLabel,
          editedPayroll,
          existing.overtimeRecords
        );

        reportsByPeriod.set(periodKey, {
          ...existing,
          payrollRecords: editedPayroll,
          overtimeRecords: syncedOvertime,
          isCorrectionImport: true,
          overallCost: {
            ...existing.overallCost,
            calculatedDirectLabour: calcDirect,
            calculatedIndirectLabour: calcIndirect,
            calculatedTotal: calcTotal,
            varianceDirect:
              existing.overallCost.reportedDirectLabour !== null
                ? existing.overallCost.reportedDirectLabour - calcDirect
                : 0,
            varianceIndirect:
              existing.overallCost.reportedIndirectLabour !== null
                ? existing.overallCost.reportedIndirectLabour - calcIndirect
                : 0,
            varianceTotal:
              existing.overallCost.reportedTotal !== null
                ? existing.overallCost.reportedTotal - calcTotal
                : 0,
          },
          parseLogs: [
            ...existing.parseLogs.filter((l) => l.sheetName !== payrollSheetName),
            {
              sheetName: payrollSheetName,
              detectedType: 'PAYROLL',
              status: 'OK',
              rowCount: editedPayroll.length,
              headerRowIndex: 0,
              notes: [`Koreksi Excel diterapkan (${editedPayroll.length} baris payroll & lembur).`],
            },
          ],
        });

        payrollMonthsUpdated++;
        payrollRowsUpdated += editedPayroll.length;
      });
    }
  }

  // 3. Parse Rekap_Absensi_Bulanan
  let attendanceMonthsUpdated = 0;
  let attendanceRowsUpdated = 0;

  if (absensiSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[absensiSheetName], {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.length >= 2) {
      const colMap = normalizeColMap(rows[0] ?? []);
      const grouped = new Map<
        string,
        {
          period: NonNullable<ReturnType<typeof parsePeriodValue>>;
          rows: Array<{ row: unknown[]; rowIndex: number }>;
        }
      >();

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;
        const period = parsePeriodValue(readRowCell(row, colMap, 'periode_bulan', 'periode'));
        const nik = normalizeNik(readRowCell(row, colMap, 'nik', 'employee_id', 'employee_code'));
        const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name'));
        if (!period || (!nik && !name)) continue;

        const bucket = grouped.get(period.periodKey) ?? { period, rows: [] };
        bucket.rows.push({ row, rowIndex: r });
        grouped.set(period.periodKey, bucket);
      }

      grouped.forEach(({ period, rows: periodRows }, periodKey) => {
        const existing = reportsByPeriod.get(periodKey) ?? createEmptyMonthlyReport(period, fileName);
        const priorByNik = new Map(existing.attendanceRecords.map((a) => [normalizeNik(a.nik), a]));

        const editedAttendance: AttendanceRecord[] = periodRows.map(({ row, rowIndex }) => {
          const nik = normalizeNik(readRowCell(row, colMap, 'nik', 'employee_id', 'employee_code')) || `CORR-A-${rowIndex}`;
          const prior = priorByNik.get(nik);
          const masterEmp = updatedMasterByNik.get(nik);

          const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name')) || prior?.name || masterEmp?.name || 'Tanpa Nama';
          const rawDept = normalizeCellString(readRowCell(row, colMap, 'departemen', 'department'));
          const department = masterEmp
            ? normalizeMasterDepartment(masterEmp.department) || UNREGISTERED_DB_LABEL
            : normalizeMasterDepartment(rawDept) || prior?.department || UNREGISTERED_DB_LABEL;

          const parsedGrup = parseShiftGroup(normalizeCellString(readRowCell(row, colMap, 'grup_shift', 'grup')));
          const shift1 = parseNumeric(readRowCell(row, colMap, 'shift_1', 'shift1'));
          const shift2 = parseNumeric(readRowCell(row, colMap, 'shift_2', 'shift2'));
          const shift3 = parseNumeric(readRowCell(row, colMap, 'shift_3', 'shift3'));
          const targetWorkDays = parseNumeric(readRowCell(row, colMap, 'target_hari_kerja')) || prior?.targetWorkDays || 22;
          const actualRaw = parseNumeric(readRowCell(row, colMap, 'actual_hari_kerja'));
          const actualWorkDays = actualRaw > 0 ? actualRaw : shift1 + shift2 + shift3;
          const rawPct = parsePercentage(readRowCell(row, colMap, 'persen_kehadiran', 'kehadiran'));
          const attendancePct =
            rawPct > 0
              ? Math.min(100, rawPct)
              : targetWorkDays > 0
                ? Number(Math.min(100, (actualWorkDays / targetWorkDays) * 100).toFixed(2))
                : 0;

          const ctDays = parseNumeric(readRowCell(row, colMap, 'cuti_ct', 'ct'));
          const sdDays = parseNumeric(readRowCell(row, colMap, 'sakit_dokter_sd', 'sd'));
          const sDays = parseNumeric(readRowCell(row, colMap, 'sakit_s', 's'));
          const iDays = parseNumeric(readRowCell(row, colMap, 'izin_i', 'i'));
          const aDays = parseNumeric(readRowCell(row, colMap, 'alpa_a', 'a'));
          const kkDays = parseNumeric(readRowCell(row, colMap, 'kecelakaan_kerja_kk', 'kk'));
          const totalPotonganRaw = readRowCell(row, colMap, 'total_hari_potongan');
          const totalPotonganDays =
            normalizeCellString(totalPotonganRaw) !== ''
              ? parseNumeric(totalPotonganRaw)
              : aDays + sDays + iDays;

          return {
            periodKey: period.periodKey,
            periodLabel: period.periodLabel,
            nik,
            name,
            kategori: masterEmp?.jobClassification || prior?.kategori || 'DIRECT LABOUR',
            grup: parsedGrup.isShiftGroup ? parsedGrup.normalizedLabel : '',
            department,
            status: masterEmp ? normalizeEmploymentStatus(masterEmp.employmentStatus) : prior?.status || UNREGISTERED_DB_LABEL,
            shift1,
            shift2,
            shift3,
            halfDay: prior?.halfDay ?? 0,
            actualWorkDays,
            offDays: prior?.offDays ?? 8,
            lhbDays: prior?.lhbDays ?? 0,
            ctDays,
            sdDays,
            kkDays,
            sDays,
            iDays,
            aDays,
            targetWorkDays,
            attendancePct,
            totalPotonganDays,
            dailyGrid: prior?.dailyGrid ?? {},
          };
        });

        reportsByPeriod.set(periodKey, {
          ...existing,
          attendanceRecords: editedAttendance,
          parseLogs: [
            ...existing.parseLogs.filter((l) => l.sheetName !== absensiSheetName),
            {
              sheetName: absensiSheetName,
              detectedType: 'ABSENSI',
              status: 'OK',
              rowCount: editedAttendance.length,
              headerRowIndex: 0,
              notes: [`Koreksi Excel diterapkan (${editedAttendance.length} baris absensi).`],
            },
          ],
        });

        attendanceMonthsUpdated++;
        attendanceRowsUpdated += editedAttendance.length;
      });
    }
  }

  // 4. Parse Mutasi_In_Out
  let movementRowsUpdated = 0;
  if (mutasiSheetName) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[mutasiSheetName], {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.length >= 2) {
      const colMap = normalizeColMap(rows[0] ?? []);
      const exitsByPeriod = new Map<string, { period: NonNullable<ReturnType<typeof parsePeriodValue>>; records: MonthlyResignRecord[] }>();

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;
        const period = parsePeriodValue(readRowCell(row, colMap, 'periode_bulan', 'periode'));
        const nik = normalizeNik(readRowCell(row, colMap, 'nik'));
        const name = normalizeCellString(readRowCell(row, colMap, 'nama', 'name'));
        if (!period || (!nik && !name)) continue;

        const tipeRaw = normalizeCellString(readRowCell(row, colMap, 'tipe_mutasi', 'tipe')).toUpperCase();
        const rawDept = normalizeCellString(readRowCell(row, colMap, 'departemen', 'department'));
        const tanggalEfektif = parseDateToIso(readRowCell(row, colMap, 'tanggal_efektif', 'tanggal'));
        const sumber = normalizeCellString(readRowCell(row, colMap, 'sumber_deteksi', 'sumber_sinyal'));
        const masterEmp = nik ? updatedMasterByNik.get(nik) : undefined;
        const department = masterEmp
          ? normalizeMasterDepartment(masterEmp.department) || UNREGISTERED_DB_LABEL
          : normalizeMasterDepartment(rawDept) || UNREGISTERED_DB_LABEL;

        movementRowsUpdated++;

        if (tipeRaw === 'KELUAR' || tipeRaw === 'EXIT' || tipeRaw === 'RESIGN') {
          const bucket = exitsByPeriod.get(period.periodKey) ?? { period, records: [] };
          bucket.records.push({
            periodKey: period.periodKey,
            periodLabel: period.periodLabel,
            nik: nik || `CORR-RES-${r}`,
            name: name || masterEmp?.name || 'Tanpa Nama',
            department,
            jobPosition: masterEmp?.jobPosition || 'Operator',
            joinDate: masterEmp?.joinDate ?? null,
            exitDate: tanggalEfektif,
            status: sumber || 'Koreksi Mutasi Excel',
          });
          exitsByPeriod.set(period.periodKey, bucket);
        } else if ((tipeRaw === 'MASUK' || tipeRaw === 'JOIN') && masterEmp && tanggalEfektif && !masterEmp.joinDate) {
          masterEmp.joinDate = tanggalEfektif;
        }
      }

      exitsByPeriod.forEach(({ period, records }, periodKey) => {
        const existing = reportsByPeriod.get(periodKey) ?? createEmptyMonthlyReport(period, fileName);
        reportsByPeriod.set(periodKey, {
          ...existing,
          resignRecords: records,
        });
      });
    }
  }

  const nextMonthlyReports = Array.from(reportsByPeriod.values()).sort((a, b) =>
    a.periodKey.localeCompare(b.periodKey)
  );

  const summaryParts: string[] = [];
  const totalMasterCount = masterActiveCount + masterResignedCount;
  if (totalMasterCount > 0) {
    summaryParts.push(`${totalMasterCount} data karyawan`);
  }
  if (payrollMonthsUpdated > 0) {
    summaryParts.push(`${payrollMonthsUpdated} bulan payroll & lembur (${payrollRowsUpdated} baris)`);
  }
  if (attendanceMonthsUpdated > 0) {
    summaryParts.push(`${attendanceMonthsUpdated} bulan absensi (${attendanceRowsUpdated} baris)`);
  }
  if (movementRowsUpdated > 0) {
    summaryParts.push(`${movementRowsUpdated} baris mutasi`);
  }

  const message =
    summaryParts.length > 0
      ? `Koreksi Master Excel berhasil dimuat: ${summaryParts.join(', ')} diperbarui.`
      : `File koreksi "${fileName}" terbaca (${sheetsDetected.join(', ')}), namun tidak ada baris data yang diubah.`;

  return {
    masterDb: nextMasterDb,
    monthlyReports: nextMonthlyReports,
    summary: {
      fileName,
      importedAt: new Date().toISOString(),
      sheetsDetected,
      masterEmployeeCount: totalMasterCount,
      masterActiveCount,
      masterResignedCount,
      payrollMonthsUpdated,
      payrollRowsUpdated,
      attendanceMonthsUpdated,
      attendanceRowsUpdated,
      movementRowsUpdated,
      message,
    },
  };
}

export async function parseMasterCorrectionFile(
  file: File,
  currentMasterDb: MasterDatabaseDataset | null,
  currentMonthlyReports: MonthlyReportDataset[]
): Promise<MasterCorrectionImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseMasterCorrectionWorkbook(workbook, file.name, currentMasterDb, currentMonthlyReports);
}
