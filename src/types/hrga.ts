export type JobClassification = 'DIRECT LABOUR' | 'INDIRECT' | 'OPEX' | 'LAINNYA';

export type EmploymentStatus =
  | 'PERMANENT'
  | 'PKWT'
  | 'PKHL'
  | 'MAGANG'
  | 'BORONGAN'
  | 'Belum Terdaftar di DB';

export type PayrollSourceType = 'HR_CALCULATED' | 'FAT_CALCULATED';

export type SheetParseStatus = 'OK' | 'WARNING' | 'SKIPPED' | 'FALLBACK';

export interface SheetParseLog {
  sheetName: string;
  detectedType:
    | 'DATA_KARYAWAN'
    | 'RESIGNED'
    | 'PAYROLL'
    | 'ABSENSI'
    | 'LEMBUR'
    | 'REVISI'
    | 'BORONGAN_PRODUKSI'
    | 'BORONGAN_MPC'
    | 'RESIGN'
    | 'GENERIC_EXTRA';
  status: SheetParseStatus;
  rowCount: number;
  headerRowIndex: number;
  notes: string[];
}

export interface MasterEmployee {
  employeeCode: string;
  name: string;
  birthplace: string;
  birthDate: string | null;
  age: number | null;
  gender: 'L' | 'P' | 'TIDAK DIKETAHUI';
  religion: string;
  idCardAddress: string;
  domicileCity: string;
  maritalStatus: string;
  education: string;
  statusPtkp: string;
  kategoriPph21: string;
  npwp: string;
  bpjsKesehatan: string;
  bpjsKetenagakerjaan: string;
  emergencyContact: string;
  workArea: string;
  jobClassification: JobClassification;
  workSection: string;
  jobPosition: string;
  department: string;
  costCenter: string;
  joinDate: string | null;
  lengthOfServiceYears: number | null;
  contractEffectiveDate: string | null;
  contractDeadlineDate: string | null;
  deadlineDays: number | null;
  employmentStatus: EmploymentStatus;
  salaryType: string;
  bank: string;
  accountNumber: string;
  bankAccountHolder: string;
  completenessScore: number;
  missingFields: string[];
  isActivePool: boolean;
  lastDate: string | null;
  exitReason: string;
}

export interface PayrollRecord {
  periodKey: string;
  periodLabel: string;
  employeeId: string;
  name: string;
  department: string;
  jobPosition: string;
  jobClassification: JobClassification;
  employmentStatus: EmploymentStatus;
  salaryScheme: string;
  sourceType: PayrollSourceType;
  basicSalary: number;
  insentif: number;
  overtimePay: number;
  revisiPay: number;
  bpjsKesPerusahaan: number;
  jhtPerusahaan: number;
  jkkPerusahaan: number;
  jkmPerusahaan: number;
  grossSalary: number;
  potonganKehadiran: number;
  potonganBarangHilang: number;
  bpjsKesKaryawan: number;
  jhtPekerja: number;
  pph21: number;
  totalDeduction: number;
  takeHomePay: number;
  grossForTax: number;
  roundedThp: number;
  inDays: number;
  shift3Days: number;
  sdDays: number;
  sDays: number;
  iDays: number;
  aDays: number;
  hdDays: number;
  ctDays: number;
  overtimeRate: number;
  overtimeDuration: number;
  bank: string;
  accountNumber: string;
}

export interface OverallCostBlock {
  reportedDirectLabour: number | null;
  reportedIndirectLabour: number | null;
  reportedTotal: number | null;
  calculatedDirectLabour: number;
  calculatedIndirectLabour: number;
  calculatedTotal: number;
  varianceDirect: number;
  varianceIndirect: number;
  varianceTotal: number;
  hasSummaryBlock: boolean;
}

export interface AttendanceRecord {
  periodKey: string;
  periodLabel: string;
  nik: string;
  name: string;
  kategori: JobClassification;
  grup: string;
  department: string;
  status: EmploymentStatus;
  shift1: number;
  shift2: number;
  shift3: number;
  halfDay: number;
  actualWorkDays: number;
  offDays: number;
  lhbDays: number;
  ctDays: number;
  sdDays: number;
  kkDays: number;
  sDays: number;
  iDays: number;
  aDays: number;
  targetWorkDays: number;
  attendancePct: number;
  totalPotonganDays: number;
  dailyGrid: Record<string, string>;
}

