import type {
  AttendanceRecord,
  BoronganRecord,
  EmploymentStatus,
  JobClassification,
  MasterDatabaseDataset,
  MasterEmployee,
  MonthlyReportDataset,
  MonthlyResignRecord,
  OvertimeRecord,
  PayrollRecord,
  RevisionRecord,
} from '../types/hrga';
import { MONTH_LABELS_ID } from '../parsers/schemaDetector';

function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const DEPARTMENTS: Array<{
  name: string;
  classification: JobClassification;
  positions: string[];
  baseSalary: number;
  headcount: number;
}> = [
  {
    name: 'PRODUKSI',
    classification: 'DIRECT LABOUR',
    positions: ['Operator Produksi', 'Operator Injection', 'Operator Blow', 'Leader Produksi'],
    baseSalary: 5450000,
    headcount: 42,
  },
  {
    name: 'MPC',
    classification: 'INDIRECT',
    positions: ['Admin Gudang', 'Operator Forklift', 'Checker MPC'],
    baseSalary: 5580000,
    headcount: 11,
  },
  {
    name: 'ENGINEERING',
    classification: 'INDIRECT',
    positions: ['Teknisi Mesin', 'Teknisi Utility', 'Teknisi Mould'],
    baseSalary: 6150000,
    headcount: 10,
  },
  {
    name: 'QSHE',
    classification: 'INDIRECT',
    positions: ['QC Inspector', 'QA Analyst', 'Supervisor QSHE'],
    baseSalary: 5750000,
    headcount: 9,
  },
  {
    name: 'PPIC',
    classification: 'INDIRECT',
    positions: ['Staff PPIC', 'Planner Produksi', 'Leader PPIC'],
    baseSalary: 5900000,
    headcount: 5,
  },
  {
    name: 'HRGA',
    classification: 'OPEX',
    positions: ['HRGA Officer', 'Staff Payroll', 'Koordinator GA'],
    baseSalary: 6450000,
    headcount: 5,
  },
  {
    name: 'FAT',
    classification: 'OPEX',
    positions: ['Accounting Staff', 'Finance Supervisor', 'Tax Admin'],
    baseSalary: 7200000,
    headcount: 4,
  },
  {
    name: 'RND',
    classification: 'INDIRECT',
    positions: ['Product Engineer', 'R&D Analyst'],
    baseSalary: 6600000,
    headcount: 3,
  },
  {
    name: 'PURCHASING',
    classification: 'OPEX',
    positions: ['Buyer Material', 'Purchasing Staff'],
    baseSalary: 6350000,
    headcount: 3,
  },
  {
    name: 'MARKETING',
    classification: 'OPEX',
    positions: ['Sales Executive', 'Marketing Support'],
    baseSalary: 6800000,
    headcount: 3,
  },
  {
    name: 'MANAGEMENT',
    classification: 'OPEX',
    positions: ['Plant Manager', 'Operational Manager'],
    baseSalary: 11500000,
    headcount: 2,
  },
];

const FIRST_NAMES_M = [
  'Agus', 'Budi', 'Dedi', 'Eko', 'Fajar', 'Guntur', 'Hendra', 'Irfan', 'Joko', 'Kurniawan',
  'Lukman', 'Mulyadi', 'Nugroho', 'Oki', 'Prasetyo', 'Rahmat', 'Slamet', 'Taufik', 'Ujang', 'Wahyu',
  'Yusuf', 'Zainal', 'Ardian', 'Rizal', 'Hadi', 'Rudi', 'Surya', 'Dimas', 'Bagus', 'Arif',
];

const FIRST_NAMES_F = [
  'Siti', 'Dewi', 'Sri', 'Rina', 'Wulandari', 'Ningsih', 'Lestari', 'Fitri', 'Ayu', 'Kartika',
  'Maya', 'Ratna', 'Indah', 'Puspita', 'Yuli', 'Novi', 'Putri', 'Mega', 'Anisa', 'Sari',
];

const LAST_NAMES = [
  'Santoso', 'Wijaya', 'Saputra', 'Pratama', 'Hidayat', 'Kusuma', 'Setiawan', 'Permana', 'Pangestu',
  'Samudra', 'Aziz', 'Nugraha', 'Susanto', 'Gunawan', 'Maulana', 'Ramadhan', 'Purnomo', 'Wibowo',
  'Kurnia', 'Suryadi', 'Hartono', 'Firmansyah', 'Utami', 'Rahayu', 'Handayani', 'Wahyuni',
];

const CITIES = [
  'Jl. Kapuk Kamal Raya No. 18, Cengkareng, Jakarta Barat',
  'Jl. Daan Mogot KM 14, Kalideres, Jakarta Barat',
  'Jl. Teluk Gong Raya, Penjaringan, Jakarta Utara',
  'Jl. Raya Prancis, Dadap, Kosambi, Kab. Tangerang',
  'Jl. Hasyim Ashari, Cipondoh, Kota Tangerang',
  'Jl. Raya Bekasi Timur, Bekasi',
  'Jl. Raya Bogor KM 31, Depok',
];

