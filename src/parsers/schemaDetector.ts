import type {
  EmploymentStatus,
  JobClassification,
  GenericExtraSheet,
  MasterDatabaseDataset,
  MasterEmployee,
} from '../types/hrga';

export const UNREGISTERED_DB_LABEL = 'Belum Terdaftar di DB' as const;

export const CANONICAL_STATUS_ORDER: EmploymentStatus[] = [
  'PERMANENT',
  'PKWT',
  'PKHL',
  'MAGANG',
  'BORONGAN',
];

const DEPARTMENT_ALIAS_MAP: Record<string, string> = {
  PRD: 'PRODUKSI',
  PROD: 'PRODUKSI',
  PRODUCTION: 'PRODUKSI',
  PRODUKSI: 'PRODUKSI',
  QC: 'QSHE',
  QA: 'QSHE',
  'QC/QA': 'QSHE',
  'QC / QA': 'QSHE',
  QUALITY: 'QSHE',
  'QUALITY CONTROL': 'QSHE',
  QHSE: 'QSHE',
  QSHE: 'QSHE',
  HSE: 'QSHE',
  SALES: 'MARKETING',
  'SALES & MARKETING': 'MARKETING',
  'SALES AND MARKETING': 'MARKETING',
  'SALES/MARKETING': 'MARKETING',
  MKT: 'MARKETING',
  MARKETING: 'MARKETING',
  'R&D': 'RND',
  'R & D': 'RND',
  RND: 'RND',
  'RESEARCH & DEVELOPMENT': 'RND',
  GA: 'HRGA',
  HR: 'HRGA',
  HRD: 'HRGA',
  'HR & GA': 'HRGA',
  'HR/GA': 'HRGA',
  'HR GA': 'HRGA',
  HRGA: 'HRGA',
  'GENERAL AFFAIR': 'HRGA',
  ENG: 'ENGINEERING',
  ENGINEERING: 'ENGINEERING',
  MAINTENANCE: 'ENGINEERING',
  MTC: 'ENGINEERING',
  'MAINTENANCE & UTILITY': 'ENGINEERING',
  UTILITY: 'ENGINEERING',
  MPC: 'MPC',
  'MPC / GUDANG': 'MPC',
  GUDANG: 'MPC',
  WAREHOUSE: 'MPC',
  WH: 'MPC',
  PPIC: 'PPIC',
  PURC: 'PURCHASING',
  PURCHASING: 'PURCHASING',
  PROCUREMENT: 'PURCHASING',
  FAT: 'FAT',
  'FAT / OFFICE': 'FAT',
  FINANCE: 'FAT',
  ACCOUNTING: 'FAT',
  'FINANCE & ACCOUNTING': 'FAT',
  MGMT: 'MANAGEMENT',
  MGT: 'MANAGEMENT',
  MANAGEMENT: 'MANAGEMENT',
  MANAJEMEN: 'MANAGEMENT',
  DIREKSI: 'MANAGEMENT',
};

const INVALID_DEPT_PATTERNS = [
  /^\d+([.,/-]\d+)*$/, // pure numeric values like "1", "2"
  /^DEPT\.?$/i,
  /^DEPARTEMEN$/i,
  /^DEPARTMENT$/i,
  /^NO\.?$/i,
  /^NAMA$/i,
  /^TOTAL$/i,
  /^UMUM$/i,
  /^(JL\.?|JALAN|KP\.?|KAMPUNG|RT\.?\s*\d|RW\.?\s*\d|KEL\.?|KEC\.?|KAB\.?|KOTA\s)/i,
];

const WORK_SECTION_NOISE_PATTERNS = [
  /\bBUBUT\b/i,
  /\bGILING\b/i,
  /\bMIXING\b/i,
  /\bCRUSHER\b/i,
  /\bPACKING\b/i,
  /\bPRINTING\b/i,
  /\bWORKSHOP\b/i,
  /\bSORTIR\b/i,
  /\bOPERATOR\b/i,
  /\bFORKLIFT\b/i,
  /\bCHILLER\b/i,
  /\bSECURITY\b/i,
];

