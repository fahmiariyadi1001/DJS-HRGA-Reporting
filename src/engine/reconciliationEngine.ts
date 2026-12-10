import type {
  IdentityConflict,
  MasterDatabaseDataset,
  MasterEmployee,
  MonthlyReportDataset,
  MovementEvent,
  NikAliasMap,
} from '../types/hrga';
import {
  extractMasterCatalogs,
  normalizeAccountNumber,
  normalizeEmploymentStatus,
  normalizeMasterDepartment,
  normalizeNik,
  resolveDepartmentSSoT,
  UNREGISTERED_DB_LABEL,
} from '../parsers/schemaDetector';

export function normalizeNameForMatch(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\b(bin|binti|h|hj|dr|ir|st|se|sh|s\.t|s\.e)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Computes normalized name similarity in [0, 1].
 * Handles transposition/spelling variants like Ardian/Adrian, Samudra/Samudera, Azis/Aziz, Pangetu/Pangestu.
 */
export function computeNameSimilarity(nameA: string, nameB: string): number {
  const a = normalizeNameForMatch(nameA);
  const b = normalizeNameForMatch(nameB);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  const charSim = 1 - dist / maxLen;

  // Token-level boost for multi-word Indonesian names where 1 word has a typo (e.g. "Budi Pangetu" vs "Budi Pangestu")
  const tokensA = a.split(' ');
  const tokensB = b.split(' ');
  if (tokensA.length === tokensB.length && tokensA.length >= 2) {
    let tokenSimSum = 0;
    for (let i = 0; i < tokensA.length; i++) {
      const ta = tokensA[i];
      const tb = tokensB[i];
      const tMax = Math.max(ta.length, tb.length);
      const tDist = levenshteinDistance(ta, tb);
      // Allow adjacent transposition discount (e.g., ardian vs adrian -> distance 2, transposition 1)
      const isTransposition =
        ta.length === tb.length &&
        tDist === 2 &&
        ta.split('').sort().join('') === tb.split('').sort().join('');
      const effectiveDist = isTransposition ? 1 : tDist;
      tokenSimSum += 1 - effectiveDist / tMax;
    }
    const tokenAvg = tokenSimSum / tokensA.length;
    return Number(Math.max(charSim, tokenAvg).toFixed(4));
  }

  // Single-word adjacent transposition handling (e.g. Ardian vs Adrian)
  if (a.length === b.length && dist === 2 && a.split('').sort().join('') === b.split('').sort().join('')) {
    return Number(Math.max(charSim, 1 - 1 / maxLen).toFixed(4));
  }

  return Number(charSim.toFixed(4));
}

export function maskAccountNumber(acc: string): string {
  const clean = normalizeAccountNumber(acc);
  if (!clean) return '-';
  if (clean.length <= 4) return clean;
  return `${'*'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export function resolveCanonicalNik(rawNik: string, aliases: NikAliasMap): string {
  let current = normalizeNik(rawNik);
  const visited = new Set<string>();
  while (aliases[current] && !visited.has(current)) {
    visited.add(current);
    current = normalizeNik(aliases[current]);
  }
  return current;
}

export interface ReconciliationResult {
  conflicts: IdentityConflict[];
  movements: MovementEvent[];
  canonicalEmployeeByNik: Map<string, MasterEmployee>;
  boronganMatchedCount: number;
  boronganTotalWorkers: number;
  unregisteredNiks: Set<string>;
  staleResignedNiks: Set<string>;
}

interface ObservedIdentity {
  nik: string;
  name: string;
  department: string;
  accountNumber: string;
  source: 'MASTER_ACTIVE' | 'MASTER_RESIGNED' | 'PAYROLL' | 'ABSENSI' | 'LEMBUR';
}

function monthsBetweenIso(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null;
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const diffDays = (e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Number((diffDays / 30.4375).toFixed(1)));
}

function classifyExitReason(status: string): 'VOLUNTARY' | 'INVOLUNTARY_CONTRACT' {
  const lower = status.toLowerCase();
  if (
    lower.includes('kontrak') ||
    lower.includes('habis') ||
    lower.includes('phk') ||
    lower.includes('terminasi') ||
    lower.includes('pensiun') ||
    lower.includes('diberhentikan') ||
    lower.includes('gagal') ||
    lower.includes('probation')
  ) {
    return 'INVOLUNTARY_CONTRACT';
  }
  return 'VOLUNTARY';
}

export function reconcileWorkforceData(
  masterDb: MasterDatabaseDataset | null,
  monthlyReports: MonthlyReportDataset[],
  nikAliases: NikAliasMap
): ReconciliationResult {
  const sortedReports = [...monthlyReports].sort((a, b) => a.periodKey.localeCompare(b.periodKey));
  const canonicalEmployeeByNik = new Map<string, MasterEmployee>();
  const activeMasterByNik = new Map<string, MasterEmployee>();
  const resignedMasterByNik = new Map<string, MasterEmployee>();
  const accountToMasterNik = new Map<string, MasterEmployee>();

  const { departments: canonicalDepartments } = extractMasterCatalogs(masterDb);

  if (masterDb) {
    for (const emp of masterDb.activeEmployees) {
      const nik = resolveCanonicalNik(emp.employeeCode, nikAliases);
      const normalizedEmp: MasterEmployee = {
        ...emp,
        employeeCode: nik,
        department: normalizeMasterDepartment(emp.department) || UNREGISTERED_DB_LABEL,
        employmentStatus: normalizeEmploymentStatus(emp.employmentStatus),
      };
      activeMasterByNik.set(nik, normalizedEmp);
      canonicalEmployeeByNik.set(nik, normalizedEmp);
      const acc = normalizeAccountNumber(emp.accountNumber);
      if (acc.length >= 6 && !accountToMasterNik.has(acc)) {
        accountToMasterNik.set(acc, normalizedEmp);
      }
    }
    for (const emp of masterDb.resignedEmployees) {
      const nik = resolveCanonicalNik(emp.employeeCode, nikAliases);
      const normalizedEmp: MasterEmployee = {
        ...emp,
        employeeCode: nik,
        department: normalizeMasterDepartment(emp.department) || UNREGISTERED_DB_LABEL,
        employmentStatus: normalizeEmploymentStatus(emp.employmentStatus),
      };
      resignedMasterByNik.set(nik, normalizedEmp);
      if (!canonicalEmployeeByNik.has(nik)) {
        canonicalEmployeeByNik.set(nik, normalizedEmp);
      }
    }
  }

  // Collect all observed identities from monthly reports
  const observedByNik = new Map<string, ObservedIdentity>();
  for (const report of sortedReports) {
    for (const p of report.payrollRecords) {
      const nik = resolveCanonicalNik(p.employeeId, nikAliases);
      const existing = observedByNik.get(nik);
      const acc = normalizeAccountNumber(p.accountNumber);
      if (!existing) {
        observedByNik.set(nik, {
          nik,
          name: p.name,
          department: p.department,
          accountNumber: acc,
          source: 'PAYROLL',
        });
      } else if (!existing.accountNumber && acc) {
        existing.accountNumber = acc;
      }
    }
    for (const a of report.attendanceRecords) {
      const nik = resolveCanonicalNik(a.nik, nikAliases);
      if (!observedByNik.has(nik)) {
        observedByNik.set(nik, {
          nik,
          name: a.name,
          department: a.department,
          accountNumber: '',
          source: 'ABSENSI',
        });
      }
    }
  }

  const conflicts: IdentityConflict[] = [];
  const conflictPairSeen = new Set<string>();
  const unregisteredNiks = new Set<string>();
  const staleResignedNiks = new Set<string>();

  // 1. Tier 2 (Exact Bank Account Tie-Breaker) & Tier 3 (Fuzzy Name >= 0.88 same dept)
  observedByNik.forEach((obs) => {
    // Tier 1: Exact NIK match in master active or resigned
    if (canonicalEmployeeByNik.has(obs.nik)) {
      return;
    }

    // Tier 2: Exact Bank Account Tie-Breaker
    if (obs.accountNumber && obs.accountNumber.length >= 6) {
      const matchedByAcc = accountToMasterNik.get(obs.accountNumber);
      if (matchedByAcc && matchedByAcc.employeeCode !== obs.nik) {
        const pairKey = [matchedByAcc.employeeCode, obs.nik].sort().join('::');
        if (!conflictPairSeen.has(pairKey)) {
          conflictPairSeen.add(pairKey);
          conflicts.push({
            id: `CONF-ACC-${pairKey}`,
            conflictType: 'NIK_CONFLICT_SAME_ACCOUNT',
            severity: 'KRITIS',
            canonicalNik: matchedByAcc.employeeCode,
            secondaryNik: obs.nik,
            canonicalName: matchedByAcc.name,
            secondaryName: obs.name,
            department: matchedByAcc.department || obs.department,
            accountNumberMasked: maskAccountNumber(obs.accountNumber),
            similarityScore: computeNameSimilarity(matchedByAcc.name, obs.name),
            explanation: `Nomor rekening identik (${maskAccountNumber(obs.accountNumber)}) terdeteksi pada NIK ${matchedByAcc.employeeCode} (Master) dan NIK ${obs.nik} (${obs.source}). Indikasi salah ketik atau penerbitan ulang NIK.`,
            resolved: false,
          });
        }
        return;
      }
    }

    // Tier 3: Fuzzy Name Match (>= 0.88 within same department) with anti-false-merge safeguard
    const resolvedObsDept = resolveDepartmentSSoT(obs.department, undefined, canonicalDepartments);
    let bestFuzzyMatch: { emp: MasterEmployee; score: number } | null = null;
    for (const emp of activeMasterByNik.values()) {
      const sameDept =
        emp.department.toLowerCase().trim() === resolvedObsDept.toLowerCase().trim() ||
        resolvedObsDept === UNREGISTERED_DB_LABEL;
      if (!sameDept) continue;

      // Anti-false-merge guard: If BOTH have distinct bank accounts, NEVER merge even if names are identical (e.g. two different "Martini")
      const empAcc = normalizeAccountNumber(emp.accountNumber);
      if (empAcc.length >= 6 && obs.accountNumber.length >= 6 && empAcc !== obs.accountNumber) {
        continue;
      }

      const score = computeNameSimilarity(emp.name, obs.name);
      // Avoid merging identical common single-word names if accounts are missing unless similarity is spelling variant or multi-word
      const normA = normalizeNameForMatch(emp.name);
      const normB = normalizeNameForMatch(obs.name);
      const isSingleWordIdentical = normA === normB && !normA.includes(' ');
      if (isSingleWordIdentical && (!empAcc || !obs.accountNumber)) {
        continue;
      }

      if (score >= 0.88 && (!bestFuzzyMatch || score > bestFuzzyMatch.score)) {
        bestFuzzyMatch = { emp, score };
      }
    }

    if (bestFuzzyMatch) {
      const pairKey = [bestFuzzyMatch.emp.employeeCode, obs.nik].sort().join('::');
      if (!conflictPairSeen.has(pairKey)) {
        conflictPairSeen.add(pairKey);
        conflicts.push({
          id: `CONF-FUZZY-${pairKey}`,
          conflictType: 'FUZZY_NAME_MATCH',
          severity: 'PERINGATAN',
          canonicalNik: bestFuzzyMatch.emp.employeeCode,
          secondaryNik: obs.nik,
          canonicalName: bestFuzzyMatch.emp.name,
          secondaryName: obs.name,
          department: bestFuzzyMatch.emp.department,
          accountNumberMasked: maskAccountNumber(obs.accountNumber || bestFuzzyMatch.emp.accountNumber),
          similarityScore: bestFuzzyMatch.score,
          explanation: `Kemiripan nama ${(bestFuzzyMatch.score * 100).toFixed(0)}% di departemen ${bestFuzzyMatch.emp.department}: "${bestFuzzyMatch.emp.name}" (${bestFuzzyMatch.emp.employeeCode}) vs "${obs.name}" (${obs.nik}).`,
          resolved: false,
        });
      }
      return;
    }

    // Otherwise: Unregistered worker present in Payroll/Absensi but missing from DATA KARYAWAN
    unregisteredNiks.add(obs.nik);
    conflicts.push({
      id: `CONF-UNREG-${obs.nik}`,
      conflictType: 'UNREGISTERED_WORKER',
      severity: 'PERINGATAN',
      canonicalNik: obs.nik,
      secondaryNik: obs.nik,
      canonicalName: obs.name,
      secondaryName: obs.name,
      department: resolvedObsDept,
      accountNumberMasked: maskAccountNumber(obs.accountNumber),
      similarityScore: 0,
      explanation: `Karyawan tercatat di ${obs.source} (${obs.nik} - ${obs.name}) namun belum ditemukan pada sheet DATA KARYAWAN Master.`,
      resolved: false,
    });
  });

  // 2. Also detect cross-payroll NIK conflicts sharing exact account number among payroll rows
  const payrollByAcc = new Map<string, ObservedIdentity>();
  observedByNik.forEach((obs) => {
    if (!obs.accountNumber || obs.accountNumber.length < 6) return;
    const prev = payrollByAcc.get(obs.accountNumber);
    if (prev && prev.nik !== obs.nik) {
      const pairKey = [prev.nik, obs.nik].sort().join('::');
      if (!conflictPairSeen.has(pairKey)) {
        conflictPairSeen.add(pairKey);
        conflicts.push({
          id: `CONF-PAYACC-${pairKey}`,
          conflictType: 'NIK_CONFLICT_SAME_ACCOUNT',
          severity: 'KRITIS',
          canonicalNik: prev.nik,
          secondaryNik: obs.nik,
          canonicalName: prev.name,
          secondaryName: obs.name,
          department: prev.department || obs.department,
          accountNumberMasked: maskAccountNumber(obs.accountNumber),
          similarityScore: computeNameSimilarity(prev.name, obs.name),
          explanation: `Dua NIK berbeda (${prev.nik} & ${obs.nik}) memakai rekening bank yang sama (${maskAccountNumber(obs.accountNumber)}) di laporan bulanan.`,
          resolved: false,
        });
      }
    } else {
      payrollByAcc.set(obs.accountNumber, obs);
    }
  });

  // 3. Stale Resigned: employees listed in monthly RESIGN or Master RESIGNED but still in Active DATA KARYAWAN
  const allResignedNiks = new Map<string, { name: string; dept: string; date: string | null; source: string }>();
  if (masterDb) {
    for (const r of masterDb.resignedEmployees) {
      const nik = resolveCanonicalNik(r.employeeCode, nikAliases);
      allResignedNiks.set(nik, {
        name: r.name,
        dept: r.department,
        date: r.lastDate,
        source: 'Sheet RESIGNED Master',
      });
    }
  }
  for (const rep of sortedReports) {
    for (const r of rep.resignRecords) {
      const nik = resolveCanonicalNik(r.nik, nikAliases);
      allResignedNiks.set(nik, {
        name: r.name,
        dept: r.department,
        date: r.exitDate,
        source: `Sheet RESIGN (${rep.periodLabel})`,
      });
    }
  }

  allResignedNiks.forEach((resInfo, nik) => {
    const activeEmp = activeMasterByNik.get(nik);
    if (activeEmp) {
      staleResignedNiks.add(nik);
      conflicts.push({
        id: `CONF-STALE-${nik}`,
        conflictType: 'STALE_RESIGNED',
        severity: 'KRITIS',
        canonicalNik: nik,
        secondaryNik: nik,
        canonicalName: activeEmp.name,
        secondaryName: resInfo.name,
        department: activeEmp.department,
        accountNumberMasked: maskAccountNumber(activeEmp.accountNumber),
        similarityScore: 1,
        explanation: `Tercatat keluar pada ${resInfo.source}${resInfo.date ? ` (${resInfo.date})` : ''}, namun masih berstatus aktif di sheet DATA KARYAWAN.`,
        resolved: false,
      });
    }
  });

  // 4. Match Borongan workers to Master DB via normalized/fuzzy name matching
  let boronganMatchedCount = 0;
  let boronganTotalWorkers = 0;
  const masterList = Array.from(canonicalEmployeeByNik.values());
  const seenBoronganNames = new Set<string>();

  for (const report of sortedReports) {
    const allBorongan = [...report.boronganProduksi, ...report.boronganMpc];
    for (const b of allBorongan) {
      let bestNik: string | null = null;
      let bestSim = 0;
      for (const emp of masterList) {
        const sim = computeNameSimilarity(emp.name, b.workerName);
        if (sim >= 0.85 && sim > bestSim) {
          bestSim = sim;
          bestNik = emp.employeeCode;
        }
      }
      b.matchedNik = bestNik;
      const key = `${b.unit}::${b.workerName.toLowerCase()}`;
      if (!seenBoronganNames.has(key)) {
        seenBoronganNames.add(key);
        boronganTotalWorkers++;
        if (bestNik) boronganMatchedCount++;
      }
    }
  }

  // 5. 3-Signal Monthly In/Out & Turnover Engine
  const movements: MovementEvent[] = [];
  const movementKeys = new Set<string>();
  const periodLabelByKey = new Map<string, string>();
  for (const rep of sortedReports) {
    periodLabelByKey.set(rep.periodKey, rep.periodLabel);
  }

  const addMovement = (ev: MovementEvent) => {
    const dedupeKey = `${ev.periodKey}::${ev.nik}::${ev.type}`;
    if (movementKeys.has(dedupeKey)) return;
    movementKeys.add(dedupeKey);
    movements.push(ev);
  };

  // Signal A: Join dates from Master DB matching uploaded reporting period months
  if (masterDb && sortedReports.length > 0) {
    const validPeriods = new Set(sortedReports.map((r) => r.periodKey));
    const allMaster = [...masterDb.activeEmployees, ...masterDb.resignedEmployees];
    for (const emp of allMaster) {
      if (!emp.joinDate) continue;
      const joinPeriodKey = emp.joinDate.slice(0, 7);
      if (validPeriods.has(joinPeriodKey)) {
        const nik = resolveCanonicalNik(emp.employeeCode, nikAliases);
        addMovement({
          periodKey: joinPeriodKey,
          periodLabel: periodLabelByKey.get(joinPeriodKey) || joinPeriodKey,
          nik,
          name: emp.name,
          department: emp.department,
          jobPosition: emp.jobPosition,
          type: 'JOIN',
          signalSource: 'MASTER_DB',
          tenureMonths: 0,
          eventDate: emp.joinDate,
          reason: `Rekrutmen Baru (${emp.employmentStatus})`,
        });
      }
    }
  }

  // Signal B: Explicit RESIGN tabs in monthly reports + RESIGNED sheet in Master DB
  for (const rep of sortedReports) {
    for (const r of rep.resignRecords) {
      const nik = resolveCanonicalNik(r.nik, nikAliases);
      const emp = canonicalEmployeeByNik.get(nik);
      const joinDate = r.joinDate || emp?.joinDate || null;
      const exitDate = r.exitDate || `${rep.periodKey}-20`;
      addMovement({
        periodKey: rep.periodKey,
        periodLabel: rep.periodLabel,
        nik,
        name: emp?.name || r.name,
        department: resolveDepartmentSSoT(r.department, emp, canonicalDepartments),
        jobPosition: emp?.jobPosition || r.jobPosition || 'Operator',
        type: 'EXIT',
        signalSource: 'RESIGN_SHEET',
        exitCategory: classifyExitReason(r.status),
        tenureMonths: monthsBetweenIso(joinDate, exitDate),
        eventDate: exitDate,
        reason: r.status || 'Mengundurkan Diri',
      });
    }
  }

  if (masterDb && sortedReports.length > 0) {
    const validPeriods = new Set(sortedReports.map((r) => r.periodKey));
    for (const emp of masterDb.resignedEmployees) {
      if (!emp.lastDate) continue;
      const exitPeriodKey = emp.lastDate.slice(0, 7);
      if (validPeriods.has(exitPeriodKey)) {
        const nik = resolveCanonicalNik(emp.employeeCode, nikAliases);
        const masterEmp = canonicalEmployeeByNik.get(nik) ?? emp;
        addMovement({
          periodKey: exitPeriodKey,
          periodLabel: periodLabelByKey.get(exitPeriodKey) || exitPeriodKey,
          nik,
          name: masterEmp.name,
          department: resolveDepartmentSSoT(masterEmp.department, masterEmp, canonicalDepartments),
          jobPosition: masterEmp.jobPosition,
          type: 'EXIT',
          signalSource: 'RESIGN_SHEET',
          exitCategory: classifyExitReason(emp.exitReason || 'Mengundurkan Diri'),
          tenureMonths: monthsBetweenIso(emp.joinDate, emp.lastDate),
          eventDate: emp.lastDate,
          reason: emp.exitReason || 'Mengundurkan Diri',
        });
      }
    }
  }

  // Signal C: Month-over-Month Cohort Presence Diffing across uploaded Salary Reports
  const cohortByPeriod: Array<{
    periodKey: string;
    periodLabel: string;
    members: Map<string, { name: string; department: string; jobPosition: string }>;
  }> = sortedReports.map((rep) => {
    const members = new Map<string, { name: string; department: string; jobPosition: string }>();
    for (const p of rep.payrollRecords) {
      const nik = resolveCanonicalNik(p.employeeId, nikAliases);
      members.set(nik, { name: p.name, department: p.department, jobPosition: p.jobPosition });
    }
    for (const a of rep.attendanceRecords) {
      const nik = resolveCanonicalNik(a.nik, nikAliases);
      if (!members.has(nik)) {
        members.set(nik, { name: a.name, department: a.department, jobPosition: 'Operator' });
      }
    }
    return { periodKey: rep.periodKey, periodLabel: rep.periodLabel, members };
  });

  for (let i = 1; i < cohortByPeriod.length; i++) {
    const prev = cohortByPeriod[i - 1];
    const curr = cohortByPeriod[i];

    // Absent in T-1 -> Appears in T = Detected Join
    curr.members.forEach((info, nik) => {
      if (!prev.members.has(nik)) {
        const masterEmp = canonicalEmployeeByNik.get(nik);
        addMovement({
          periodKey: curr.periodKey,
          periodLabel: curr.periodLabel,
          nik,
          name: masterEmp?.name || info.name,
          department: resolveDepartmentSSoT(info.department, masterEmp, canonicalDepartments),
          jobPosition: masterEmp?.jobPosition || info.jobPosition,
          type: 'JOIN',
          signalSource: 'COHORT_DIFF',
          tenureMonths: 0,
          eventDate: masterEmp?.joinDate || `${curr.periodKey}-01`,
          reason: 'Terdeteksi Masuk (Cohort Diff T-1 ke T)',
        });
      }
    });

    // Present in T-1 -> Disappears in T = Detected Exit in T
    prev.members.forEach((info, nik) => {
      if (!curr.members.has(nik)) {
        const masterEmp = canonicalEmployeeByNik.get(nik);
        addMovement({
          periodKey: curr.periodKey,
          periodLabel: curr.periodLabel,
          nik,
          name: masterEmp?.name || info.name,
          department: resolveDepartmentSSoT(info.department, masterEmp, canonicalDepartments),
          jobPosition: masterEmp?.jobPosition || info.jobPosition,
          type: 'EXIT',
          signalSource: 'COHORT_DIFF',
          exitCategory: 'DETECTED_EXIT',
          tenureMonths: monthsBetweenIso(masterEmp?.joinDate || null, `${curr.periodKey}-01`),
          eventDate: `${curr.periodKey}-01`,
          reason: 'Terdeteksi Keluar (Tidak Muncul pada Laporan Bulan Berikutnya)',
        });
      }
    });
  }

  movements.sort((a, b) => a.periodKey.localeCompare(b.periodKey));

  return {
    conflicts,
    movements,
    canonicalEmployeeByNik,
    boronganMatchedCount,
    boronganTotalWorkers,
    unregisteredNiks,
    staleResignedNiks,
  };
}
