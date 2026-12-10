import * as XLSX from 'xlsx';
import type {
  MasterDatabaseDataset,
  MasterEmployee,
  SheetParseLog,
  GenericExtraSheet,
} from '../types/hrga';
import {
  detectHeaderAnchor,
  extractDomicileCity,
  normalizeAccountNumber,
  normalizeCellString,
  normalizeClassification,
  normalizeEmploymentStatus,
  normalizeGender,
  normalizeHeaderKey,
  normalizeMasterDepartment,
  normalizeNik,
  parseDateToIso,
  parseGenericExtraSheet,
  parseNumeric,
  UNREGISTERED_DB_LABEL,
} from './schemaDetector';

const MASTER_FIELD_ALIASES: Record<string, string[]> = {
  employeeCode: ['employee code', 'employee id', 'nik', 'id karyawan', 'no karyawan'],
  name: ['name', 'nama', 'nama karyawan', 'employee name', 'full name'],
  birthplace: ['birthplace', 'birth place', 'tempat lahir'],
  birthDate: ['birth date', 'birthdate', 'date of birth', 'tanggal lahir', 'tgl lahir'],
  age: ['age', 'umur', 'usia'],
  gender: ['gender', 'sex', 'jenis kelamin', 'l/p'],
  religion: ['religion', 'agama'],
  idCardAddress: ['id card address', 'address', 'alamat ktp', 'alamat'],
  maritalStatus: ['marital status', 'status perkawinan', 'status nikah'],
  education: ['education', 'pendidikan', 'pendidikan terakhir'],
  statusPtkp: ['status ptkp', 'ptkp'],
  kategoriPph21: ['kategori pph21', 'kategori ter', 'ter', 'pph21 category'],
  npwp: ['npwp', 'no npwp'],
  bpjsKesehatan: ['bpjs kesehatan', 'no bpjs kesehatan', 'bpjs kes'],
  bpjsKetenagakerjaan: ['bpjs ketenagakerjaan', 'bpjs tk', 'jamsostek', 'kpj'],
  emergencyContact: ['emergency contact', 'kontak darurat', 'no darurat'],
  workArea: ['work area', 'area kerja', 'lokasi kerja', 'plant'],
  jobClassification: ['job classification', 'klasifikasi', 'kategori', 'labour category'],
  workSection: ['work section', 'section', 'bagian', 'seksi'],
  jobPosition: ['job position', 'position', 'jabatan'],
  department: ['department', 'departemen', 'dept'],
  costCenter: ['cost center', 'cost centre'],
  joinDate: ['join date', 'tanggal masuk', 'tgl masuk', 'hire date'],
  lengthOfService: ['length of service', 'masa kerja', 'los', 'tenure'],
  contractEffectiveDate: ['effective date', 'contract effective date', 'awal kontrak', 'tgl mulai kontrak'],
  contractDeadlineDate: ['deadline date', 'contract deadline date', 'akhir kontrak', 'end contract', 'tgl akhir kontrak'],
  deadlineDays: ['deadline days', 'sisa hari kontrak', 'sisa kontrak'],
  employmentStatus: ['employment status', 'status karyawan', 'status kerja', 'status'],
  salaryType: ['salary type', 'salary scheme', 'skema gaji', 'tipe gaji'],
  bank: ['bank', 'nama bank'],
  accountNumber: ['account number', 'no rekening', 'rekening', 'account no'],
  bankAccountHolder: ['bank account holder', 'account holder', 'nama rekening', 'atas nama'],
  lastDate: ['last date', 'tanggal keluar', 'tgl keluar', 'resign date', 'end date'],
  exitReason: ['reason', 'alasan keluar', 'keterangan keluar', 'exit reason', 'status resign'],
};

function computeAgeFromIso(birthDate: string | null, refDate: Date): number | null {
  if (!birthDate) return null;
  const parsed = new Date(birthDate);
  if (Number.isNaN(parsed.getTime())) return null;
  let age = refDate.getFullYear() - parsed.getFullYear();
  const mDiff = refDate.getMonth() - parsed.getMonth();
  if (mDiff < 0 || (mDiff === 0 && refDate.getDate() < parsed.getDate())) {
    age--;
  }
  return age >= 15 && age <= 85 ? age : null;
}

function computeTenureYears(joinDate: string | null, endDate: string | null, refDate: Date): number | null {
  if (!joinDate) return null;
  const start = new Date(joinDate);
  const end = endDate ? new Date(endDate) : refDate;
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 0;
  return Number((diffDays / 365.25).toFixed(2));
}

function computeDeadlineDays(deadlineDate: string | null, refDate: Date): number | null {
  if (!deadlineDate) return null;
  const end = new Date(deadlineDate);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24));
}

