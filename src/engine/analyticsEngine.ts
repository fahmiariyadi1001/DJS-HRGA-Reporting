import type {
  AnalyticsSnapshot,
  BradfordWatchItem,
  EmploymentStatus,
  GlobalFilterState,
  JobClassification,
  MasterDatabaseDataset,
  MasterEmployee,
  MonthlyAggregatePoint,
  MonthlyReportDataset,
  NikAliasMap,
  WhatIfInputs,
  WhatIfResult,
} from '../types/hrga';
import {
  CANONICAL_STATUS_ORDER,
  extractMasterCatalogs,
  MONTH_SHORT_ID,
  normalizeEmploymentStatus,
  normalizeMasterDepartment,
  parseShiftGroup,
  resolveDepartmentSSoT,
  resolveEmploymentStatusSSoT,
  UNREGISTERED_DB_LABEL,
} from '../parsers/schemaDetector';
import { reconcileWorkforceData, resolveCanonicalNik } from './reconciliationEngine';

export function computeBradfordScore(spells: number, totalAbsentDays: number): number {
  if (spells <= 0 || totalAbsentDays <= 0) return 0;
  return Math.round(spells * spells * totalAbsentDays);
}

export function classifyBradfordRisk(score: number, alpaDays: number): BradfordWatchItem['riskLevel'] {
  if (score >= 450 || alpaDays >= 5) return 'KRITIS';
  if (score >= 200 || alpaDays >= 3) return 'TINGGI';
  if (score >= 80 || alpaDays >= 1) return 'SEDANG';
  return 'NORMAL';
}

export function classifyPkwtUrgency(
  deadlineDays: number | null
): 'LEWAT JATUH TEMPO' | 'KRITIS <= 30 HARI' | 'WARNING 31-60 HARI' | 'AMAN > 60 HARI' | 'TANPA TANGGAL' {
  if (deadlineDays === null || !Number.isFinite(deadlineDays)) return 'TANPA TANGGAL';
  if (deadlineDays < 0) return 'LEWAT JATUH TEMPO';
  if (deadlineDays <= 30) return 'KRITIS <= 30 HARI';
  if (deadlineDays <= 60) return 'WARNING 31-60 HARI';
  return 'AMAN > 60 HARI';
}

function matchesSearch(searchQuery: string, ...fields: Array<string | undefined | null>): boolean {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => (f || '').toLowerCase().includes(q));
}