const OVERTIME_DESCRIPTIONS: Record<string, string[]> = {
  PRODUKSI: [
    'Overload produksi kejar target export batch Desember',
    'Perbaikan mesin injection #04 & ganti part nozzle',
    'Bongkar pasang mould & setting mould produk baru',
    'Kejar deadline order urgent pelanggan retail',
    'Repair breakdown extruder blow moulding #02',
    'Sortir & packing tambahan shift karena backlog',
  ],
  QSHE: [
    'Inspeksi QC lot pengiriman urgent export',
    'Sortir kualitas produk & verifikasi sampel produksi',
    'Support audit internal sistem mutu',
  ],
  ENGINEERING: [
    'Maintenance utility chiller & cooling tower pabrik',
    'Perbaikan kompresor udara & panel listrik utama',
    'Perbaikan mesin crusher & penggantian bearing',
    'Servis genset & pengecekan instalasi pipa air',
  ],
  MPC: [
    'Bongkar muat kontainer bahan baku resin malam hari',
    'Loading pengiriman ekspedisi & stock opname gudang MPC',
    'Unloading truk material incoming & penataan forklift',
  ],
  PPIC: [
    'Penyesuaian jadwal produksi & rekonsiliasi stok WIP',
    'Support perencanaan pengiriman mendesak pelanggan',
  ],
  RND: [
    'Trial cetakan mould & uji sampel material baru',
  ],
  HRGA: [
    'Support operasional administrasi payroll & rekap absensi',
    'Koordinasi keamanan & dukungan operasional acara pabrik',
  ],
  FAT: [
    'Tutup buku bulanan & verifikasi data operasional',
  ],
  PURCHASING: [
    'Koordinasi penerimaan material impor urgent',
  ],
  MARKETING: [
    'Persiapan pengiriman sampel pelanggan strategis',
  ],
  MANAGEMENT: [
    'Koordinasi operasional shift & evaluasi target produksi',
  ],
};