export function isInvalidDepartmentString(raw: string): boolean {
  const clean = normalizeCellString(raw);
  if (!clean || clean === '-' || clean.toLowerCase() === 'n/a') return true;
  if (clean.length > 36) return true;
  if (INVALID_DEPT_PATTERNS.some((rx) => rx.test(clean))) return true;
  if (clean.includes(',') && /\d/.test(clean)) return true; // address text
  return false;
}

export function normalizeMasterDepartment(raw: string): string {
  const clean = normalizeCellString(raw);
  if (isInvalidDepartmentString(clean)) return '';
  return clean.toUpperCase();
}

export function extractMasterCatalogs(masterDb: MasterDatabaseDataset | null): {
  departments: Set<string>;
  statuses: Set<EmploymentStatus>;
} {
  const departments = new Set<string>();
  const statuses = new Set<EmploymentStatus>();
  if (!masterDb) return { departments, statuses };

  const allMaster = [...masterDb.activeEmployees, ...masterDb.resignedEmployees];
  for (const emp of allMaster) {
    const dept = normalizeMasterDepartment(emp.department);
    if (dept && dept !== UNREGISTERED_DB_LABEL.toUpperCase()) {
      departments.add(dept);
    }
    const st = normalizeEmploymentStatus(emp.employmentStatus);
    if (st !== UNREGISTERED_DB_LABEL) {
      statuses.add(st);
    }
  }
  return { departments, statuses };
}

export function resolveDepartmentSSoT(
  rawDept: string,
  masterEmp: MasterEmployee | undefined,
  canonicalDepartments: Set<string>
): string {
  // 1. Exclusive Single Source of Truth: Matched employee in Master DB always overrides monthly reports
  if (masterEmp) {
    const masterDept = normalizeMasterDepartment(masterEmp.department);
    if (masterDept && masterDept !== UNREGISTERED_DB_LABEL.toUpperCase()) {
      return masterDept;
    }
  }

  // 2. Unmatched worker: validate, apply known alias map, and enforce Master DB canonical catalog
  const clean = normalizeCellString(rawDept);
  if (isInvalidDepartmentString(clean)) {
    return UNREGISTERED_DB_LABEL;
  }

  const upper = clean.toUpperCase();

  // Direct match against canonical Master DB departments
  if (canonicalDepartments.has(upper)) {
    return upper;
  }

  // Discard work sections (e.g. BUBUT, GILING & MIXING B) unless explicitly present in Master DB above
  if (WORK_SECTION_NOISE_PATTERNS.some((rx) => rx.test(upper))) {
    return UNREGISTERED_DB_LABEL;
  }

  // Normalize known department aliases (PRD -> PRODUKSI, QC/QA -> QSHE, SALES -> MARKETING, R&D -> RND, GA -> HRGA)
  const compactKey = upper.replace(/\s+/g, ' ').trim();
  const aliased = DEPARTMENT_ALIAS_MAP[compactKey] || DEPARTMENT_ALIAS_MAP[compactKey.replace(/\s*\/\s*/g, '/')];
  if (aliased) {
    if (canonicalDepartments.size === 0 || canonicalDepartments.has(aliased)) {
      return aliased;
    }
  }

  // If Master DB is loaded, strictly reject anything outside Master DB canonical departments
  if (canonicalDepartments.size > 0) {
    return UNREGISTERED_DB_LABEL;
  }

  return upper;
}

export function resolveEmploymentStatusSSoT(
  rawStatus: string,
  masterEmp: MasterEmployee | undefined,
  canonicalStatuses: Set<EmploymentStatus>
): EmploymentStatus {
  // 1. Exclusive Single Source of Truth: Matched employee in Master DB always wins
  if (masterEmp) {
    const masterSt = normalizeEmploymentStatus(masterEmp.employmentStatus);
    if (masterSt !== UNREGISTERED_DB_LABEL) {
      return masterSt;
    }
  }

  // 2. If Master DB is loaded, unmatched workers without Master DB record are grouped under Belum Terdaftar di DB
  // unless their normalized status exists in Master DB? Wait: Master DB is exclusive SSoT; unmatched workers are Belum Terdaftar di DB
  if (canonicalStatuses.size > 0) {
    return UNREGISTERED_DB_LABEL;
  }

  // Fallback when only monthly reports are loaded without Master DB yet
  return normalizeEmploymentStatus(rawStatus);
}