export function computeAnalyticsSnapshot(
  masterDb: MasterDatabaseDataset | null,
  monthlyReports: MonthlyReportDataset[],
  nikAliases: NikAliasMap,
  filters: GlobalFilterState
): AnalyticsSnapshot {
  const sortedReports = [...monthlyReports].sort((a, b) => a.periodKey.localeCompare(b.periodKey));
  const recon = reconcileWorkforceData(masterDb, sortedReports, nikAliases);

  const getMasterEmp = (rawNik: string): MasterEmployee | undefined => {
    const nik = resolveCanonicalNik(rawNik, nikAliases);
    return recon.canonicalEmployeeByNik.get(nik);
  };

  const { departments: canonicalDepartments, statuses: canonicalStatuses } = extractMasterCatalogs(masterDb);

  const resolveDept = (rawDept: string, masterEmp?: MasterEmployee): string =>
    resolveDepartmentSSoT(rawDept, masterEmp, canonicalDepartments);

  const resolveStatus = (rawStatus: string, masterEmp?: MasterEmployee): EmploymentStatus =>
    resolveEmploymentStatusSSoT(rawStatus, masterEmp, canonicalStatuses);

  // Track whether any unmatched record falls into "Belum Terdaftar di DB" and collect fallback catalogs if no Master DB
  const fallbackDeptSet = new Set<string>();
  const fallbackStatusSet = new Set<EmploymentStatus>();
  const classSet = new Set<JobClassification>();
  let hasUnregisteredDept = false;
  let hasUnregisteredStatus = false;

  const trackCatalogs = (dept: string, cls: JobClassification, status: EmploymentStatus) => {
    classSet.add(cls);
    if (dept === UNREGISTERED_DB_LABEL) hasUnregisteredDept = true;
    else if (canonicalDepartments.size === 0) fallbackDeptSet.add(dept);
    if (status === UNREGISTERED_DB_LABEL) hasUnregisteredStatus = true;
    else if (canonicalStatuses.size === 0) fallbackStatusSet.add(status);
  };

  if (masterDb) {
    for (const e of [...masterDb.activeEmployees, ...masterDb.resignedEmployees]) {
      const d = normalizeMasterDepartment(e.department) || UNREGISTERED_DB_LABEL;
      const s = normalizeEmploymentStatus(e.employmentStatus);
      trackCatalogs(d, e.jobClassification, s);
    }
  }

  for (const r of sortedReports) {
    for (const p of r.payrollRecords) {
      const m = getMasterEmp(p.employeeId);
      const dept = resolveDept(p.department, m);
      const cls = m?.jobClassification && m.jobClassification !== 'LAINNYA' ? m.jobClassification : p.jobClassification;
      const st = resolveStatus(p.employmentStatus, m);
      trackCatalogs(dept, cls, st);
    }
    for (const a of r.attendanceRecords) {
      const m = getMasterEmp(a.nik);
      const dept = resolveDept(a.department, m);
      const cls = m?.jobClassification && m.jobClassification !== 'LAINNYA' ? m.jobClassification : a.kategori;
      const st = resolveStatus(a.status, m);
      trackCatalogs(dept, cls, st);
    }
    for (const o of r.overtimeRecords) {
      const m = getMasterEmp(o.nik);
      const dept = resolveDept(o.department, m);
      const cls = m?.jobClassification || 'DIRECT LABOUR';
      const st = resolveStatus(o.status, m);
      trackCatalogs(dept, cls, st);
    }
  }

  const filterEmployeeRow = (
    nik: string,
    name: string,
    dept: string,
    classification: JobClassification,
    status: EmploymentStatus
  ): boolean => {
    if (filters.department !== 'ALL' && dept !== filters.department) return false;
    if (filters.classification !== 'ALL' && classification !== filters.classification) return false;
    if (filters.employmentStatus !== 'ALL' && status !== filters.employmentStatus) return false;
    if (!matchesSearch(filters.searchQuery, nik, name, dept)) return false;
    return true;
  };

  const activeReports =
    filters.periodKey === 'ALL'
      ? sortedReports
      : sortedReports.filter((r) => r.periodKey === filters.periodKey);

  // Filtered Master Active Employees (with normalized canonical department & status)
  const allActiveMaster = (masterDb?.activeEmployees ?? []).map((e) => ({
    ...e,
    employeeCode: resolveCanonicalNik(e.employeeCode, nikAliases),
    department: normalizeMasterDepartment(e.department) || UNREGISTERED_DB_LABEL,
    employmentStatus: normalizeEmploymentStatus(e.employmentStatus),
  }));

  const filteredMasterActive = allActiveMaster.filter((e) =>
    filterEmployeeRow(e.employeeCode, e.name, e.department, e.jobClassification, e.employmentStatus)
  );

  // Reconcile each monthly report's rows to Master DB SSoT BEFORE filtering & aggregation
  const reconcilePayrollRow = (p: MonthlyReportDataset['payrollRecords'][number]) => {
    const m = getMasterEmp(p.employeeId);
    return {
      ...p,
      department: resolveDept(p.department, m),
      jobClassification:
        m?.jobClassification && m.jobClassification !== 'LAINNYA' ? m.jobClassification : p.jobClassification,
      employmentStatus: resolveStatus(p.employmentStatus, m),
    };
  };

  const reconcileAttendanceRow = (a: MonthlyReportDataset['attendanceRecords'][number]) => {
    const m = getMasterEmp(a.nik);
    return {
      ...a,
      department: resolveDept(a.department, m),
      kategori: m?.jobClassification && m.jobClassification !== 'LAINNYA' ? m.jobClassification : a.kategori,
      status: resolveStatus(a.status, m),
    };
  };

  const reconcileOvertimeRow = (o: MonthlyReportDataset['overtimeRecords'][number]) => {
    const m = getMasterEmp(o.nik);
    return {
      ...o,
      department: resolveDept(o.department, m),
      status: resolveStatus(o.status, m),
    };
  };

  let overtimeReconciledCount = 0;

  // Build per-month 2-way reconciled payroll records (alias-aware fallback from LEMBUR when PAYROLL overtimePay == 0)
  const reconciledReports = activeReports.map((rep) => {
    const otFiltered = rep.overtimeRecords
      .map(reconcileOvertimeRow)
      .filter((o) => {
        const m = getMasterEmp(o.nik);
        const cls = m?.jobClassification || 'DIRECT LABOUR';
        return filterEmployeeRow(resolveCanonicalNik(o.nik, nikAliases), o.name, o.department, cls, o.status);
      });

    const lemburByCanonNik = new Map<string, { upahLembur: number; paidHours: number }>();
    const lemburByName = new Map<string, { upahLembur: number; paidHours: number }>();
    for (const o of otFiltered) {
      const cNik = resolveCanonicalNik(o.nik, nikAliases);
      if (cNik && !cNik.startsWith('NONIK-')) {
        const cur = lemburByCanonNik.get(cNik) ?? { upahLembur: 0, paidHours: 0 };
        cur.upahLembur += o.upahLembur;
        cur.paidHours += o.paidHours;
        lemburByCanonNik.set(cNik, cur);
      }
      const normName = o.name.trim().toLowerCase();
      if (normName) {
        const cur = lemburByName.get(normName) ?? { upahLembur: 0, paidHours: 0 };
        cur.upahLembur += o.upahLembur;
        cur.paidHours += o.paidHours;
        lemburByName.set(normName, cur);
      }
    }

    const payrollFiltered = rep.payrollRecords
      .map(reconcilePayrollRow)
      .filter((p) =>
        filterEmployeeRow(
          resolveCanonicalNik(p.employeeId, nikAliases),
          p.name,
          p.department,
          p.jobClassification,
          p.employmentStatus
        )
      )
      .map((p) => {
        if (rep.isCorrectionImport) return p;
        const cNik = resolveCanonicalNik(p.employeeId, nikAliases);
        const match =
          (cNik && !cNik.startsWith('NONIK-') ? lemburByCanonNik.get(cNik) : undefined) ||
          lemburByName.get(p.name.trim().toLowerCase());
        if (!match) return p;

        let nextOtPay = p.overtimePay;
        let nextOtDur = p.overtimeDuration;
        let reconciled = false;

        if (p.sourceType === 'HR_CALCULATED' && nextOtPay <= 0 && match.upahLembur > 0) {
          nextOtPay = Math.round(match.upahLembur);
          reconciled = true;
        }
        if (nextOtDur <= 0 && match.paidHours > 0) {
          nextOtDur = Number(match.paidHours.toFixed(1));
          reconciled = true;
        }
        if (reconciled) {
          overtimeReconciledCount++;
          return { ...p, overtimePay: nextOtPay, overtimeDuration: nextOtDur };
        }
        return p;
      });

    const attFiltered = rep.attendanceRecords
      .map(reconcileAttendanceRow)
      .filter((a) =>
        filterEmployeeRow(resolveCanonicalNik(a.nik, nikAliases), a.name, a.department, a.kategori, a.status)
      );

    return { rep, payrollFiltered, attFiltered, otFiltered };
  });

  // Monthly Series Computation
  const monthlySeries: MonthlyAggregatePoint[] = reconciledReports.map(
    ({ rep, payrollFiltered, attFiltered, otFiltered }) => {
      const hrRows = payrollFiltered.filter((p) => p.sourceType === 'HR_CALCULATED');
      const fatRows = payrollFiltered.filter((p) => p.sourceType === 'FAT_CALCULATED');

      const payrollNikSet = new Set(payrollFiltered.map((p) => resolveCanonicalNik(p.employeeId, nikAliases)));
      const officeNonPlantCount = filteredMasterActive.filter((e) => !payrollNikSet.has(e.employeeCode)).length;
      const activeHeadcount =
        payrollNikSet.size > 0
          ? payrollNikSet.size + (filters.classification === 'DIRECT LABOUR' ? 0 : officeNonPlantCount)
          : filteredMasterActive.length;

      const periodMovements = recon.movements.filter((mv) => {
        if (mv.periodKey !== rep.periodKey) return false;
        const m = getMasterEmp(mv.nik);
        return filterEmployeeRow(
          mv.nik,
          mv.name,
          resolveDept(mv.department, m),
          m?.jobClassification || 'DIRECT LABOUR',
          resolveStatus('', m)
        );
      });

      const joins = periodMovements.filter((m) => m.type === 'JOIN').length;
      const exits = periodMovements.filter((m) => m.type === 'EXIT').length;
      const turnoverRatePct = activeHeadcount > 0 ? Number(((exits / activeHeadcount) * 100).toFixed(2)) : 0;

      const attendancePct =
        attFiltered.length > 0
          ? Number((attFiltered.reduce((s, a) => s + a.attendancePct, 0) / attFiltered.length).toFixed(2))
          : 0;
      const alpaDays = attFiltered.reduce((s, a) => s + a.aDays, 0);
      const kkIncidents = attFiltered.reduce((s, a) => s + a.kkDays, 0);

      const basicSalary = hrRows.reduce((s, p) => s + p.basicSalary, 0);
      const insentif = hrRows.reduce((s, p) => s + p.insentif, 0);

      const hrNikSet = new Set(hrRows.map((p) => resolveCanonicalNik(p.employeeId, nikAliases)));
      const hrNameSet = new Set(hrRows.map((p) => p.name.trim().toLowerCase()));
      const payrollOtPay = hrRows.reduce((s, p) => s + p.overtimePay, 0);
      const unmatchedLemburPay = rep.isCorrectionImport
        ? 0
        : otFiltered
            .filter((o) => {
              const cNik = resolveCanonicalNik(o.nik, nikAliases);
              return !hrNikSet.has(cNik) && !hrNameSet.has(o.name.trim().toLowerCase());
            })
            .reduce((s, o) => s + o.upahLembur, 0);
      const overtimePay = Math.round(payrollOtPay + unmatchedLemburPay);

      const revisiPay = hrRows.reduce((s, p) => s + p.revisiPay, 0);
      const companyBpjsTotal = hrRows.reduce(
        (s, p) => s + p.bpjsKesPerusahaan + p.jhtPerusahaan + p.jkkPerusahaan + p.jkmPerusahaan,
        0
      );
      const grossPayroll = hrRows.reduce((s, p) => s + p.grossSalary, 0);
      const takeHomePay = hrRows.reduce((s, p) => s + p.takeHomePay, 0);
      const potonganBarangHilang = hrRows.reduce((s, p) => s + p.potonganBarangHilang, 0);
      const potonganKehadiran = hrRows.reduce((s, p) => s + p.potonganKehadiran, 0);

      const allPayrollNikSet = new Set(payrollFiltered.map((p) => resolveCanonicalNik(p.employeeId, nikAliases)));
      const allPayrollNameSet = new Set(payrollFiltered.map((p) => p.name.trim().toLowerCase()));
      const payrollHoursPaid = payrollFiltered.reduce((s, p) => s + p.overtimeDuration, 0);
      const unmatchedLemburHours = rep.isCorrectionImport
        ? 0
        : otFiltered
            .filter((o) => {
              const cNik = resolveCanonicalNik(o.nik, nikAliases);
              return !allPayrollNikSet.has(cNik) && !allPayrollNameSet.has(o.name.trim().toLowerCase());
            })
            .reduce((s, o) => s + o.paidHours, 0);
      const overtimeHoursPaid = Number((payrollHoursPaid + unmatchedLemburHours).toFixed(1));
      const overtimeHoursActual = Number(otFiltered.reduce((s, o) => s + o.hoursWithoutBreak, 0).toFixed(1));

      const boronganTotal =
        filters.employmentStatus !== 'ALL' && filters.employmentStatus !== 'BORONGAN'
          ? 0
          : [...rep.boronganProduksi, ...rep.boronganMpc]
              .filter((b) => {
                const m = b.matchedNik ? getMasterEmp(b.matchedNik) : undefined;
                const bDept = resolveDept(b.unit, m);
                if (filters.department !== 'ALL' && bDept !== filters.department) return false;
                return true;
              })
              .reduce((s, b) => s + b.totalAmount, 0);

      return {
        periodKey: rep.periodKey,
        periodLabel: rep.periodLabel,
        shortLabel: `${MONTH_SHORT_ID[(rep.month - 1) % 12]} ${String(rep.year).slice(-2)}`,
        activeHeadcount,
        hrPayrollCount: hrRows.length,
        fatPayrollCount: fatRows.length,
        officeNonPlantCount,
        joins,
        exits,
        turnoverRatePct,
        attendancePct,
        alpaDays,
        kkIncidents,
        basicSalary,
        insentif,
        overtimePay,
        revisiPay,
        companyBpjsTotal,
        grossPayroll,
        takeHomePay,
        potonganBarangHilang,
        potonganKehadiran,
        overtimeHoursPaid,
        overtimeHoursActual,
        boronganTotal,
        overallCostVariance: rep.overallCost.varianceTotal,
      };
    }
  );

  // Aggregate filtered & SSoT-reconciled HR Payroll, Attendance, Overtime, Revision, Borongan across selected periods
  const allFilteredPayroll = reconciledReports.flatMap((r) => r.payrollFiltered);
  const hrPayrollOnly = allFilteredPayroll.filter((p) => p.sourceType === 'HR_CALCULATED');

  const allFilteredAttendance = reconciledReports.flatMap((r) => r.attFiltered);

  const allFilteredOvertime = reconciledReports.flatMap((r) => r.otFiltered);

  const allFilteredRevisions = activeReports.flatMap((rep) =>
    rep.revisionRecords.filter((rv) => {
      const m = getMasterEmp(rv.employeeId);
      return filterEmployeeRow(
        resolveCanonicalNik(rv.employeeId, nikAliases),
        rv.name,
        resolveDept('', m),
        m?.jobClassification || 'DIRECT LABOUR',
        resolveStatus('', m)
      );
    })
  );

  const filteredMovements = recon.movements
    .map((mv) => {
      const m = getMasterEmp(mv.nik);
      return {
        ...mv,
        department: resolveDept(mv.department, m),
      };
    })
    .filter((mv) => {
      if (filters.periodKey !== 'ALL' && mv.periodKey !== filters.periodKey) return false;
      const m = getMasterEmp(mv.nik);
      return filterEmployeeRow(
        mv.nik,
        mv.name,
        mv.department,
        m?.jobClassification || 'DIRECT LABOUR',
        resolveStatus('', m)
      );
    });

  // Executive KPIs
  const lastMonth = monthlySeries[monthlySeries.length - 1];
  const prevMonth = monthlySeries.length >= 2 ? monthlySeries[monthlySeries.length - 2] : null;

  const activeHeadcountEnd = lastMonth ? lastMonth.activeHeadcount : filteredMasterActive.length;
  const hrPayrollHeadcount = lastMonth ? lastMonth.hrPayrollCount : 0;
  const fatPayrollHeadcount = lastMonth ? lastMonth.fatPayrollCount : 0;
  const officeNonPlantHeadcount = lastMonth ? lastMonth.officeNonPlantCount : 0;

  const avgMonthlyHeadcount =
    monthlySeries.length > 0
      ? monthlySeries.reduce((s, m) => s + m.activeHeadcount, 0) / monthlySeries.length
      : Math.max(1, filteredMasterActive.length);

  const totalJoins = filteredMovements.filter((m) => m.type === 'JOIN').length;
  const exitEvents = filteredMovements.filter((m) => m.type === 'EXIT');
  const totalExits = exitEvents.length;
  const voluntaryExits = exitEvents.filter((m) => m.exitCategory === 'VOLUNTARY').length;
  const involuntaryExits = totalExits - voluntaryExits;

  const monthsCount = Math.max(1, activeReports.length);
  const annualizedTurnoverRate =
    avgMonthlyHeadcount > 0
      ? Number(((totalExits / avgMonthlyHeadcount) * (12 / monthsCount) * 100).toFixed(2))
      : 0;

  const earlyExits = exitEvents.filter((e) => e.tenureMonths !== null && e.tenureMonths < 12).length;
  const earlyAttritionRate = totalExits > 0 ? Number(((earlyExits / totalExits) * 100).toFixed(1)) : 0;
  const retentionRate = Number(Math.max(0, 100 - annualizedTurnoverRate).toFixed(2));

  const avgAttendancePct =
    allFilteredAttendance.length > 0
      ? Number((allFilteredAttendance.reduce((s, a) => s + a.attendancePct, 0) / allFilteredAttendance.length).toFixed(2))
      : 0;

  const totalAlpaDays = allFilteredAttendance.reduce((s, a) => s + a.aDays, 0);
  const totalKkIncidents = allFilteredAttendance.reduce((s, a) => s + a.kkDays, 0);

  const totalOvertimeHoursPaid = Number(
    monthlySeries.reduce((s, m) => s + m.overtimeHoursPaid, 0).toFixed(1)
  );
  const totalOvertimeHoursActual = Number(
    allFilteredOvertime.reduce((s, o) => s + o.hoursWithoutBreak, 0).toFixed(1)
  );
  const totalOvertimeCost = Math.round(monthlySeries.reduce((s, m) => s + m.overtimePay, 0));

  const totalGrossPayroll = hrPayrollOnly.reduce((s, p) => s + p.grossSalary, 0);
  const totalTakeHomePay = hrPayrollOnly.reduce((s, p) => s + p.takeHomePay, 0);
  const bpjsKesCompany = hrPayrollOnly.reduce((s, p) => s + p.bpjsKesPerusahaan, 0);
  const jhtCompany = hrPayrollOnly.reduce((s, p) => s + p.jhtPerusahaan, 0);
  const jkkCompany = hrPayrollOnly.reduce((s, p) => s + p.jkkPerusahaan, 0);
  const jkmCompany = hrPayrollOnly.reduce((s, p) => s + p.jkmPerusahaan, 0);
  const totalStatutoryCompany = bpjsKesCompany + jhtCompany + jkkCompany + jkmCompany;
  const totalPotonganBarangHilang = hrPayrollOnly.reduce((s, p) => s + p.potonganBarangHilang, 0);

  // Average wage strictly excludes FAT_CALCULATED (uses hrPayrollOnly with positive basicSalary)
  const hrPositiveBasic = hrPayrollOnly.filter((p) => p.basicSalary > 0);
  const avgHrBasicSalary =
    hrPositiveBasic.length > 0
      ? Math.round(hrPositiveBasic.reduce((s, p) => s + p.basicSalary, 0) / hrPositiveBasic.length)
      : 0;
  const avgHrTakeHomePay =
    hrPositiveBasic.length > 0
      ? Math.round(hrPositiveBasic.reduce((s, p) => s + p.takeHomePay, 0) / hrPositiveBasic.length)
      : 0;

  const totalBoronganPayout = monthlySeries.reduce((s, m) => s + m.boronganTotal, 0);
  const totalRevisionAmount = allFilteredRevisions.reduce((s, r) => s + r.amount, 0);

  const pctDelta = (curr?: number, prev?: number): number | null => {
    if (curr === undefined || prev === undefined || prev === 0) return null;
    return Number((((curr - prev) / prev) * 100).toFixed(1));
  };

  // Department Breakdown (Direct / Indirect / OPEX + Completeness + Overtime + Payroll + Attendance)
  const deptMap = new Map<
    string,
    {
      direct: number;
      indirect: number;
      opex: number;
      lainnya: number;
      completenessSum: number;
      empCount: number;
      overtimeHoursPaid: number;
      overtimeCost: number;
      grossPayroll: number;
      attSum: number;
      attCount: number;
    }
  >();

  const ensureDept = (dept: string) => {
    if (!deptMap.has(dept)) {
      deptMap.set(dept, {
        direct: 0,
        indirect: 0,
        opex: 0,
        lainnya: 0,
        completenessSum: 0,
        empCount: 0,
        overtimeHoursPaid: 0,
        overtimeCost: 0,
        grossPayroll: 0,
        attSum: 0,
        attCount: 0,
      });
    }
    return deptMap.get(dept)!;
  };

  for (const e of filteredMasterActive) {
    const d = ensureDept(e.department);
    if (e.jobClassification === 'DIRECT LABOUR') d.direct++;
    else if (e.jobClassification === 'INDIRECT') d.indirect++;
    else if (e.jobClassification === 'OPEX') d.opex++;
    else d.lainnya++;
    d.completenessSum += e.completenessScore;
    d.empCount++;
  }
  for (const p of hrPayrollOnly) {
    ensureDept(p.department).grossPayroll += p.grossSalary;
  }
  for (const o of allFilteredOvertime) {
    const d = ensureDept(o.department);
    d.overtimeHoursPaid += o.paidHours;
    d.overtimeCost += o.upahLembur;
  }
  for (const a of allFilteredAttendance) {
    const d = ensureDept(a.department);
    d.attSum += a.attendancePct;
    d.attCount++;
  }

  const departmentBreakdown = Array.from(deptMap.entries())
    .map(([department, v]) => ({
      department,
      direct: v.direct,
      indirect: v.indirect,
      opex: v.opex,
      lainnya: v.lainnya,
      total: v.direct + v.indirect + v.opex + v.lainnya,
      completenessAvg: v.empCount > 0 ? Math.round(v.completenessSum / v.empCount) : 100,
      overtimeHoursPaid: Number(v.overtimeHoursPaid.toFixed(1)),
      overtimeCost: Math.round(v.overtimeCost),
      grossPayroll: Math.round(v.grossPayroll),
      attendancePct: v.attCount > 0 ? Number((v.attSum / v.attCount).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Employment Status Distribution & PTKP Profile
  const statusCounts = new Map<string, number>();
  const ptkpCounts = new Map<string, { kategori: string; count: number }>();
  for (const e of filteredMasterActive) {
    statusCounts.set(e.employmentStatus, (statusCounts.get(e.employmentStatus) ?? 0) + 1);
    const cur = ptkpCounts.get(e.statusPtkp) ?? { kategori: e.kategoriPph21, count: 0 };
    cur.count++;
    ptkpCounts.set(e.statusPtkp, cur);
  }
  const masterTotal = Math.max(1, filteredMasterActive.length);
  const statusDistribution = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      status,
      count,
      pct: Number(((count / masterTotal) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  const ptkpDistribution = Array.from(ptkpCounts.entries())
    .map(([ptkp, v]) => ({ ptkp, kategori: v.kategori, count: v.count }))
    .sort((a, b) => b.count - a.count);

  // Demographics: Age Pyramid, Gender, Religion, Domicile, Tenure
  const ageBuckets = ['18-24', '25-30', '31-35', '36-40', '41-45', '46-50', '>50'];
  const ageMap = new Map<string, { male: number; female: number; total: number }>();
  ageBuckets.forEach((b) => ageMap.set(b, { male: 0, female: 0, total: 0 }));

  const genderMap = new Map<string, number>();
  const religionMap = new Map<string, number>();
  const domicileMap = new Map<string, number>();
  const tenureBuckets = ['<1 Thn', '1-3 Thn', '3-5 Thn', '>5 Thn'];
  const tenureMap = new Map<string, number>();
  tenureBuckets.forEach((t) => tenureMap.set(t, 0));

  for (const e of filteredMasterActive) {
    const gLabel = e.gender === 'L' ? 'Laki-laki' : e.gender === 'P' ? 'Perempuan' : 'Tidak Tercatat';
    genderMap.set(gLabel, (genderMap.get(gLabel) ?? 0) + 1);
    religionMap.set(e.religion, (religionMap.get(e.religion) ?? 0) + 1);
    domicileMap.set(e.domicileCity, (domicileMap.get(e.domicileCity) ?? 0) + 1);

    if (e.age !== null) {
      let bucket = '>50';
      if (e.age <= 24) bucket = '18-24';
      else if (e.age <= 30) bucket = '25-30';
      else if (e.age <= 35) bucket = '31-35';
      else if (e.age <= 40) bucket = '36-40';
      else if (e.age <= 45) bucket = '41-45';
      else if (e.age <= 50) bucket = '46-50';
      const entry = ageMap.get(bucket)!;
      if (e.gender === 'L') entry.male++;
      else if (e.gender === 'P') entry.female++;
      entry.total++;
    }

    const los = e.lengthOfServiceYears ?? 0;
    const tKey = los < 1 ? '<1 Thn' : los <= 3 ? '1-3 Thn' : los <= 5 ? '3-5 Thn' : '>5 Thn';
    tenureMap.set(tKey, (tenureMap.get(tKey) ?? 0) + 1);
  }

  const pkwtRadar = filteredMasterActive
    .filter((e) => e.employmentStatus === 'PKWT')
    .map((e) => ({
      employee: e,
      urgency: classifyPkwtUrgency(e.deadlineDays),
      daysRemaining: e.deadlineDays,
    }))
    .sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999));

  // Tab 3: Shifts, Shift Group A/B/C Only, Department Attendance Summary, K3 Safety Log, Bradford Watchlist
  const shiftDistribution = {
    shift1: allFilteredAttendance.reduce((s, a) => s + a.shift1, 0),
    shift2: allFilteredAttendance.reduce((s, a) => s + a.shift2, 0),
    shift3: allFilteredAttendance.reduce((s, a) => s + a.shift3, 0),
    halfDay: allFilteredAttendance.reduce((s, a) => s + a.halfDay, 0),
  };

  type ShiftGroupAgg = {
    baseGroup: 'A' | 'B' | 'C';
    subGroup: string;
    label: string;
    n: number;
    attSum: number;
    alpa: number;
    sakit: number;
    izin: number;
    kk: number;
    nikSet: Set<string>;
  };

  const baseGrupMap = new Map<'A' | 'B' | 'C', ShiftGroupAgg>();
  const subGrupMap = new Map<string, ShiftGroupAgg>();

  const deptAttMap = new Map<
    string,
    {
      nikSet: Set<string>;
      targetWorkDays: number;
      actualWorkDays: number;
      shift1: number;
      shift2: number;
      shift3: number;
      ct: number;
      sd: number;
      s: number;
      i: number;
      a: number;
      d: number;
      kk: number;
      totalPotonganDays: number;
      attSum: number;
      count: number;
    }
  >();

  const safetyLogs: AnalyticsSnapshot['safetyLogs'] = [];
  const empAttAgg = new Map<
    string,
    {
      nik: string;
      name: string;
      department: string;
      status: EmploymentStatus;
      alpa: number;
      sakitNoNote: number;
      izin: number;
      sd: number;
      spells: number;
      attSum: number;
      months: number;
    }
  >();

  for (const a of allFilteredAttendance) {
    const nik = resolveCanonicalNik(a.nik, nikAliases);

    // Strictly include ONLY Shift Groups A, B, C (matching /^[ABC](\b|\s|\()/i)
    const parsedGrup = parseShiftGroup(a.grup);
    if (parsedGrup.isShiftGroup && parsedGrup.baseGroup) {
      const baseKey = parsedGrup.baseGroup;
      const bg = baseGrupMap.get(baseKey) ?? {
        baseGroup: baseKey,
        subGroup: '',
        label: `Grup ${baseKey}`,
        n: 0,
        attSum: 0,
        alpa: 0,
        sakit: 0,
        izin: 0,
        kk: 0,
        nikSet: new Set<string>(),
      };
      bg.n++;
      bg.attSum += a.attendancePct;
      bg.alpa += a.aDays;
      bg.sakit += a.sDays + a.sdDays;
      bg.izin += a.iDays;
      bg.kk += a.kkDays;
      bg.nikSet.add(nik);
      baseGrupMap.set(baseKey, bg);

      const subLabel = parsedGrup.subGroup || 'Reguler';
      const subKey = `${baseKey}::${subLabel}`;
      const sg = subGrupMap.get(subKey) ?? {
        baseGroup: baseKey,
        subGroup: subLabel,
        label: parsedGrup.subGroup ? `${baseKey} (${parsedGrup.subGroup})` : `Grup ${baseKey} (Reguler)`,
        n: 0,
        attSum: 0,
        alpa: 0,
        sakit: 0,
        izin: 0,
        kk: 0,
        nikSet: new Set<string>(),
      };
      sg.n++;
      sg.attSum += a.attendancePct;
      sg.alpa += a.aDays;
      sg.sakit += a.sDays + a.sdDays;
      sg.izin += a.iDays;
      sg.kk += a.kkDays;
      sg.nikSet.add(nik);
      subGrupMap.set(subKey, sg);
    }

    const da = deptAttMap.get(a.department) ?? {
      nikSet: new Set<string>(),
      targetWorkDays: 0,
      actualWorkDays: 0,
      shift1: 0,
      shift2: 0,
      shift3: 0,
      ct: 0,
      sd: 0,
      s: 0,
      i: 0,
      a: 0,
      d: 0,
      kk: 0,
      totalPotonganDays: 0,
      attSum: 0,
      count: 0,
    };
    da.nikSet.add(nik);
    da.targetWorkDays += a.targetWorkDays;
    da.actualWorkDays += a.actualWorkDays;
    da.shift1 += a.shift1;
    da.shift2 += a.shift2;
    da.shift3 += a.shift3;
    da.ct += a.ctDays;
    da.sd += a.sdDays;
    da.s += a.sDays;
    da.i += a.iDays;
    da.a += a.aDays;
    da.d += a.halfDay;
    da.kk += a.kkDays;
    da.totalPotonganDays += a.totalPotonganDays;
    da.attSum += a.attendancePct;
    da.count++;
    deptAttMap.set(a.department, da);

    if (a.kkDays > 0) {
      safetyLogs.push({
        periodLabel: a.periodLabel,
        nik,
        name: a.name,
        department: a.department,
        grup: parsedGrup.isShiftGroup ? parsedGrup.normalizedLabel : '-',
        kkDays: a.kkDays,
      });
    }

    const ea = empAttAgg.get(nik) ?? {
      nik,
      name: a.name,
      department: a.department,
      status: a.status,
      alpa: 0,
      sakitNoNote: 0,
      izin: 0,
      sd: 0,
      spells: 0,
      attSum: 0,
      months: 0,
    };
    ea.alpa += a.aDays;
    ea.sakitNoNote += a.sDays;
    ea.izin += a.iDays;
    ea.sd += a.sdDays;
    // Estimate distinct spells per month from daily grid or unplanned absence days
    const unplannedInMonth = a.aDays + a.sDays + a.iDays;
    if (unplannedInMonth > 0) {
      ea.spells += Math.min(unplannedInMonth, Math.max(1, Math.ceil(unplannedInMonth * 0.7)));
    }
    ea.attSum += a.attendancePct;
    ea.months++;
    empAttAgg.set(nik, ea);
  }

  // Map payroll potongan kehadiran by canonical NIK
  const potonganByNik = new Map<string, number>();
  for (const p of hrPayrollOnly) {
    const nik = resolveCanonicalNik(p.employeeId, nikAliases);
    potonganByNik.set(nik, (potonganByNik.get(nik) ?? 0) + p.potonganKehadiran);
  }

  const bradfordWatchlist: BradfordWatchItem[] = Array.from(empAttAgg.values())
    .map((e) => {
      const totalUnplanned = e.alpa + e.sakitNoNote + e.izin;
      const bradfordScore = computeBradfordScore(e.spells, totalUnplanned);
      return {
        nik: e.nik,
        name: e.name,
        department: e.department,
        employmentStatus: e.status,
        alpaDays: e.alpa,
        sakitNoNoteDays: e.sakitNoNote,
        izinDays: e.izin,
        sakitDokterDays: e.sd,
        spellsEstimate: e.spells,
        bradfordScore,
        potonganKehadiranIdr: Math.round(potonganByNik.get(e.nik) ?? 0),
        attendancePct: e.months > 0 ? Number((e.attSum / e.months).toFixed(2)) : 100,
        riskLevel: classifyBradfordRisk(bradfordScore, e.alpa),
      };
    })
    .filter((w) => w.alpaDays > 0 || w.sakitNoNoteDays > 0 || w.potonganKehadiranIdr > 0 || w.bradfordScore > 0)
    .sort((a, b) => b.bradfordScore - a.bradfordScore || b.alpaDays - a.alpaDays);

  // Tab 4: Overtime Analytics, Top 15 Earners, Kemenaker Audit, Borongan & Revisions
  const otDeptMap = new Map<
    string,
    {
      hoursWithBreak: number;
      hoursWithoutBreak: number;
      paidHours: number;
      upahLembur: number;
      hariKerjaHours: number;
      liburNasionalHours: number;
      multSum: number;
      multCount: number;
      fatZeroCount: number;
      nonCompliantCount: number;
    }
  >();
  const otPosMap = new Map<string, { department: string; paidHours: number; upahLembur: number; transactions: number }>();
  const otTypeMap = new Map<string, { paidHours: number; actualHours: number; upahLembur: number; transactions: number }>();
  const otEmpMap = new Map<
    string,
    {
      nik: string;
      name: string;
      department: string;
      jobPosition: string;
      paidHours: number;
      actualHours: number;
      upahLembur: number;
      transactions: number;
    }
  >();

  let compliantCount = 0;
  let nonCompliantCount = 0;
  let fatZeroWageCount = 0;
  let multSumAll = 0;
  let multCountAll = 0;
  const flaggedRows = [];

  for (const o of allFilteredOvertime) {
    const nik = resolveCanonicalNik(o.nik, nikAliases);
    const od = otDeptMap.get(o.department) ?? {
      hoursWithBreak: 0,
      hoursWithoutBreak: 0,
      paidHours: 0,
      upahLembur: 0,
      hariKerjaHours: 0,
      liburNasionalHours: 0,
      multSum: 0,
      multCount: 0,
      fatZeroCount: 0,
      nonCompliantCount: 0,
    };
    od.hoursWithBreak += o.hoursWithBreak;
    od.hoursWithoutBreak += o.hoursWithoutBreak;
    od.paidHours += o.paidHours;
    od.upahLembur += o.upahLembur;
    if (o.jenisLembur === 'Hari Libur Nasional') od.liburNasionalHours += o.paidHours;
    else od.hariKerjaHours += o.paidHours;
    if (o.paidMultiplier > 0) {
      od.multSum += o.paidMultiplier;
      od.multCount++;
      multSumAll += o.paidMultiplier;
      multCountAll++;
    }
    if (o.isFatZeroWage) {
      od.fatZeroCount++;
      fatZeroWageCount++;
    }
    if (o.isMultiplierCompliant) compliantCount++;
    else {
      od.nonCompliantCount++;
      nonCompliantCount++;
    }
    if (!o.isMultiplierCompliant || o.isFatZeroWage) {
      flaggedRows.push(o);
    }
    otDeptMap.set(o.department, od);

    const posKey = `${o.jobPosition} (${o.department})`;
    const op = otPosMap.get(posKey) ?? { department: o.department, paidHours: 0, upahLembur: 0, transactions: 0 };
    op.paidHours += o.paidHours;
    op.upahLembur += o.upahLembur;
    op.transactions++;
    otPosMap.set(posKey, op);

    const otT = otTypeMap.get(o.jenisLembur) ?? { paidHours: 0, actualHours: 0, upahLembur: 0, transactions: 0 };
    otT.paidHours += o.paidHours;
    otT.actualHours += o.hoursWithoutBreak;
    otT.upahLembur += o.upahLembur;
    otT.transactions++;
    otTypeMap.set(o.jenisLembur, otT);

    const oe = otEmpMap.get(nik) ?? {
      nik,
      name: o.name,
      department: o.department,
      jobPosition: o.jobPosition,
      paidHours: 0,
      actualHours: 0,
      upahLembur: 0,
      transactions: 0,
    };
    oe.paidHours += o.paidHours;
    oe.actualHours += o.hoursWithoutBreak;
    oe.upahLembur += o.upahLembur;
    oe.transactions++;
    otEmpMap.set(nik, oe);
  }

  // Borongan Summary
  const boronganWorkerMap = new Map<
    string,
    { workerName: string; matchedNik: string | null; unit: 'PRODUKSI' | 'MPC'; totalAmount: number; activeDays: number }
  >();
  let produksiTotal = 0;
  let mpcTotal = 0;
  const prodWorkerSet = new Set<string>();
  const mpcWorkerSet = new Set<string>();
  const boronganMonthlyTrend = activeReports.map((rep) => {
    const pSum = rep.boronganProduksi.reduce((s, b) => s + b.totalAmount, 0);
    const mSum = rep.boronganMpc.reduce((s, b) => s + b.totalAmount, 0);
    produksiTotal += pSum;
    mpcTotal += mSum;

    for (const b of [...rep.boronganProduksi, ...rep.boronganMpc]) {
      if (b.unit === 'PRODUKSI') prodWorkerSet.add(b.workerName);
      else mpcWorkerSet.add(b.workerName);
      const key = `${b.unit}::${b.workerName}`;
      const cur = boronganWorkerMap.get(key) ?? {
        workerName: b.workerName,
        matchedNik: b.matchedNik,
        unit: b.unit,
        totalAmount: 0,
        activeDays: 0,
      };
      cur.totalAmount += b.totalAmount;
      cur.activeDays += b.activeDays;
      if (!cur.matchedNik && b.matchedNik) cur.matchedNik = b.matchedNik;
      boronganWorkerMap.set(key, cur);
    }

    return {
      periodLabel: `${MONTH_SHORT_ID[(rep.month - 1) % 12]} ${String(rep.year).slice(-2)}`,
      produksi: Math.round(pSum),
      mpc: Math.round(mSum),
    };
  });

  const revByMonthMap = new Map<string, { count: number; amount: number }>();
  for (const rv of allFilteredRevisions) {
    const cur = revByMonthMap.get(rv.periodLabel) ?? { count: 0, amount: 0 };
    cur.count++;
    cur.amount += rv.amount;
    revByMonthMap.set(rv.periodLabel, cur);
  }

  // Headcount Bridge Waterfall (Latest period vs Master DB)
  const latestReport = activeReports[activeReports.length - 1];
  const latestHrNiks = new Set(
    (latestReport?.payrollRecords ?? [])
      .filter((p) => p.sourceType === 'HR_CALCULATED')
      .map((p) => resolveCanonicalNik(p.employeeId, nikAliases))
  );
  const latestFatNiks = new Set(
    (latestReport?.payrollRecords ?? [])
      .filter((p) => p.sourceType === 'FAT_CALCULATED')
      .map((p) => resolveCanonicalNik(p.employeeId, nikAliases))
  );
  const latestAllPayroll = new Set([...latestHrNiks, ...latestFatNiks]);
  const masterActiveNiks = new Set(allActiveMaster.map((e) => e.employeeCode));
  const officeNonPlantRoster = Array.from(masterActiveNiks).filter((nik) => !latestAllPayroll.has(nik)).length;

  const completenessAvg =
    filteredMasterActive.length > 0
      ? Math.round(filteredMasterActive.reduce((s, e) => s + e.completenessScore, 0) / filteredMasterActive.length)
      : 0;

  return {
    kpis: {
      activeHeadcountEnd,
      hrPayrollHeadcount,
      fatPayrollHeadcount,
      officeNonPlantHeadcount,
      headcountDeltaMoM:
        lastMonth && prevMonth ? lastMonth.activeHeadcount - prevMonth.activeHeadcount : null,
      totalJoins,
      totalExits,
      annualizedTurnoverRate,
      earlyAttritionRate,
      retentionRate,
      voluntaryExits,
      involuntaryExits,
      avgAttendancePct,
      attendanceDeltaMoM:
        lastMonth && prevMonth
          ? Number((lastMonth.attendancePct - prevMonth.attendancePct).toFixed(2))
          : null,
      totalAlpaDays,
      totalKkIncidents,
      totalOvertimeHoursPaid,
      totalOvertimeHoursActual,
      totalOvertimeCost: Math.round(totalOvertimeCost),
      overtimeCostDeltaMoM: pctDelta(lastMonth?.overtimePay, prevMonth?.overtimePay),
      totalGrossPayroll: Math.round(totalGrossPayroll),
      totalTakeHomePay: Math.round(totalTakeHomePay),
      payrollDeltaMoM: pctDelta(lastMonth?.grossPayroll, prevMonth?.grossPayroll),
      totalStatutoryCompany: Math.round(totalStatutoryCompany),
      bpjsKesCompany: Math.round(bpjsKesCompany),
      jhtCompany: Math.round(jhtCompany),
      jkkCompany: Math.round(jkkCompany),
      jkmCompany: Math.round(jkmCompany),
      totalPotonganBarangHilang: Math.round(totalPotonganBarangHilang),
      avgHrBasicSalary,
      avgHrTakeHomePay,
      totalBoronganPayout: Math.round(totalBoronganPayout),
      totalRevisionAmount: Math.round(totalRevisionAmount),
      totalRevisionCount: allFilteredRevisions.length,
      overtimeReconciledCount,
    },
    monthlySeries,
    departmentBreakdown,
    statusDistribution,
    ptkpDistribution,
    ageDistribution: ageBuckets.map((bucket) => ({ bucket, ...ageMap.get(bucket)! })),
    genderDistribution: Array.from(genderMap.entries()).map(([label, count]) => ({ label, count })),
    religionDistribution: Array.from(religionMap.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
    domicileDistribution: Array.from(domicileMap.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count),
    tenureDistribution: tenureBuckets.map((cohort) => ({ cohort, count: tenureMap.get(cohort) ?? 0 })),
    pkwtRadar,
    shiftDistribution,
    groupAttendance: (['A', 'B', 'C'] as const)
      .filter((k) => baseGrupMap.has(k))
      .map((k) => {
        const v = baseGrupMap.get(k)!;
        return {
          grup: v.label,
          baseGroup: v.baseGroup,
          headcount: v.nikSet.size,
          avgAttendancePct: v.n > 0 ? Number((v.attSum / v.n).toFixed(2)) : 0,
          alpa: v.alpa,
          sakit: v.sakit,
          izin: v.izin,
          kk: v.kk,
        };
      }),
    groupAttendanceSubgroups: Array.from(subGrupMap.values())
      .map((v) => ({
        grup: v.label,
        baseGroup: v.baseGroup,
        subGroup: v.subGroup,
        headcount: v.nikSet.size,
        avgAttendancePct: v.n > 0 ? Number((v.attSum / v.n).toFixed(2)) : 0,
        alpa: v.alpa,
        sakit: v.sakit,
        izin: v.izin,
        kk: v.kk,
      }))
      .sort((a, b) => a.baseGroup.localeCompare(b.baseGroup) || a.subGroup.localeCompare(b.subGroup)),
    departmentAttendance: Array.from(deptAttMap.entries())
      .map(([department, v]) => {
        const attendancePct =
          v.targetWorkDays > 0
            ? Number(Math.min(100, (v.actualWorkDays / v.targetWorkDays) * 100).toFixed(2))
            : v.count > 0
              ? Number((v.attSum / v.count).toFixed(2))
              : 0;
        return {
          department,
          employeeCount: v.nikSet.size,
          targetWorkDays: Number(v.targetWorkDays.toFixed(1)),
          actualWorkDays: Number(v.actualWorkDays.toFixed(1)),
          attendancePct,
          shift1: v.shift1,
          shift2: v.shift2,
          shift3: v.shift3,
          ct: v.ct,
          sd: v.sd,
          s: v.s,
          i: v.i,
          a: v.a,
          kk: v.kk,
          totalPotonganDays: v.totalPotonganDays,
          totalAbsenceDays: v.ct + v.sd + v.s + v.i + v.a + v.kk,
        };
      })
      .sort((a, b) => b.employeeCount - a.employeeCount || a.department.localeCompare(b.department)),
    departmentAbsenteeism: Array.from(deptAttMap.entries())
      .map(([department, v]) => ({
        department,
        sd: v.sd,
        s: v.s,
        i: v.i,
        a: v.a,
        ct: v.ct,
        d: v.d,
        kk: v.kk,
        attendancePct:
          v.targetWorkDays > 0
            ? Number(Math.min(100, (v.actualWorkDays / v.targetWorkDays) * 100).toFixed(2))
            : v.count > 0
              ? Number((v.attSum / v.count).toFixed(2))
              : 0,
      }))
      .sort((a, b) => b.a - a.a || a.department.localeCompare(b.department)),
    safetyLogs,
    bradfordWatchlist,
    overtimeByDept: Array.from(otDeptMap.entries())
      .map(([department, v]) => ({
        department,
        hoursWithBreak: Number(v.hoursWithBreak.toFixed(1)),
        hoursWithoutBreak: Number(v.hoursWithoutBreak.toFixed(1)),
        paidHours: Number(v.paidHours.toFixed(1)),
        upahLembur: Math.round(v.upahLembur),
        hariKerjaHours: Number(v.hariKerjaHours.toFixed(1)),
        liburNasionalHours: Number(v.liburNasionalHours.toFixed(1)),
        avgMultiplier: v.multCount > 0 ? Number((v.multSum / v.multCount).toFixed(2)) : 0,
        fatZeroCount: v.fatZeroCount,
        nonCompliantCount: v.nonCompliantCount,
      }))
      .sort((a, b) => b.upahLembur - a.upahLembur),
    overtimeByPosition: Array.from(otPosMap.entries())
      .map(([jobPosition, v]) => ({
        jobPosition,
        department: v.department,
        paidHours: Number(v.paidHours.toFixed(1)),
        upahLembur: Math.round(v.upahLembur),
        transactions: v.transactions,
      }))
      .sort((a, b) => b.upahLembur - a.upahLembur)
      .slice(0, 12),
    overtimeByType: Array.from(otTypeMap.entries()).map(([jenis, v]) => ({
      jenis,
      paidHours: Number(v.paidHours.toFixed(1)),
      actualHours: Number(v.actualHours.toFixed(1)),
      upahLembur: Math.round(v.upahLembur),
      transactions: v.transactions,
    })),
    topOvertimeEarners: Array.from(otEmpMap.values())
      .map((e) => ({
        ...e,
        paidHours: Number(e.paidHours.toFixed(1)),
        actualHours: Number(e.actualHours.toFixed(1)),
        upahLembur: Math.round(e.upahLembur),
        avgMultiplier: e.actualHours > 0 ? Number((e.paidHours / e.actualHours).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.upahLembur - a.upahLembur || b.paidHours - a.paidHours)
      .slice(0, 15),
    overtimeComplianceAudit: {
      totalTransactions: allFilteredOvertime.length,
      compliantCount,
      nonCompliantCount,
      fatZeroWageCount,
      avgMultiplier: multCountAll > 0 ? Number((multSumAll / multCountAll).toFixed(2)) : 0,
      flaggedRows: flaggedRows.slice(0, 30),
    },
    boronganSummary: {
      produksiTotal: Math.round(produksiTotal),
      mpcTotal: Math.round(mpcTotal),
      produksiWorkers: prodWorkerSet.size,
      mpcWorkers: mpcWorkerSet.size,
      monthlyTrend: boronganMonthlyTrend,
      topWorkers: Array.from(boronganWorkerMap.values())
        .map((w) => ({
          ...w,
          totalAmount: Math.round(w.totalAmount),
          avgPerDay: w.activeDays > 0 ? Math.round(w.totalAmount / w.activeDays) : 0,
        }))
        .sort((a, b) => b.totalAmount - a.totalAmount),
    },
    revisionSummary: {
      totalAmount: Math.round(totalRevisionAmount),
      totalRecords: allFilteredRevisions.length,
      byMonth: Array.from(revByMonthMap.entries()).map(([periodLabel, v]) => ({
        periodLabel,
        count: v.count,
        amount: Math.round(v.amount),
      })),
      records: allFilteredRevisions,
    },
    movements: filteredMovements,
    conflicts: recon.conflicts,
    headcountBridge: {
      masterDbActive: allActiveMaster.length,
      hrPayrollActive: latestHrNiks.size,
      fatPayrollActive: latestFatNiks.size,
      unregisteredInPayroll: recon.unregisteredNiks.size,
      officeNonPlantRoster,
      resignedStillInMaster: recon.staleResignedNiks.size,
    },
    overallCostAudits: activeReports.map((rep) => ({
      periodKey: rep.periodKey,
      periodLabel: rep.periodLabel,
      block: rep.overallCost,
    })),
    filterOptions: {
      periods: sortedReports.map((r) => ({ key: r.periodKey, label: r.periodLabel })),
      departments: [
        ...(canonicalDepartments.size > 0
          ? Array.from(canonicalDepartments).sort()
          : Array.from(fallbackDeptSet).sort()),
        ...(hasUnregisteredDept ? [UNREGISTERED_DB_LABEL] : []),
      ],
      classifications: Array.from(classSet).sort(),
      statuses: [
        ...(canonicalStatuses.size > 0
          ? CANONICAL_STATUS_ORDER.filter((st) => canonicalStatuses.has(st))
          : CANONICAL_STATUS_ORDER.filter((st) => fallbackStatusSet.has(st))),
        ...(hasUnregisteredStatus ? [UNREGISTERED_DB_LABEL] : []),
      ],
    },
    completenessAvg,
  };
}

export function runWhatIfSimulation(analytics: AnalyticsSnapshot, inputs: WhatIfInputs): WhatIfResult {
  const monthsObserved = Math.max(1, analytics.monthlySeries.length);
  const annualizeFactor = 12 / monthsObserved;

  const baselineAnnualPayroll = Math.round(analytics.kpis.totalGrossPayroll * annualizeFactor);
  const baselineAnnualOvertime = Math.round(analytics.kpis.totalOvertimeCost * annualizeFactor);
  const baselineAnnualStatutory = Math.round(analytics.kpis.totalStatutoryCompany * annualizeFactor);
  const baselineAnnualBasic = Math.round(
    analytics.monthlySeries.reduce((s, m) => s + m.basicSalary, 0) * annualizeFactor
  );
  const baselineAnnualTotalCost = baselineAnnualPayroll + Math.round(analytics.kpis.totalBoronganPayout * annualizeFactor);

  // 1. Overtime Efficiency Savings
  const overtimeSavings = Math.round(baselineAnnualOvertime * (inputs.overtimeEfficiencyPct / 100));

  // 2. Converting X PKHL/Borongan workers to PKWT
  // Incremental statutory (BPJS Kes 4% + JHT 3.7% + JKK 0.89% + JKM 0.3% = 8.89%) + THR 1/12 (8.33%) + fixed allowance differential (~12% net incremental annual cost over casual wage)
  const avgBasic = analytics.kpis.avgHrBasicSalary > 0 ? analytics.kpis.avgHrBasicSalary : 5350000;
  const incrementalAnnualPerConvertedWorker = avgBasic * 12 * (0.0889 + 0.0833);
  const conversionCostDelta = Math.round(inputs.convertPkhlToPkwtCount * incrementalAnnualPerConvertedWorker);

  // 3. Projected UMP / Basic Salary Increase %
  const umpCostDelta = Math.round(baselineAnnualBasic * (inputs.umpIncreasePct / 100));
  // Statutory scales with basic salary (8.89% company contribution)
  const statutoryDelta = Math.round(umpCostDelta * 0.0889);

  // 4. Turnover Reduction Recruitment & Onboarding Cost Savings (~1.5x monthly basic salary per prevented exit)
  const annualizedExits = analytics.kpis.totalExits * annualizeFactor;
  const preventedExits = annualizedExits * (inputs.targetTurnoverReductionPct / 100);
  const replacementSavings = Math.round(preventedExits * avgBasic * 1.5);

  const netAnnualImpact =
    umpCostDelta + statutoryDelta + conversionCostDelta - overtimeSavings - replacementSavings;
  const projectedAnnualTotalCost = Math.max(0, baselineAnnualTotalCost + netAnnualImpact);
  const netImpactPct =
    baselineAnnualTotalCost > 0
      ? Number(((netAnnualImpact / baselineAnnualTotalCost) * 100).toFixed(2))
      : 0;

  return {
    baselineAnnualPayroll,
    baselineAnnualOvertime,
    baselineAnnualStatutory,
    baselineAnnualTotalCost,
    overtimeSavings,
    conversionCostDelta,
    umpCostDelta,
    statutoryDelta,
    replacementSavings,
    projectedAnnualTotalCost,
    netAnnualImpact,
    netImpactPct,
  };
}