function addDaysIso(baseDate: Date, deltaDays: number): string {
  const d = new Date(baseDate.getTime() + deltaDays * 86400 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateDjsKapukSimulationData(): {
  masterDb: MasterDatabaseDataset;
  monthlyReports: MonthlyReportDataset[];
} {
  const rng = createRng(20261209);
  const refDate = new Date('2026-12-09T00:00:00Z');

  const activeEmployees: MasterEmployee[] = [];
  const resignedEmployees: MasterEmployee[] = [];

  let empSeq = 1001;
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];

  // Build active master employees
  for (const dept of DEPARTMENTS) {
    for (let i = 0; i < dept.headcount; i++) {
      const nik = `DJS${empSeq++}`;
      const isFemale = dept.name === 'PRODUKSI' || dept.name === 'QSHE' || dept.name === 'HRGA' || dept.name === 'FAT' ? rng() < 0.42 : rng() < 0.18;
      const firstName = isFemale ? pick(FIRST_NAMES_F) : pick(FIRST_NAMES_M);
      const lastName = pick(LAST_NAMES);
      const name = `${firstName} ${lastName}`;

      const age = Math.floor(21 + rng() * 29);
      const birthYear = 2026 - age;
      const birthMonth = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
      const birthDay = String(1 + Math.floor(rng() * 28)).padStart(2, '0');

      const tenureYears = Number((0.25 + rng() * 7.8).toFixed(2));
      const joinDate = addDaysIso(refDate, -Math.round(tenureYears * 365.25));

      let employmentStatus: EmploymentStatus = 'PKWT';
      if (dept.name === 'MANAGEMENT' || dept.name === 'FAT' || dept.name === 'HRGA') {
        employmentStatus = rng() < 0.78 ? 'PERMANENT' : 'PKWT';
      } else if (tenureYears > 3.2) {
        employmentStatus = 'PERMANENT';
      } else if ((dept.name === 'PRODUKSI' || dept.name === 'MPC') && rng() < 0.08) {
        employmentStatus = 'BORONGAN';
      } else if (rng() < 0.14) {
        employmentStatus = 'PKHL';
      } else if (rng() < 0.06) {
        employmentStatus = 'MAGANG';
      } else {
        employmentStatus = 'PKWT';
      }

      let contractEffectiveDate: string | null = null;
      let contractDeadlineDate: string | null = null;
      let deadlineDays: number | null = null;

      if (employmentStatus === 'PKWT') {
        const bucketRoll = rng();
        if (bucketRoll < 0.1) {
          deadlineDays = -Math.floor(3 + rng() * 18); // Lewat Jatuh Tempo
        } else if (bucketRoll < 0.28) {
          deadlineDays = Math.floor(4 + rng() * 26); // Kritis <= 30 hari
        } else if (bucketRoll < 0.5) {
          deadlineDays = Math.floor(32 + rng() * 28); // Warning 31-60 hari
        } else {
          deadlineDays = Math.floor(65 + rng() * 240); // Aman > 60 hari
        }
        contractDeadlineDate = addDaysIso(refDate, deadlineDays);
        contractEffectiveDate = addDaysIso(refDate, deadlineDays - 365);
      }

      const address = pick(CITIES);
      const domicileCity = address.includes('Jakarta Barat')
        ? 'Jakarta Barat'
        : address.includes('Jakarta Utara')
          ? 'Jakarta Utara'
          : address.includes('Kab. Tangerang')
            ? 'Kab. Tangerang'
            : address.includes('Kota Tangerang')
              ? 'Kota Tangerang'
              : address.includes('Bekasi')
                ? 'Bekasi'
                : 'Depok';

      const missingFields: string[] = [];
      const npwp = rng() < 0.88 ? `92.${Math.floor(100 + rng() * 899)}.${Math.floor(100 + rng() * 899)}.4-034.000` : '';
      if (!npwp) missingFields.push('NPWP');
      const bpjsKesehatan = rng() < 0.94 ? `00021${Math.floor(10000000 + rng() * 89999999)}` : '';
      if (!bpjsKesehatan) missingFields.push('BPJS Kesehatan');
      const bpjsKetenagakerjaan = rng() < 0.93 ? `2104${Math.floor(1000000 + rng() * 8999999)}` : '';
      if (!bpjsKetenagakerjaan) missingFields.push('BPJS Ketenagakerjaan');
      const education = rng() < 0.95 ? pick(['SMA/SMK', 'SMA/SMK', 'SMA/SMK', 'D3', 'S1']) : '';
      if (!education) missingFields.push('Pendidikan');
      const maritalStatus = rng() < 0.96 ? pick(['Belum Menikah', 'Menikah', 'Menikah']) : '';
      if (!maritalStatus) missingFields.push('Status Pernikahan');
      const emergencyContact = rng() < 0.85 ? `0812${Math.floor(10000000 + rng() * 89999999)}` : '';
      if (!emergencyContact) missingFields.push('Kontak Darurat');

      const completenessScore = Math.round(((7 - missingFields.length) / 7) * 100);
      const ptkp = maritalStatus === 'Menikah' ? pick(['K/0', 'K/1', 'K/2', 'K/3']) : 'TK/0';
      const kategoriPph21 = ptkp === 'TK/0' || ptkp === 'K/0' ? 'TER A' : ptkp === 'K/1' || ptkp === 'K/2' ? 'TER B' : 'TER C';

      const accountNumber = `5270${String(100000 + empSeq * 13).slice(0, 6)}`;

      activeEmployees.push({
        employeeCode: nik,
        name,
        birthplace: pick(['Jakarta', 'Tangerang', 'Cirebon', 'Lampung', 'Bandung', 'Brebes', 'Serang']),
        birthDate: `${birthYear}-${birthMonth}-${birthDay}`,
        age,
        gender: isFemale ? 'P' : 'L',
        religion: pick(['Islam', 'Islam', 'Islam', 'Islam', 'Kristen', 'Katolik', 'Buddha']),
        idCardAddress: address,
        domicileCity,
        maritalStatus: maritalStatus || 'Tidak Tercatat',
        education: education || 'Tidak Tercatat',
        statusPtkp: ptkp,
        kategoriPph21,
        npwp,
        bpjsKesehatan,
        bpjsKetenagakerjaan,
        emergencyContact,
        workArea: 'Kapuk Plant',
        jobClassification: dept.classification,
        workSection: dept.name,
        jobPosition: pick(dept.positions),
        department: dept.name,
        costCenter: `CC-${dept.name.slice(0, 3).toUpperCase()}`,
        joinDate,
        lengthOfServiceYears: tenureYears,
        contractEffectiveDate,
        contractDeadlineDate,
        deadlineDays,
        employmentStatus,
        salaryType: employmentStatus === 'PKHL' ? 'Harian' : 'Bulanan',
        bank: 'BCA',
        accountNumber,
        bankAccountHolder: name,
        completenessScore,
        missingFields,
        isActivePool: true,
        lastDate: null,
        exitReason: '',
      });
    }
  }

  // Inject specific realistic edge cases into Master DB for Reconciliation Showcase:
  // 1) Two DISTINCT employees named "Martini" with DIFFERENT bank accounts (must NOT merge!)
  activeEmployees[2].name = 'Martini';
  activeEmployees[2].gender = 'P';
  activeEmployees[2].accountNumber = '5270881001';
  activeEmployees[2].bankAccountHolder = 'Martini';
  activeEmployees[3].name = 'Martini';
  activeEmployees[3].gender = 'P';
  activeEmployees[3].accountNumber = '5270882999';
  activeEmployees[3].bankAccountHolder = 'Martini';

  // 2) Named employees for NIK typo & fuzzy match demonstration
  activeEmployees[5].name = 'Hendrik Kusuma';
  activeEmployees[5].accountNumber = '5270774411';
  activeEmployees[6].name = 'Ardian Saputra';
  activeEmployees[6].department = 'PRODUKSI';
  activeEmployees[7].name = 'Budi Pangestu';
  activeEmployees[7].department = 'PRODUKSI';

  // Build historical RESIGNED pool (14 separated employees across 2026)
  for (let r = 0; r < 14; r++) {
    const nik = `DJS09${String(10 + r).padStart(2, '0')}`;
    const dept = pick(DEPARTMENTS.slice(0, 6));
    const exitMonth = 1 + (r % 12);
    const exitDate = `2026-${String(exitMonth).padStart(2, '0')}-${String(10 + (r % 15)).padStart(2, '0')}`;
    const tenureMonths = r < 6 ? 4 + r : 16 + r * 3;
    const joinDate = addDaysIso(new Date(exitDate), -Math.round(tenureMonths * 30.4));
    const name = `${pick(FIRST_NAMES_M)} ${pick(LAST_NAMES)}`;
    const reason = r % 3 === 0 ? 'Habis Kontrak' : 'Mengundurkan Diri';

    resignedEmployees.push({
      employeeCode: nik,
      name,
      birthplace: 'Jakarta',
      birthDate: '1996-05-14',
      age: 30,
      gender: 'L',
      religion: 'Islam',
      idCardAddress: pick(CITIES),
      domicileCity: 'Jakarta Barat',
      maritalStatus: 'Menikah',
      education: 'SMA/SMK',
      statusPtkp: 'K/1',
      kategoriPph21: 'TER B',
      npwp: '',
      bpjsKesehatan: '0002199887766',
      bpjsKetenagakerjaan: '2104998877',
      emergencyContact: '081355667788',
      workArea: 'Kapuk Plant',
      jobClassification: dept.classification,
      workSection: dept.name,
      jobPosition: pick(dept.positions),
      department: dept.name,
      costCenter: `CC-${dept.name.slice(0, 3).toUpperCase()}`,
      joinDate,
      lengthOfServiceYears: Number((tenureMonths / 12).toFixed(2)),
      contractEffectiveDate: null,
      contractDeadlineDate: null,
      deadlineDays: null,
      employmentStatus: reason === 'Habis Kontrak' ? 'PKWT' : 'PERMANENT',
      salaryType: 'Bulanan',
      bank: 'BCA',
      accountNumber: `527099${String(1000 + r)}`,
      bankAccountHolder: name,
      completenessScore: 86,
      missingFields: ['NPWP'],
      isActivePool: false,
      lastDate: exitDate,
      exitReason: reason,
    });
  }

  // Inject 1 Stale Resigned employee still listed in active pool
  const staleResignedTarget = activeEmployees[12];
  resignedEmployees.push({
    ...staleResignedTarget,
    isActivePool: false,
    lastDate: '2026-10-18',
    exitReason: 'Mengundurkan Diri',
  });

  const masterDb: MasterDatabaseDataset = {
    fileName: 'Data Karyawan_DJS_Kapuk_2026.xlsx',
    uploadedAt: new Date().toISOString(),
    activeEmployees,
    resignedEmployees,
    extraSheets: [],
    parseLogs: [
      {
        sheetName: 'DATA KARYAWAN',
        detectedType: 'DATA_KARYAWAN',
        status: 'OK',
        rowCount: activeEmployees.length,
        headerRowIndex: 2,
        notes: ['Sub-header kontrak & bank terdeteksi pada baris 4.'],
      },
      {
        sheetName: 'RESIGNED',
        detectedType: 'RESIGNED',
        status: 'OK',
        rowCount: resignedEmployees.length,
        headerRowIndex: 2,
        notes: ['Data historis karyawan keluar berhasil diparsing.'],
      },
    ],
  };

  // Partition active employees: HR Payroll, FAT Calculated, Office Non-Plant
  const officeEmployees = activeEmployees.filter((e) => e.department === 'FAT' || e.department === 'MANAGEMENT');
  const plantEmployees = activeEmployees.filter((e) => e.department !== 'FAT' && e.department !== 'MANAGEMENT');
  const fatEmployees = plantEmployees.filter((_, idx) => idx % 11 === 0);
  const hrEmployees = plantEmployees.filter((_, idx) => idx % 11 !== 0);

  const boronganProdNames = [
    'Supriyadi', 'Tarsono', 'Wawan Setiawan', 'Suryana', 'Maman Abdurrahman', 'Rini Kusmawati', 'Nana Suryana',
  ];
  const boronganMpcNames = [
    'Jajang Nurjaman', 'Asep Saepudin', 'Udin Syamsudin', 'Dadang Iskandar',
  ];

  // Build 12 Monthly Salary Reports (Januari 2026 - Desember 2026)
  const monthlyReports: MonthlyReportDataset[] = [];

  for (let m = 1; m <= 12; m++) {
    const periodKey = `2026-${String(m).padStart(2, '0')}`;
    const periodLabel = `${MONTH_LABELS_ID[m - 1]} 2026`;
    const prevMonthName = m === 1 ? 'Desember 2025' : `${MONTH_LABELS_ID[m - 2]} 2026`;
    const cutoffRange = `21 ${prevMonthName} - 20 ${periodLabel}`;
    const fileName = `SALARY REPORT_${String(m).padStart(2, '0')}. ${MONTH_LABELS_ID[m - 1].toUpperCase()} 2026.xlsx`;

    // Seasonal demand multiplier (peak in Mar-May & Sep-Nov)
    const seasonFactor = [0.92, 0.95, 1.08, 1.12, 1.15, 0.98, 1.0, 1.04, 1.16, 1.22, 1.18, 1.06][m - 1];

    const payrollRecords: PayrollRecord[] = [];
    const attendanceRecords: AttendanceRecord[] = [];
    const overtimeRecords: OvertimeRecord[] = [];
    const revisionRecords: RevisionRecord[] = [];

    // Helper for base salary by dept
    const getDeptBase = (deptName: string) =>
      DEPARTMENTS.find((d) => d.name === deptName)?.baseSalary ?? 5450000;

    // 1) HR Payroll + Attendance + Overtime
    hrEmployees.forEach((emp, idx) => {
      // Simulate slight headcount growth over year (some late joiners appear starting month 4/7/9)
      if (idx >= hrEmployees.length - 4 && m < 5) return;
      if (idx >= hrEmployees.length - 2 && m < 8) return;

      // Inject controlled anomalies in Month 11 & 12 for Tab 5 Reconciliation demo
      let usedNik = emp.employeeCode;
      let usedName = emp.name;
      let usedAccountNumber = emp.accountNumber;
      if (emp.name === 'Hendrik Kusuma' && m >= 10) {
        usedNik = 'DJS1006-REV'; // Tier 2: Same bank account, conflicting NIK!
      }
      if (emp.name === 'Ardian Saputra' && m === 12) {
        usedNik = 'DJS9801';
        usedName = 'Adrian Saputra'; // Tier 3: Fuzzy match same dept (rekening kosong di payroll)
        usedAccountNumber = '';
      }
      if (emp.name === 'Budi Pangestu' && m === 12) {
        usedNik = 'DJS9802';
        usedName = 'Budi Pangetu'; // Tier 3: Fuzzy match same dept (rekening kosong di payroll)
        usedAccountNumber = '';
      }

      const base = Math.round((getDeptBase(emp.department) + (idx % 5) * 145000) / 1000) * 1000;
      const insentif = emp.jobPosition.includes('Leader') || emp.jobPosition.includes('Supervisor') ? 650000 : 250000;

      // Attendance profile
      const targetWorkDays = 22;
      const isChronicAbsent = idx === 4 || idx === 11 || idx === 19 || idx === 27;
      const aDays = isChronicAbsent ? (rng() < 0.65 ? 1 + Math.floor(rng() * 2) : 0) : rng() < 0.05 ? 1 : 0;
      const sDays = isChronicAbsent ? (rng() < 0.45 ? 1 : 0) : rng() < 0.08 ? 1 : 0;
      const sdDays = rng() < 0.14 ? 1 : 0;
      const iDays = rng() < 0.12 ? 1 : 0;
      const ctDays = rng() < 0.15 ? 1 : 0;
      const kkDays = (m === 4 && idx === 9) || (m === 9 && idx === 18) ? 2 : 0;
      const halfDay = rng() < 0.08 ? 1 : 0;
      const actualWorkDays = Math.max(14, targetWorkDays - aDays - sDays - sdDays - iDays - ctDays - kkDays);

      const isNonShiftDept =
        emp.department === 'HRGA' ||
        emp.department === 'PPIC' ||
        emp.department === 'ENGINEERING' ||
        emp.department === 'PURCHASING' ||
        emp.department === 'MARKETING' ||
        emp.department === 'RND';
      const nonShiftLabels: Record<string, string> = {
        HRGA: 'HRGA',
        PPIC: 'PPIC',
        ENGINEERING: 'Engineering',
        PURCHASING: 'ADMIN',
        MARKETING: 'SALES',
        RND: 'R&D',
      };
      const shiftLetter = ['A', 'B', 'C'][idx % 3];
      const shiftLabel =
        emp.department === 'MPC'
          ? `${shiftLetter} (MPC)`
          : emp.jobPosition.includes('Leader')
            ? `${shiftLetter} (Leadershift)`
            : emp.department === 'PRODUKSI'
              ? `${shiftLetter} (Operator)`
              : shiftLetter;
      const grup = isNonShiftDept ? nonShiftLabels[emp.department] || 'NS' : shiftLabel;
      const shift1 = isNonShiftDept ? actualWorkDays : Math.round(actualWorkDays * (shiftLetter === 'A' ? 0.55 : 0.3));
      const shift2 = isNonShiftDept ? 0 : Math.round(actualWorkDays * (shiftLetter === 'B' ? 0.5 : 0.35));
      const shift3 = Math.max(0, actualWorkDays - shift1 - shift2);
      const attendancePct = Number(Math.min(100, (actualWorkDays / targetWorkDays) * 100).toFixed(2));
      const totalPotonganDays = aDays + sDays + iDays;

      // Inject realistic raw department aliases on a few monthly rows to verify Master DB SSoT override
      const rawMonthlyDept =
        emp.department === 'PRODUKSI' && idx % 9 === 0
          ? 'PRD'
          : emp.department === 'QSHE' && idx % 3 === 0
            ? 'QC / QA'
            : emp.department === 'HRGA' && idx % 2 === 0
              ? 'GA'
              : emp.department;

      attendanceRecords.push({
        periodKey,
        periodLabel,
        nik: usedNik,
        name: usedName,
        kategori: emp.jobClassification,
        grup,
        department: rawMonthlyDept,
        status: emp.employmentStatus,
        shift1,
        shift2,
        shift3,
        halfDay,
        actualWorkDays,
        offDays: 8,
        lhbDays: m === 4 || m === 8 || m === 12 ? 1 : 0,
        ctDays,
        sdDays,
        kkDays,
        sDays,
        iDays,
        aDays,
        targetWorkDays,
        attendancePct,
        totalPotonganDays,
        dailyGrid: {},
      });

      // Overtime transactions for this employee in this month
      let empOtPay = 0;
      let empOtPaidHours = 0;
      const otRate = Math.round(base / 173);
      const otLikelihood =
        emp.department === 'PRODUKSI' || emp.department === 'ENGINEERING' || emp.department === 'MPC'
          ? 0.62 * seasonFactor
          : 0.32 * seasonFactor;

      if (rng() < Math.min(0.88, otLikelihood)) {
        const txCount = rng() < 0.45 ? 2 : 1;
        for (let t = 0; t < txCount; t++) {
          const isHoliday = rng() < 0.24;
          const actualHrs = isHoliday ? 5 + Math.floor(rng() * 4) : 2 + Math.floor(rng() * 3);
          const withBreak = actualHrs + (actualHrs >= 4 ? 1 : 0);
          // Kemenaker PP 35/2021 paid hours formula
          let paidHrs = isHoliday
            ? actualHrs <= 7
              ? actualHrs * 2
              : 14 + (actualHrs - 7) * 3
            : 1.5 + Math.max(0, actualHrs - 1) * 2;

          // Inject 1 slight multiplier anomaly on month 11/12 for compliance audit visibility
          if (m === 11 && idx === 15 && t === 0) {
            paidHrs = Number((actualHrs * 2.85).toFixed(1));
          }

          const upah = Math.round(paidHrs * otRate);
          empOtPay += upah;
          empOtPaidHours += paidHrs;

          const descList = OVERTIME_DESCRIPTIONS[emp.department] || OVERTIME_DESCRIPTIONS.PRODUKSI;
          const mult = Number((paidHrs / actualHrs).toFixed(2));
          const compliant = isHoliday ? mult >= 1.9 && mult <= 3.6 : mult >= 1.45 && mult <= 2.15;

          overtimeRecords.push({
            id: `${periodKey}-OT-${usedNik}-${t}`,
            periodKey,
            periodLabel,
            nik: usedNik,
            name: usedName,
            status: emp.employmentStatus,
            gajiPokok: base,
            department: emp.department,
            jobPosition: emp.jobPosition,
            description: pick(descList),
            tanggalIn: `${periodKey}-${String(5 + ((idx + t * 7) % 15)).padStart(2, '0')}`,
            jamIn: isHoliday ? '08:00' : '16:30',
            tanggalOut: `${periodKey}-${String(5 + ((idx + t * 7) % 15)).padStart(2, '0')}`,
            jamOut: isHoliday ? '15:00' : '20:00',
            hoursWithBreak: withBreak,
            hoursWithoutBreak: actualHrs,
            jenisLembur: isHoliday ? 'Hari Libur Nasional' : 'Hari Kerja',
            paidHours: Number(paidHrs.toFixed(1)),
            upahLembur: upah,
            paidMultiplier: mult,
            isFatZeroWage: false,
            isMultiplierCompliant: compliant,
          });
        }
      }

      const revisiPay = m % 2 === 0 && idx % 29 === 0 ? 185000 : 0;
      if (revisiPay > 0) {
        revisionRecords.push({
          periodKey,
          periodLabel,
          employeeId: usedNik,
          name: usedName,
          amount: revisiPay,
          keterangan: idx % 2 === 0 ? 'Unpaid Overtime bulan sebelumnya (SPL susulan)' : 'Koreksi potongan absensi fingerprint',
        });
      }

      const bpjsKesPerusahaan = Math.round(base * 0.04);
      const jhtPerusahaan = Math.round(base * 0.037);
      const jkkPerusahaan = Math.round(base * 0.0089);
      const jkmPerusahaan = Math.round(base * 0.003);
      const grossSalary =
        base + insentif + empOtPay + revisiPay + bpjsKesPerusahaan + jhtPerusahaan + jkkPerusahaan + jkmPerusahaan;

      const potonganKehadiran = Math.round((base / 22) * (aDays + sDays * 0.5));
      const potonganBarangHilang = emp.department === 'MPC' && m % 3 === 0 && idx % 5 === 0 ? 150000 : 0;
      const bpjsKesKaryawan = Math.round(base * 0.01);
      const jhtPekerja = Math.round(base * 0.02);
      const pph21 = grossSalary > 6500000 ? Math.round((grossSalary - 5400000) * 0.025) : 0;
      const totalDeduction =
        potonganKehadiran + potonganBarangHilang + bpjsKesKaryawan + jhtPekerja + pph21;
      const takeHomePay = Math.max(0, base + insentif + empOtPay + revisiPay - totalDeduction);

      payrollRecords.push({
        periodKey,
        periodLabel,
        employeeId: usedNik,
        name: usedName,
        department: rawMonthlyDept,
        jobPosition: emp.jobPosition,
        jobClassification: emp.jobClassification,
        employmentStatus: emp.employmentStatus,
        salaryScheme: emp.salaryType,
        sourceType: 'HR_CALCULATED',
        basicSalary: base,
        insentif,
        overtimePay: empOtPay,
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
        grossForTax: grossSalary,
        roundedThp: Math.round(takeHomePay / 100) * 100,
        inDays: actualWorkDays,
        shift3Days: shift3,
        sdDays,
        sDays,
        iDays,
        aDays,
        hdDays: halfDay,
        ctDays,
        overtimeRate: otRate,
        overtimeDuration: Number(empOtPaidHours.toFixed(1)),
        bank: emp.bank,
        accountNumber: usedAccountNumber,
      });
    });

    // Inject 1 Unregistered Worker in Month 11 & 12 (present in Payroll, missing in DATA KARYAWAN)
    if (m >= 11) {
      payrollRecords.push({
        periodKey,
        periodLabel,
        employeeId: 'DJS9901',
        name: 'Rendra Pratama Putra',
        department: 'BUBUT', // Invalid work section string -> grouped into "Belum Terdaftar di DB"
        jobPosition: 'Operator Produksi',
        jobClassification: 'DIRECT LABOUR',
        employmentStatus: 'PKHL',
        salaryScheme: 'Harian',
        sourceType: 'HR_CALCULATED',
        basicSalary: 5396000,
        insentif: 200000,
        overtimePay: 420000,
        revisiPay: 0,
        bpjsKesPerusahaan: 215840,
        jhtPerusahaan: 199652,
        jkkPerusahaan: 48024,
        jkmPerusahaan: 16188,
        grossSalary: 6495704,
        potonganKehadiran: 0,
        potonganBarangHilang: 0,
        bpjsKesKaryawan: 53960,
        jhtPekerja: 107920,
        pph21: 0,
        totalDeduction: 161880,
        takeHomePay: 5854120,
        grossForTax: 6495704,
        roundedThp: 5854100,
        inDays: 22,
        shift3Days: 6,
        sdDays: 0,
        sDays: 0,
        iDays: 0,
        aDays: 0,
        hdDays: 0,
        ctDays: 0,
        overtimeRate: 31191,
        overtimeDuration: 13.5,
        bank: 'BCA',
        accountNumber: '5270994455',
      });
    }

    // 2) FAT_CALCULATED sub-table rows (zero wage in HR sheet, counted in headcount & attendance)
    fatEmployees.forEach((emp, fIdx) => {
      payrollRecords.push({
        periodKey,
        periodLabel,
        employeeId: emp.employeeCode,
        name: emp.name,
        department: emp.department,
        jobPosition: emp.jobPosition,
        jobClassification: emp.jobClassification,
        employmentStatus: emp.employmentStatus,
        salaryScheme: 'Hitung di FAT',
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
        inDays: 22,
        shift3Days: 0,
        sdDays: 0,
        sDays: 0,
        iDays: 0,
        aDays: 0,
        hdDays: 0,
        ctDays: 0,
        overtimeRate: 0,
        overtimeDuration: fIdx % 3 === 0 ? 4 : 0,
        bank: emp.bank,
        accountNumber: emp.accountNumber,
      });

      attendanceRecords.push({
        periodKey,
        periodLabel,
        nik: emp.employeeCode,
        name: emp.name,
        kategori: emp.jobClassification,
        grup: 'OPEX',
        department: emp.department,
        status: emp.employmentStatus,
        shift1: 22,
        shift2: 0,
        shift3: 0,
        halfDay: 0,
        actualWorkDays: 22,
        offDays: 8,
        lhbDays: 0,
        ctDays: 0,
        sdDays: 0,
        kkDays: 0,
        sDays: 0,
        iDays: 0,
        aDays: 0,
        targetWorkDays: 22,
        attendancePct: 100,
        totalPotonganDays: 0,
        dailyGrid: {},
      });

      if (fIdx % 3 === 0) {
        overtimeRecords.push({
          id: `${periodKey}-OT-FAT-${emp.employeeCode}`,
          periodKey,
          periodLabel,
          nik: emp.employeeCode,
          name: emp.name,
          status: emp.employmentStatus,
          gajiPokok: 0,
          department: emp.department,
          jobPosition: emp.jobPosition,
          description: 'Koordinasi lembur perbaikan mesin & pengawasan shift (Hitung di FAT)',
          tanggalIn: `${periodKey}-14`,
          jamIn: '17:00',
          tanggalOut: `${periodKey}-14`,
          jamOut: '19:30',
          hoursWithBreak: 2.5,
          hoursWithoutBreak: 2.5,
          jenisLembur: 'Hari Kerja',
          paidHours: 4.5,
          upahLembur: 0,
          paidMultiplier: 1.8,
          isFatZeroWage: true,
          isMultiplierCompliant: true,
        });
      }
    });

    // Overall Cost Block calculation + deliberate minor variance on months 6 & 11 for audit table
    const hrOnly = payrollRecords.filter((p) => p.sourceType === 'HR_CALCULATED');
    const calcDirect = hrOnly
      .filter((p) => p.jobClassification === 'DIRECT LABOUR')
      .reduce((s, p) => s + p.grossSalary, 0);
    const calcIndirect = hrOnly
      .filter((p) => p.jobClassification !== 'DIRECT LABOUR')
      .reduce((s, p) => s + p.grossSalary, 0);
    const varianceInject = m === 6 ? 125000 : m === 11 ? -85000 : 0;

    // Borongan Produksi & MPC
    const boronganProduksi: BoronganRecord[] = boronganProdNames.map((wName, bIdx) => {
      const days = 16 + ((m + bIdx) % 7);
      const dailyAvg = Math.round((145000 + (bIdx % 4) * 18000) * seasonFactor);
      return {
        periodKey,
        periodLabel,
        unit: 'PRODUKSI',
        workerName: wName,
        matchedNik: null,
        totalAmount: days * dailyAvg,
        activeDays: days,
        dailyBreakdown: Array.from({ length: days }, (_, d) => ({
          date: `${periodKey}-${String(1 + (d % 25)).padStart(2, '0')}`,
          amount: dailyAvg,
        })),
      };
    });

    const boronganMpc: BoronganRecord[] = boronganMpcNames.map((wName, bIdx) => {
      const days = 14 + ((m + bIdx) % 6);
      const dailyAvg = Math.round((138000 + (bIdx % 3) * 16000) * seasonFactor);
      return {
        periodKey,
        periodLabel,
        unit: 'MPC',
        workerName: wName,
        matchedNik: null,
        totalAmount: days * dailyAvg,
        activeDays: days,
        dailyBreakdown: Array.from({ length: days }, (_, d) => ({
          date: `${periodKey}-${String(1 + (d % 25)).padStart(2, '0')}`,
          amount: dailyAvg,
        })),
      };
    });

    // Monthly RESIGN sheet matching historical resigned pool for this month
    const resignRecords: MonthlyResignRecord[] = resignedEmployees
      .filter((re) => re.lastDate && re.lastDate.startsWith(periodKey))
      .map((re) => ({
        periodKey,
        periodLabel,
        nik: re.employeeCode,
        name: re.name,
        department: re.department,
        jobPosition: re.jobPosition,
        joinDate: re.joinDate,
        exitDate: re.lastDate,
        status: re.exitReason || 'Mengundurkan Diri',
      }));

    monthlyReports.push({
      id: `SIM-${periodKey}`,
      fileName,
      uploadedAt: new Date().toISOString(),
      periodKey,
      periodLabel,
      year: 2026,
      month: m,
      cutoffRange,
      payrollRecords,
      overallCost: {
        reportedDirectLabour: calcDirect + varianceInject,
        reportedIndirectLabour: calcIndirect,
        reportedTotal: calcDirect + calcIndirect + varianceInject,
        calculatedDirectLabour: calcDirect,
        calculatedIndirectLabour: calcIndirect,
        calculatedTotal: calcDirect + calcIndirect,
        varianceDirect: varianceInject,
        varianceIndirect: 0,
        varianceTotal: varianceInject,
        hasSummaryBlock: true,
      },
      attendanceRecords,
      overtimeRecords,
      revisionRecords,
      boronganProduksi,
      boronganMpc,
      resignRecords,
      extraSheets: [],
      parseLogs: [
        {
          sheetName: 'PAYROLL',
          detectedType: 'PAYROLL',
          status: 'OK',
          rowCount: payrollRecords.length,
          headerRowIndex: 4,
          notes: [
            `HR Payroll: ${hrOnly.length} karyawan, Hitung di FAT: ${fatEmployees.length} karyawan.`,
            `Office/Non-Plant tidak di sheet Payroll Plant: ${officeEmployees.length} karyawan.`,
          ],
        },
        {
          sheetName: 'ABSENSI',
          detectedType: 'ABSENSI',
          status: 'OK',
          rowCount: attendanceRecords.length,
          headerRowIndex: 4,
          notes: ['Matriks absensi & shift 1-3 berhasil diparsing.'],
        },
        {
          sheetName: 'LEMBUR',
          detectedType: 'LEMBUR',
          status: 'OK',
          rowCount: overtimeRecords.length,
          headerRowIndex: 3,
          notes: ['Log lembur & audit rasio Kemenaker selesai.'],
        },
        {
          sheetName: 'REVISI',
          detectedType: 'REVISI',
          status: 'OK',
          rowCount: revisionRecords.length,
          headerRowIndex: 2,
          notes: [],
        },
        {
          sheetName: 'BORONGAN PRODUKSI',
          detectedType: 'BORONGAN_PRODUKSI',
          status: 'OK',
          rowCount: boronganProduksi.length,
          headerRowIndex: 2,
          notes: [],
        },
        {
          sheetName: 'BORONGAN MPC',
          detectedType: 'BORONGAN_MPC',
          status: 'OK',
          rowCount: boronganMpc.length,
          headerRowIndex: 2,
          notes: [],
        },
        {
          sheetName: 'RESIGN',
          detectedType: 'RESIGN',
          status: 'OK',
          rowCount: resignRecords.length,
          headerRowIndex: 2,
          notes: [],
        },
      ],
    });
  }

  return { masterDb, monthlyReports };
}