export interface OvertimeRecord {
  id: string;
  periodKey: string;
  periodLabel: string;
  nik: string;
  name: string;
  status: EmploymentStatus;
  gajiPokok: number;
  department: string;
  jobPosition: string;
  description: string;
  tanggalIn: string;
  jamIn: string;
  tanggalOut: string;
  jamOut: string;
  hoursWithBreak: number;
  hoursWithoutBreak: number;
  jenisLembur: 'Hari Kerja' | 'Hari Libur Nasional' | 'Lainnya';
  paidHours: number;
  upahLembur: number;
  paidMultiplier: number;
  isFatZeroWage: boolean;
  isMultiplierCompliant: boolean;
}

export interface RevisionRecord {
  periodKey: string;
  periodLabel: string;
  employeeId: string;
  name: string;
  amount: number;
  keterangan: string;
}

export interface BoronganRecord {
  periodKey: string;
  periodLabel: string;
  unit: 'PRODUKSI' | 'MPC';
  workerName: string;
  matchedNik: string | null;
  totalAmount: number;
  activeDays: number;
  dailyBreakdown: Array<{ date: string; amount: number }>;
}

export interface MonthlyResignRecord {
  periodKey: string;
  periodLabel: string;
  nik: string;
  name: string;
  department: string;
  jobPosition: string;
  joinDate: string | null;
  exitDate: string | null;
  status: string;
}

export interface GenericExtraSheet {
  sheetName: string;
  headers: string[];
  rowCount: number;
  sampleRows: Array<Record<string, string | number>>;
}

export interface MonthlyReportDataset {
  id: string;
  fileName: string;
  uploadedAt: string;
  periodKey: string; // YYYY-MM
  periodLabel: string; // e.g. "November 2026"
  year: number;
  month: number; // 1..12
  cutoffRange: string;
  payrollRecords: PayrollRecord[];
  overallCost: OverallCostBlock;
  attendanceRecords: AttendanceRecord[];
  overtimeRecords: OvertimeRecord[];
  revisionRecords: RevisionRecord[];
  boronganProduksi: BoronganRecord[];
  boronganMpc: BoronganRecord[];
  resignRecords: MonthlyResignRecord[];
  extraSheets: GenericExtraSheet[];
  parseLogs: SheetParseLog[];
  isCorrectionImport?: boolean;
}

export interface MasterDatabaseDataset {
  fileName: string;
  uploadedAt: string;
  activeEmployees: MasterEmployee[];
  resignedEmployees: MasterEmployee[];
  extraSheets: GenericExtraSheet[];
  parseLogs: SheetParseLog[];
}

export interface NikAliasMap {
  [aliasNik: string]: string; // maps secondary/conflicting NIK -> canonical NIK
}

export interface IdentityConflict {
  id: string;
  conflictType: 'NIK_CONFLICT_SAME_ACCOUNT' | 'FUZZY_NAME_MATCH' | 'UNREGISTERED_WORKER' | 'STALE_RESIGNED';
  severity: 'KRITIS' | 'PERINGATAN' | 'INFO';
  canonicalNik: string;
  secondaryNik: string;
  canonicalName: string;
  secondaryName: string;
  department: string;
  accountNumberMasked: string;
  similarityScore: number;
  explanation: string;
  resolved: boolean;
}

export interface MovementEvent {
  periodKey: string;
  periodLabel: string;
  nik: string;
  name: string;
  department: string;
  jobPosition: string;
  type: 'JOIN' | 'EXIT';
  signalSource: 'MASTER_DB' | 'RESIGN_SHEET' | 'COHORT_DIFF';
  exitCategory?: 'VOLUNTARY' | 'INVOLUNTARY_CONTRACT' | 'DETECTED_EXIT';
  tenureMonths: number | null;
  eventDate: string | null;
  reason: string;
}

export interface GlobalFilterState {
  periodKey: string; // 'ALL' or 'YYYY-MM'
  department: string; // 'ALL' or dept name
  classification: string; // 'ALL' | JobClassification
  employmentStatus: string; // 'ALL' | EmploymentStatus
  searchQuery: string;
}

export interface MonthlyAggregatePoint {
  periodKey: string;
  periodLabel: string;
  shortLabel: string;
  activeHeadcount: number;
  hrPayrollCount: number;
  fatPayrollCount: number;
  officeNonPlantCount: number;
  joins: number;
  exits: number;
  turnoverRatePct: number;
  attendancePct: number;
  alpaDays: number;
  kkIncidents: number;
  basicSalary: number;
  insentif: number;
  overtimePay: number;
  revisiPay: number;
  companyBpjsTotal: number;
  grossPayroll: number;
  takeHomePay: number;
  potonganBarangHilang: number;
  potonganKehadiran: number;
  overtimeHoursPaid: number;
  overtimeHoursActual: number;
  boronganTotal: number;
  overallCostVariance: number;
}