function computeCompleteness(emp: {
  npwp: string;
  bpjsKesehatan: string;
  bpjsKetenagakerjaan: string;
  education: string;
  maritalStatus: string;
  emergencyContact: string;
  joinDate: string | null;
}): { score: number; missingFields: string[] } {
  const checks: Array<{ label: string; ok: boolean }> = [
    { label: 'NPWP', ok: emp.npwp.length >= 5 && emp.npwp !== '-' },
    { label: 'BPJS Kesehatan', ok: emp.bpjsKesehatan.length >= 5 && emp.bpjsKesehatan !== '-' },
    { label: 'BPJS Ketenagakerjaan', ok: emp.bpjsKetenagakerjaan.length >= 5 && emp.bpjsKetenagakerjaan !== '-' },
    { label: 'Pendidikan', ok: emp.education.length > 0 && emp.education !== '-' },
    { label: 'Status Pernikahan', ok: emp.maritalStatus.length > 0 && emp.maritalStatus !== '-' },
    { label: 'Kontak Darurat', ok: emp.emergencyContact.length >= 4 && emp.emergencyContact !== '-' },
    { label: 'Tanggal Masuk', ok: Boolean(emp.joinDate) },
  ];

  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  const completed = checks.length - missingFields.length;
  const score = Math.round((completed / checks.length) * 100);
  return { score, missingFields };
}

function parseEmployeeSheet(
  rows: unknown[][],
  isActivePool: boolean,
  refDate = new Date()
): { employees: MasterEmployee[]; headerRowIndex: number; notes: string[] } {
  const notes: string[] = [];
  const anchor = detectHeaderAnchor(rows, MASTER_FIELD_ALIASES, ['employeeCode', 'name'], 20, 0);
  if (!anchor) {
    return {
      employees: [],
      headerRowIndex: -1,
      notes: ['Header kolom Employee code & Name tidak ditemukan pada 20 baris teratas.'],
    };
  }

  // Detect whether there is a sub-header row right beneath the main header row
  const nextRow = rows[anchor.headerRowIndex + 1] ?? [];
  const nextRowNorm = nextRow.map((c) => normalizeHeaderKey(c));
  const hasSubHeader = nextRowNorm.some(
    (c) =>
      c.includes('effective date') ||
      c.includes('deadline date') ||
      c.includes('account number') ||
      c.includes('bank account holder') ||
      c === 'bank'
  );

  // If sub-header exists, map sub-header columns explicitly so merged group headers don't shadow them
  const colMap = { ...anchor.columnMap };
  if (hasSubHeader) {
    notes.push(`Sub-header kontrak & bank terdeteksi pada baris ${anchor.headerRowIndex + 2}.`);
    nextRowNorm.forEach((cellKey, colIdx) => {
      if (!cellKey) return;
      if (cellKey.includes('effective')) colMap.contractEffectiveDate = colIdx;
      else if (cellKey.includes('deadline date') || cellKey.includes('end date')) colMap.contractDeadlineDate = colIdx;
      else if (cellKey.includes('deadline days')) colMap.deadlineDays = colIdx;
      else if (cellKey === 'bank' || cellKey === 'nama bank') colMap.bank = colIdx;
      else if (cellKey.includes('account number') || cellKey.includes('rekening')) colMap.accountNumber = colIdx;
      else if (cellKey.includes('holder') || cellKey.includes('atas nama')) colMap.bankAccountHolder = colIdx;
    });
  }

  const dataStartRow = anchor.headerRowIndex + (hasSubHeader ? 2 : 1);
  const employees: MasterEmployee[] = [];

  for (let r = dataStartRow; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length === 0) continue;

    const getCell = (key: string) => (colMap[key] !== undefined ? row[colMap[key]] : undefined);

    const rawCode = normalizeNik(getCell('employeeCode'));
    const rawName = normalizeCellString(getCell('name'));

    if (!rawCode && !rawName) continue;
    if (
      rawCode === 'TOTAL' ||
      rawName.toUpperCase() === 'TOTAL' ||
      rawName.toUpperCase().startsWith('TOTAL ')
    ) {
      break;
    }
    if (!rawName) continue;

    const birthDate = parseDateToIso(getCell('birthDate'));
    const rawAge = parseNumeric(getCell('age'));
    const age = rawAge > 14 && rawAge < 85 ? Math.round(rawAge) : computeAgeFromIso(birthDate, refDate);

    const joinDate = parseDateToIso(getCell('joinDate'));
    const lastDate = isActivePool ? null : parseDateToIso(getCell('lastDate'));
    const rawLos = parseNumeric(getCell('lengthOfService'));
    const lengthOfServiceYears =
      rawLos > 0 && rawLos < 60
        ? Number(rawLos.toFixed(2))
        : computeTenureYears(joinDate, lastDate, refDate);

    const contractEffectiveDate = parseDateToIso(getCell('contractEffectiveDate'));
    const contractDeadlineDate = parseDateToIso(getCell('contractDeadlineDate'));
    const rawDeadlineDays = getCell('deadlineDays');
    const parsedDeadlineDays =
      rawDeadlineDays !== undefined && normalizeCellString(rawDeadlineDays) !== ''
        ? Math.round(parseNumeric(rawDeadlineDays))
        : computeDeadlineDays(contractDeadlineDate, refDate);

    const idCardAddress = normalizeCellString(getCell('idCardAddress'));
    const npwp = normalizeCellString(getCell('npwp'));
    const bpjsKesehatan = normalizeCellString(getCell('bpjsKesehatan'));
    const bpjsKetenagakerjaan = normalizeCellString(getCell('bpjsKetenagakerjaan'));
    const education = normalizeCellString(getCell('education'));
    const maritalStatus = normalizeCellString(getCell('maritalStatus'));
    const emergencyContact = normalizeCellString(getCell('emergencyContact'));

    const completeness = computeCompleteness({
      npwp,
      bpjsKesehatan,
      bpjsKetenagakerjaan,
      education,
      maritalStatus,
      emergencyContact,
      joinDate,
    });

    const emp: MasterEmployee = {
      employeeCode: rawCode || `NONIK-${r}`,
      name: rawName,
      birthplace: normalizeCellString(getCell('birthplace')),
      birthDate,
      age,
      gender: normalizeGender(normalizeCellString(getCell('gender'))),
      religion: normalizeCellString(getCell('religion')) || 'Tidak Tercatat',
      idCardAddress,
      domicileCity: extractDomicileCity(idCardAddress),
      maritalStatus: maritalStatus || 'Tidak Tercatat',
      education: education || 'Tidak Tercatat',
      statusPtkp: normalizeCellString(getCell('statusPtkp')).toUpperCase() || 'TK/0',
      kategoriPph21: normalizeCellString(getCell('kategoriPph21')).toUpperCase() || 'TER A',
      npwp,
      bpjsKesehatan,
      bpjsKetenagakerjaan,
      emergencyContact,
      workArea: normalizeCellString(getCell('workArea')) || 'Kapuk Plant',
      jobClassification: normalizeClassification(normalizeCellString(getCell('jobClassification'))),
      workSection: normalizeCellString(getCell('workSection')),
      jobPosition: normalizeCellString(getCell('jobPosition')) || 'Operator',
      department: normalizeMasterDepartment(normalizeCellString(getCell('department'))) || UNREGISTERED_DB_LABEL,
      costCenter: normalizeCellString(getCell('costCenter')),
      joinDate,
      lengthOfServiceYears,
      contractEffectiveDate,
      contractDeadlineDate,
      deadlineDays: parsedDeadlineDays,
      employmentStatus: normalizeEmploymentStatus(normalizeCellString(getCell('employmentStatus'))),
      salaryType: normalizeCellString(getCell('salaryType')) || 'Bulanan',
      bank: normalizeCellString(getCell('bank')) || 'BCA',
      accountNumber: normalizeAccountNumber(getCell('accountNumber')),
      bankAccountHolder: normalizeCellString(getCell('bankAccountHolder')) || rawName,
      completenessScore: completeness.score,
      missingFields: completeness.missingFields,
      isActivePool,
      lastDate,
      exitReason: normalizeCellString(getCell('exitReason')),
    };

    employees.push(emp);
  }

  return {
    employees,
    headerRowIndex: anchor.headerRowIndex,
    notes,
  };
}