export const SHIFT_GROUP_REGEX = /^[ABC](\b|\s|\()/i;

const SHIFT_SUBGROUP_CANONICAL: Record<string, string> = {
  operator: 'Operator',
  mpc: 'MPC',
  leadershift: 'Leadershift',
  'leader shift': 'Leadershift',
  leader: 'Leadershift',
};

export interface ParsedShiftGroup {
  isShiftGroup: boolean;
  baseGroup: 'A' | 'B' | 'C' | null;
  subGroup: string;
  normalizedLabel: string;
}

export function parseShiftGroup(rawGrup: string): ParsedShiftGroup {
  const clean = normalizeCellString(rawGrup);
  if (!clean || !SHIFT_GROUP_REGEX.test(clean)) {
    return { isShiftGroup: false, baseGroup: null, subGroup: '', normalizedLabel: '' };
  }

  const baseGroup = clean[0].toUpperCase() as 'A' | 'B' | 'C';
  const restRaw = clean.slice(1).trim();
  const restClean = restRaw.replace(/^[\s\-–:()]+|[\s\-–:()]+$/g, '').trim();

  if (!restClean) {
    return {
      isShiftGroup: true,
      baseGroup,
      subGroup: '',
      normalizedLabel: baseGroup,
    };
  }

  const subCanonical =
    SHIFT_SUBGROUP_CANONICAL[restClean.toLowerCase()] ||
    restClean.replace(/\b\w/g, (ch) => ch.toUpperCase());

  return {
    isShiftGroup: true,
    baseGroup,
    subGroup: subCanonical,
    normalizedLabel: `${baseGroup} (${subCanonical})`,
  };
}

export const INDONESIAN_MONTHS: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  feb: 2,
  february: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agu: 8,
  agt: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  nop: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

export const MONTH_LABELS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function normalizeCellString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

export function normalizeHeaderKey(value: unknown): string {
  return normalizeCellString(value)
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9%½/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeNik(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value).trim();
  if (!str) return '';
  if (/^\d+\.0+$/.test(str)) {
    str = str.replace(/\.0+$/, '');
  }
  str = str.replace(/\s+/g, '');
  return str.toUpperCase();
}

export function normalizeAccountNumber(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value).trim();
  if (/^\d+\.0+$/.test(str)) {
    str = str.replace(/\.0+$/, '');
  }
  return str.replace(/[^0-9]/g, '');
}

export function parseNumeric(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined) return 0;
  let str = String(value).trim();
  if (!str || str === '-' || str.toLowerCase() === 'n/a' || str === '#n/a' || str === '#ref!') {
    return 0;
  }

  let isNegative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    isNegative = true;
    str = str.slice(1, -1).trim();
  }
  if (str.startsWith('-')) {
    isNegative = true;
    str = str.slice(1).trim();
  }

  str = str.replace(/rp\.?/gi, '').replace(/idr/gi, '').replace(/%/g, '').replace(/\s+/g, '');

  const hasDot = str.includes('.');
  const hasComma = str.includes(',');
  if (hasDot && hasComma) {
    // Determine which is decimal separator by last occurrence
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // Indonesian style 1.250.000,50
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US style 1,250,000.50
      str = str.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      str = `${parts[0]}.${parts[1]}`;
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot && !hasComma) {
    const parts = str.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1)) {
      // Thousand separator like 5.400.000 or 250.000
      str = str.replace(/\./g, '');
    }
  }

  const parsed = Number(str);
  if (!Number.isFinite(parsed)) return 0;
  return isNegative ? -parsed : parsed;
}

export function parsePercentage(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel percentages are often stored as 0..1 (e.g. 0.965 -> 96.5)
    return value > 0 && value <= 1.0001 ? Number((value * 100).toFixed(2)) : Number(value.toFixed(2));
  }
  const str = normalizeCellString(value);
  if (!str) return 0;
  const num = parseNumeric(str);
  if (!str.includes('%') && num > 0 && num <= 1) {
    return Number((num * 100).toFixed(2));
  }
  return Number(num.toFixed(2));
}