export interface BradfordWatchItem {
  nik: string;
  name: string;
  department: string;
  employmentStatus: EmploymentStatus;
  alpaDays: number;
  sakitNoNoteDays: number;
  izinDays: number;
  sakitDokterDays: number;
  spellsEstimate: number;
  bradfordScore: number;
  potonganKehadiranIdr: number;
  attendancePct: number;
  riskLevel: 'KRITIS' | 'TINGGI' | 'SEDANG' | 'NORMAL';
}

export interface HeadcountBridgeData {
  masterDbActive: number;
  hrPayrollActive: number;
  fatPayrollActive: number;
  unregisteredInPayroll: number;
  officeNonPlantRoster: number;
  resignedStillInMaster: number;
}

export interface AnalyticsSnapshot {
  kpis: {
    activeHeadcountEnd: number;
    hrPayrollHeadcount: number;
    fatPayrollHeadcount: number;
    officeNonPlantHeadcount: number;
    headcountDeltaMoM: number | null;
    totalJoins: number;
    totalExits: number;
    annualizedTurnoverRate: number;
    earlyAttritionRate: number;
    retentionRate: number;
    voluntaryExits: number;
    involuntaryExits: number;
    avgAttendancePct: number;
    attendanceDeltaMoM: number | null;
    totalAlpaDays: number;
    totalKkIncidents: number;
    totalOvertimeHoursPaid: number;
    totalOvertimeHoursActual: number;
    totalOvertimeCost: number;
    overtimeCostDeltaMoM: number | null;
    totalGrossPayroll: number;
    totalTakeHomePay: number;
    payrollDeltaMoM: number | null;
    totalStatutoryCompany: number;
    bpjsKesCompany: number;
    jhtCompany: number;
    jkkCompany: number;
    jkmCompany: number;
    totalPotonganBarangHilang: number;
    avgHrBasicSalary: number;
    avgHrTakeHomePay: number;
    totalBoronganPayout: number;
    totalRevisionAmount: number;
    totalRevisionCount: number;
    overtimeReconciledCount: number;
  };
  monthlySeries: MonthlyAggregatePoint[];
  departmentBreakdown: Array<{
    department: string;
    direct: number;
    indirect: number;
    opex: number;
    lainnya: number;
    total: number;
    completenessAvg: number;
    overtimeHoursPaid: number;
    overtimeCost: number;
    grossPayroll: number;
    attendancePct: number;
  }>;
  statusDistribution: Array<{ status: string; count: number; pct: number }>;
  ptkpDistribution: Array<{ ptkp: string; kategori: string; count: number }>;
  ageDistribution: Array<{ bucket: string; male: number; female: number; total: number }>;
  genderDistribution: Array<{ label: string; count: number }>;
  religionDistribution: Array<{ label: string; count: number }>;
  domicileDistribution: Array<{ city: string; count: number }>;
  tenureDistribution: Array<{ cohort: string; count: number }>;
  pkwtRadar: Array<{
    employee: MasterEmployee;
    urgency: 'LEWAT JATUH TEMPO' | 'KRITIS <= 30 HARI' | 'WARNING 31-60 HARI' | 'AMAN > 60 HARI' | 'TANPA TANGGAL';
    daysRemaining: number | null;
  }>;
  shiftDistribution: {
    shift1: number;
    shift2: number;
    shift3: number;
    halfDay: number;
  };
  groupAttendance: Array<{
    grup: string;
    baseGroup: 'A' | 'B' | 'C';
    headcount: number;
    avgAttendancePct: number;
    alpa: number;
    sakit: number;
    izin: number;
    kk: number;
  }>;
  groupAttendanceSubgroups: Array<{
    grup: string;
    baseGroup: 'A' | 'B' | 'C';
    subGroup: string;
    headcount: number;
    avgAttendancePct: number;
    alpa: number;
    sakit: number;
    izin: number;
    kk: number;
  }>;
  departmentAttendance: Array<{
    department: string;
    employeeCount: number;
    targetWorkDays: number;
    actualWorkDays: number;
    attendancePct: number;
    shift1: number;
    shift2: number;
    shift3: number;
    ct: number;
    sd: number;
    s: number;
    i: number;
    a: number;
    kk: number;
    totalPotonganDays: number;
    totalAbsenceDays: number;
  }>;
  departmentAbsenteeism: Array<{
    department: string;
    sd: number;
    s: number;
    i: number;
    a: number;
    ct: number;
    d: number;
    kk: number;
    attendancePct: number;
  }>;
  safetyLogs: Array<{
    periodLabel: string;
    nik: string;
    name: string;
    department: string;
    grup: string;
    kkDays: number;
  }>;
  bradfordWatchlist: BradfordWatchItem[];
  overtimeByDept: Array<{
    department: string;
    hoursWithBreak: number;
    hoursWithoutBreak: number;
    paidHours: number;
    upahLembur: number;
    hariKerjaHours: number;
    liburNasionalHours: number;
    avgMultiplier: number;
    fatZeroCount: number;
    nonCompliantCount: number;
  }>;
  overtimeByPosition: Array<{
    jobPosition: string;
    department: string;
    paidHours: number;
    upahLembur: number;
    transactions: number;
  }>;
  overtimeByType: Array<{
    jenis: string;
    paidHours: number;
    actualHours: number;
    upahLembur: number;
    transactions: number;
  }>;
  topOvertimeEarners: Array<{
    nik: string;
    name: string;
    department: string;
    jobPosition: string;
    paidHours: number;
    actualHours: number;
    upahLembur: number;
    avgMultiplier: number;
    transactions: number;
  }>;
  overtimeComplianceAudit: {
    totalTransactions: number;
    compliantCount: number;
    nonCompliantCount: number;
    fatZeroWageCount: number;
    avgMultiplier: number;
    flaggedRows: OvertimeRecord[];
  };
  boronganSummary: {
    produksiTotal: number;
    mpcTotal: number;
    produksiWorkers: number;
    mpcWorkers: number;
    monthlyTrend: Array<{ periodLabel: string; produksi: number; mpc: number }>;
    topWorkers: Array<{
      workerName: string;
      matchedNik: string | null;
      unit: 'PRODUKSI' | 'MPC';
      totalAmount: number;
      activeDays: number;
      avgPerDay: number;
    }>;
  };
  revisionSummary: {
    totalAmount: number;
    totalRecords: number;
    byMonth: Array<{ periodLabel: string; count: number; amount: number }>;
    records: RevisionRecord[];
  };
  movements: MovementEvent[];
  conflicts: IdentityConflict[];
  headcountBridge: HeadcountBridgeData;
  overallCostAudits: Array<{
    periodKey: string;
    periodLabel: string;
    block: OverallCostBlock;
  }>;
  filterOptions: {
    periods: Array<{ key: string; label: string }>;
    departments: string[];
    classifications: JobClassification[];
    statuses: EmploymentStatus[];
  };
  completenessAvg: number;
}