export function parseMasterDatabaseWorkbook(
  workbook: XLSX.WorkBook,
  fileName: string,
  refDate = new Date()
): MasterDatabaseDataset {
  let activeEmployees: MasterEmployee[] = [];
  let resignedEmployees: MasterEmployee[] = [];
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
    if (upper.includes('DATA KARYAWAN') || upper === 'KARYAWAN' || upper === 'MASTER' || upper === 'ACTIVE') {
      const parsed = parseEmployeeSheet(rows, true, refDate);
      activeEmployees = activeEmployees.concat(parsed.employees);
      parseLogs.push({
        sheetName,
        detectedType: 'DATA_KARYAWAN',
        status: parsed.employees.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.employees.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else if (upper.includes('RESIGN')) {
      const parsed = parseEmployeeSheet(rows, false, refDate);
      resignedEmployees = resignedEmployees.concat(parsed.employees);
      parseLogs.push({
        sheetName,
        detectedType: 'RESIGNED',
        status: parsed.employees.length > 0 ? 'OK' : 'WARNING',
        rowCount: parsed.employees.length,
        headerRowIndex: parsed.headerRowIndex,
        notes: parsed.notes,
      });
    } else {
      // Try smart-detecting if it is actually an active master sheet with custom name
      const maybeActive = activeEmployees.length === 0 ? parseEmployeeSheet(rows, true, refDate) : null;
      if (maybeActive && maybeActive.employees.length > 0) {
        activeEmployees = maybeActive.employees;
        parseLogs.push({
          sheetName,
          detectedType: 'DATA_KARYAWAN',
          status: 'OK',
          rowCount: maybeActive.employees.length,
          headerRowIndex: maybeActive.headerRowIndex,
          notes: [...maybeActive.notes, 'Terdeteksi otomatis sebagai Master Data Karyawan melalui signature kolom.'],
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
  }

  return {
    fileName,
    uploadedAt: new Date().toISOString(),
    activeEmployees,
    resignedEmployees,
    extraSheets,
    parseLogs,
  };
}

export async function parseMasterDatabaseFile(file: File): Promise<MasterDatabaseDataset> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseMasterDatabaseWorkbook(workbook, file.name);
}