export function excelSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 15000 || serial > 80000) return null;
  const utcDays = Math.floor(serial - 25569);
  const utcValue = utcDays * 86400 * 1000;
  const date = new Date(utcValue);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateToIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'number') {
    return excelSerialToIsoDate(value);
  }
  const str = normalizeCellString(value);
  if (!str || str === '-') return null;

  // ISO YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    let [, d, m, y] = dmyMatch;
    if (y.length === 2) {
      y = Number(y) > 40 ? `19${y}` : `20${y}`;
    }
    const dayNum = Number(d);
    const monNum = Number(m);
    if (monNum >= 1 && monNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${String(monNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  // DD Month YYYY (Indonesian or English)
  const textMatch = str.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (textMatch) {
    const [, d, monText, y] = textMatch;
    const monNum = INDONESIAN_MONTHS[monText.toLowerCase()];
    if (monNum) {
      return `${y}-${String(monNum).padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1950 && parsed.getFullYear() <= 2060) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

export function normalizeClassification(raw: string): JobClassification {
  const upper = raw.toUpperCase().trim();
  if (!upper) return 'LAINNYA';
  if (upper.includes('OPEX') || upper.includes('OFFICE') || upper.includes('ADMIN') || upper.includes('GA')) {
    if (upper.includes('INDIRECT')) return 'INDIRECT';
    if (upper.includes('OPEX')) return 'OPEX';
  }
  if (upper.includes('INDIRECT') || upper.includes('IDL')) return 'INDIRECT';
  if (upper.includes('DIRECT') || upper.includes('DL')) return 'DIRECT LABOUR';
  if (upper.includes('OPEX')) return 'OPEX';
  return 'LAINNYA';
}

export function normalizeEmploymentStatus(raw: string): EmploymentStatus {
  const upper = raw.toUpperCase().trim();
  if (!upper) return UNREGISTERED_DB_LABEL;
  if (
    upper.includes('PERMANENT') ||
    upper.includes('PKWTT') ||
    upper.includes('TETAP') ||
    upper.includes('KARTAP')
  ) {
    return 'PERMANENT';
  }
  if (upper.includes('PKWT') || upper.includes('KONTRAK')) return 'PKWT';
  if (upper.includes('PKHL') || upper.includes('HARIAN')) return 'PKHL';
  if (upper.includes('MAGANG') || upper.includes('INTERN') || upper.includes('PKL')) return 'MAGANG';
  if (upper.includes('BORONGAN') || upper.includes('PIECE')) return 'BORONGAN';
  return UNREGISTERED_DB_LABEL;
}

export function normalizeGender(raw: string): 'L' | 'P' | 'TIDAK DIKETAHUI' {
  const upper = raw.toUpperCase().trim();
  if (!upper) return 'TIDAK DIKETAHUI';
  if (upper === 'L' || upper.startsWith('LAKI') || upper.startsWith('MALE') || upper === 'M' || upper.startsWith('PRIA')) {
    return 'L';
  }
  if (upper === 'P' || upper.startsWith('PEREMPUAN') || upper.startsWith('FEMALE') || upper === 'F' || upper.startsWith('WANITA')) {
    return 'P';
  }
  return 'TIDAK DIKETAHUI';
}

export function extractDomicileCity(address: string): string {
  const clean = address.toUpperCase();
  if (!clean) return 'Tidak Tercatat';
  const knownCities = [
    'JAKARTA BARAT',
    'JAKARTA UTARA',
    'JAKARTA SELATAN',
    'JAKARTA TIMUR',
    'JAKARTA PUSAT',
    'TANGERANG SELATAN',
    'KAB. TANGERANG',
    'KOTA TANGERANG',
    'TANGERANG',
    'BEKASI',
    'DEPOK',
    'BOGOR',
    'KARAWANG',
    'SERANG',
    'CILEGON',
    'BANDUNG',
    'CIREBON',
    'SEMARANG',
    'SURABAYA',
    'LAMPUNG',
    'PALEMBANG',
    'MEDAN',
    'KAPUK',
    'CENGKARENG',
    'PENJARINGAN',
    'KALIDERES',
    'DADAP',
    'KOSAMBI',
  ];

  for (const city of knownCities) {
    if (clean.includes(city)) {
      if (['KAPUK', 'CENGKARENG', 'KALIDERES'].includes(city)) return 'Jakarta Barat';
      if (city === 'PENJARINGAN') return 'Jakarta Utara';
      if (['DADAP', 'KOSAMBI'].includes(city)) return 'Kab. Tangerang';
      return city
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }
  if (clean.includes('JAKARTA') || clean.includes('DKI')) return 'DKI Jakarta';
  if (clean.includes('BANTEN')) return 'Banten';
  if (clean.includes('JAWA BARAT') || clean.includes('JABAR')) return 'Jawa Barat';
  if (clean.includes('JAWA TENGAH') || clean.includes('JATENG')) return 'Jawa Tengah';
  if (clean.includes('JAWA TIMUR') || clean.includes('JATIM')) return 'Jawa Timur';
  return 'Lainnya';
}

export interface HeaderAnchorResult {
  headerRowIndex: number;
  columnMap: Record<string, number>;
  matchedCount: number;
}

/**
 * Dynamic Header-Anchor Detection Engine:
 * Scans top 20 rows (configurable) for required column signatures so minor title shifts never break parsing.
 */
export function detectHeaderAnchor(
  rows: unknown[][],
  fieldAliases: Record<string, string[]>,
  requiredFields: string[],
  maxScanRows = 20,
  startRow = 0
): HeaderAnchorResult | null {
  const limit = Math.min(rows.length, startRow + maxScanRows);
  let bestResult: HeaderAnchorResult | null = null;

  for (let r = startRow; r < limit; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length === 0) continue;

    const normalizedCells = row.map((cell) => normalizeHeaderKey(cell));
    const nextRow = r + 1 < rows.length && Array.isArray(rows[r + 1]) ? rows[r + 1].map((c) => normalizeHeaderKey(c)) : [];

    const columnMap: Record<string, number> = {};
    let matchedCount = 0;

    for (const [fieldName, aliases] of Object.entries(fieldAliases)) {
      let foundCol = -1;
      for (const alias of aliases) {
        const normAlias = normalizeHeaderKey(alias);
        // Exact match on primary header row first
        foundCol = normalizedCells.findIndex((c) => c === normAlias);
        if (foundCol !== -1) break;
        // Exact match on sub-header row
        foundCol = nextRow.findIndex((c) => c === normAlias);
        if (foundCol !== -1) break;
      }

      if (foundCol === -1) {
        for (const alias of aliases) {
          const normAlias = normalizeHeaderKey(alias);
          if (normAlias.length < 3) continue;
          foundCol = normalizedCells.findIndex((c) => c.includes(normAlias));
          if (foundCol !== -1) break;
          foundCol = nextRow.findIndex((c) => c.includes(normAlias));
          if (foundCol !== -1) break;
        }
      }

      if (foundCol !== -1) {
        columnMap[fieldName] = foundCol;
        matchedCount++;
      }
    }

    const hasAllRequired = requiredFields.every((req) => columnMap[req] !== undefined);
    if (hasAllRequired) {
      if (!bestResult || matchedCount > bestResult.matchedCount) {
        bestResult = {
          headerRowIndex: r,
          columnMap,
          matchedCount,
        };
      }
    }
  }

  return bestResult;
}

export interface ExtractedPeriodInfo {
  periodKey: string; // YYYY-MM
  periodLabel: string; // e.g., "November 2026"
  year: number;
  month: number;
  cutoffRange: string;
}

export function extractPeriodFromRowsAndFilename(
  topRows: unknown[][],
  fileName: string
): ExtractedPeriodInfo {
  let detectedMonth: number | null = null;
  let detectedYear: number | null = null;
  let cutoffRange = '';

  const textLines: string[] = [];
  for (let r = 0; r < Math.min(topRows.length, 12); r++) {
    const row = topRows[r];
    if (!Array.isArray(row)) continue;
    const joined = row
      .map((cell) => normalizeCellString(cell))
      .filter(Boolean)
      .join(' ');
    if (joined) textLines.push(joined);
  }

  const combinedTopText = textLines.join(' | ');

  // Detect Cut-off range e.g. "Period : 21 Oktober 2026 - 20 November 2026"
  const periodRangeMatch = combinedTopText.match(
    /(?:period[e]?\s*[:\-]?\s*)(\d{1,2}\s+[A-Za-z]+\s+\d{4}\s*[-–]\s*\d{1,2}\s+[A-Za-z]+\s+\d{4})/i
  );
  if (periodRangeMatch) {
    cutoffRange = periodRangeMatch[1].trim();
    // End date of cutoff defines reporting month
    const endMatch = cutoffRange.match(/[-–]\s*\d{1,2}\s+([A-Za-z]+)\s+(\d{4})/);
    if (endMatch) {
      const m = INDONESIAN_MONTHS[endMatch[1].toLowerCase()];
      const y = Number(endMatch[2]);
      if (m && y >= 2000 && y <= 2099) {
        detectedMonth = m;
        detectedYear = y;
      }
    }
  }

  // Fallback: Look for standalone "Month YYYY" in top rows
  if (!detectedMonth || !detectedYear) {
    const monthNamesRegex = new RegExp(
      `\\b(${Object.keys(INDONESIAN_MONTHS).join('|')})\\s+(20\\d{2})\\b`,
      'i'
    );
    const mMatch = combinedTopText.match(monthNamesRegex);
    if (mMatch) {
      detectedMonth = INDONESIAN_MONTHS[mMatch[1].toLowerCase()];
      detectedYear = Number(mMatch[2]);
    }
  }

  // Fallback: filename month name + year (e.g. SALARY REPORT_11. NOVEMBER 2026.xlsx)
  if (!detectedMonth || !detectedYear) {
    const monthNamesRegex = new RegExp(
      `(${Object.keys(INDONESIAN_MONTHS).join('|')})[^0-9]{0,6}(20\\d{2})`,
      'i'
    );
    const fnMatch = fileName.match(monthNamesRegex);
    if (fnMatch) {
      detectedMonth = INDONESIAN_MONTHS[fnMatch[1].toLowerCase()];
      detectedYear = Number(fnMatch[2]);
    }
  }

  // Fallback: numeric prefix 01. - 12. in filename
  if (!detectedMonth) {
    const numPrefix = fileName.match(/(?:^|[_\s-])(0?[1-9]|1[0-2])[.\s_-]/);
    if (numPrefix) {
      detectedMonth = Number(numPrefix[1]);
    }
  }
  if (!detectedYear) {
    const yearMatch = fileName.match(/(20\d{2})/);
    detectedYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
  }
  if (!detectedMonth) {
    detectedMonth = new Date().getMonth() + 1;
  }

  const periodKey = `${detectedYear}-${String(detectedMonth).padStart(2, '0')}`;
  const periodLabel = `${MONTH_LABELS_ID[detectedMonth - 1]} ${detectedYear}`;
  if (!cutoffRange) {
    const prevMonthIdx = detectedMonth === 1 ? 11 : detectedMonth - 2;
    const prevYear = detectedMonth === 1 ? detectedYear - 1 : detectedYear;
    cutoffRange = `21 ${MONTH_LABELS_ID[prevMonthIdx]} ${prevYear} - 20 ${MONTH_LABELS_ID[detectedMonth - 1]} ${detectedYear}`;
  }

  return {
    periodKey,
    periodLabel,
    year: detectedYear,
    month: detectedMonth,
    cutoffRange,
  };
}

export function parseGenericExtraSheet(sheetName: string, rows: unknown[][]): GenericExtraSheet {
  let headerRowIdx = 0;
  let maxNonEmpty = 0;
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const count = (rows[r] ?? []).filter((c) => normalizeCellString(c) !== '').length;
    if (count > maxNonEmpty) {
      maxNonEmpty = count;
      headerRowIdx = r;
    }
  }

  const rawHeaders = (rows[headerRowIdx] ?? []).map((c, idx) => normalizeCellString(c) || `Kolom_${idx + 1}`);
  const sampleRows: Array<Record<string, string | number>> = [];
  let rowCount = 0;

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const hasData = row.some((c) => normalizeCellString(c) !== '');
    if (!hasData) continue;
    rowCount++;
    if (sampleRows.length < 15) {
      const obj: Record<string, string | number> = {};
      rawHeaders.forEach((h, i) => {
        const val = row[i];
        obj[h] = typeof val === 'number' ? val : normalizeCellString(val);
      });
      sampleRows.push(obj);
    }
  }

  return {
    sheetName,
    headers: rawHeaders,
    rowCount,
    sampleRows,
  };
}