export interface WhatIfInputs {
  overtimeEfficiencyPct: number; // 0..40 (% reduction)
  convertPkhlToPkwtCount: number; // 0..50
  umpIncreasePct: number; // 0..20 (% increase in basic salary)
  targetTurnoverReductionPct: number; // 0..50
}

export interface WhatIfResult {
  baselineAnnualPayroll: number;
  baselineAnnualOvertime: number;
  baselineAnnualStatutory: number;
  baselineAnnualTotalCost: number;
  overtimeSavings: number;
  conversionCostDelta: number;
  umpCostDelta: number;
  statutoryDelta: number;
  replacementSavings: number;
  projectedAnnualTotalCost: number;
  netAnnualImpact: number;
  netImpactPct: number;
}

export interface GeminiExecutiveReport {
  generatedAt: string;
  modelUsed: string;
  executiveSummary: {
    headline: string;
    overviewParagraph: string;
    keyHighlights: string[];
  };
  overtimeRootCauses: Array<{
    clusterName: string;
    estimatedHours: number;
    estimatedCostIdr: number;
    frequencyCount: number;
    operationalDriver: string;
    mitigationAction: string;
  }>;
  hrRiskMap: Array<{
    riskDomain: 'Turnover & Retensi' | 'Kontrak PKWT' | 'Disiplin & Absensi' | 'K3 & Kecelakaan Kerja' | 'Integritas Data & Payroll';
    severity: 'TINGGI' | 'SEDANG' | 'RENDAH';
    finding: string;
    businessImpact: string;
    owner: string;
  }>;
  strategicRoadmap: Array<{
    priority: 'Q1' | 'Q2' | 'Q3' | 'Q4';
    initiative: string;
    targetKpi: string;
    estimatedImpact: string;
  }>;
}

export interface WorkspaceSessionState {
  masterDb: MasterDatabaseDataset | null;
  monthlyReports: MonthlyReportDataset[];
  nikAliases: NikAliasMap;
  isSimulationData: boolean;
  lastUpdatedAt: string | null;
}
