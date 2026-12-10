import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNameSimilarity, reconcileWorkforceData } from './reconciliationEngine';
import {
  classifyPkwtUrgency,
  computeAnalyticsSnapshot,
  computeBradfordScore,
  runWhatIfSimulation,
} from './analyticsEngine';
import {
  answerHrgaQuestion,
  clusterOvertimeRootCauses,
  generateExecutiveAnnualReport,
} from '../services/geminiAnalyst';
import { generateDjsKapukSimulationData } from '../utils/simulationDataset';
import { buildConsolidatedMasterWorkbook } from '../utils/exportService';

test('computeNameSimilarity resolves Indonesian spelling variants >= 0.88', () => {
  assert.equal(computeNameSimilarity('Ardian Saputra', 'Adrian Saputra') >= 0.88, true);
  assert.equal(computeNameSimilarity('Budi Samudra', 'Budi Samudera') >= 0.88, true);
  assert.equal(computeNameSimilarity('Abdul Azis', 'Abdul Aziz') >= 0.88, true);
  assert.equal(computeNameSimilarity('Budi Pangetu', 'Budi Pangestu') >= 0.88, true);
  assert.equal(computeNameSimilarity('Andi Wijaya', 'Siti Rahayu') < 0.5, true);
});

test('reconcileWorkforceData catches bank-account NIK conflicts while preventing false merge of two distinct Martini employees', () => {
  const { masterDb, monthlyReports } = generateDjsKapukSimulationData();
  const result = reconcileWorkforceData(masterDb, monthlyReports, {});

  // Must catch Hendrik Kusuma same-account NIK conflict
  const accConflict = result.conflicts.find(
    (c) => c.conflictType === 'NIK_CONFLICT_SAME_ACCOUNT' && c.secondaryNik === 'DJS1006-REV'
  );
  assert.ok(accConflict, 'Expected bank-account tie-breaker conflict for Hendrik Kusuma');

  // Must NEVER generate a false merge conflict between the two distinct Martini employees
  const martiniConflict = result.conflicts.find(
    (c) => c.canonicalName === 'Martini' && c.secondaryName === 'Martini'
  );
  assert.equal(martiniConflict, undefined);

  // Applying 1-click NIK alias resolves the Hendrik conflict immediately
  const afterAlias = reconcileWorkforceData(masterDb, monthlyReports, {
    [accConflict.secondaryNik]: accConflict.canonicalNik,
  });
  const stillOpen = afterAlias.conflicts.find((c) => c.secondaryNik === 'DJS1006-REV');
  assert.equal(stillOpen, undefined);
});

test('computeAnalyticsSnapshot excludes FAT zero-salary rows from avg wage, computes Bradford/PKWT, and builds 7-sheet export', () => {
  const { masterDb, monthlyReports } = generateDjsKapukSimulationData();
  const snapshot = computeAnalyticsSnapshot(masterDb, monthlyReports, {}, {
    periodKey: 'ALL',
    department: 'ALL',
    classification: 'ALL',
    employmentStatus: 'ALL',
    searchQuery: '',
  });

  assert.equal(snapshot.monthlySeries.length, 12);
  assert.equal(snapshot.kpis.fatPayrollHeadcount > 0, true);
  assert.equal(snapshot.kpis.avgHrBasicSalary >= 5000000, true);
  assert.equal(snapshot.kpis.totalGrossPayroll > 0, true);
  assert.equal(snapshot.pkwtRadar.length > 0, true);

  assert.equal(computeBradfordScore(4, 6), 96);
  assert.equal(classifyPkwtUrgency(-5), 'LEWAT JATUH TEMPO');
  assert.equal(classifyPkwtUrgency(15), 'KRITIS <= 30 HARI');
  assert.equal(classifyPkwtUrgency(45), 'WARNING 31-60 HARI');
  assert.equal(classifyPkwtUrgency(120), 'AMAN > 60 HARI');

  // What-If Simulation decreases projected cost when overtime efficiency increases
  const baseSim = runWhatIfSimulation(snapshot, {
    overtimeEfficiencyPct: 0,
    convertPkhlToPkwtCount: 0,
    umpIncreasePct: 0,
    targetTurnoverReductionPct: 0,
  });
  const efficientSim = runWhatIfSimulation(snapshot, {
    overtimeEfficiencyPct: 25,
    convertPkhlToPkwtCount: 0,
    umpIncreasePct: 0,
    targetTurnoverReductionPct: 0,
  });
  assert.equal(efficientSim.projectedAnnualTotalCost < baseSim.projectedAnnualTotalCost, true);
  assert.equal(efficientSim.overtimeSavings > 0, true);

  // Local Deterministic Executive Narrative & 5-Cluster Overtime Grouping
  const allOt = monthlyReports.flatMap((r) => r.overtimeRecords);
  const clusters = clusterOvertimeRootCauses(allOt);
  assert.equal(clusters.length >= 4, true);

  const report = generateExecutiveAnnualReport(snapshot, allOt);
  assert.equal(report.hrRiskMap.length, 5);
  assert.equal(report.strategicRoadmap.length, 4);

  const qa = answerHrgaQuestion('Berapa kontrak PKWT yang kritis?', snapshot, masterDb.activeEmployees, allOt);
  assert.equal(qa.answer.includes('PKWT'), true);

  // 7-sheet Consolidated Master Excel workbook check
  const wb = buildConsolidatedMasterWorkbook(snapshot, masterDb);
  assert.deepEqual(wb.SheetNames, [
    'Executive_KPIs',
    'Master_Karyawan_Clean',
    'Mutasi_In_Out',
    'Rekap_Payroll_Bulanan',
    'Rekap_Absensi_Bulanan',
    'Rekap_Lembur_Dept',
    'Audit_Data_Anomalies',
  ]);
});

test('computeAnalyticsSnapshot enforces Master DB Department/Status SSoT, Shift Group A/B/C only, and 15-column departmentAttendance', () => {
  const { masterDb, monthlyReports } = generateDjsKapukSimulationData();
  const snapshot = computeAnalyticsSnapshot(masterDb, monthlyReports, {}, {
    periodKey: 'ALL',
    department: 'ALL',
    classification: 'ALL',
    employmentStatus: 'ALL',
    searchQuery: '',
  });

  // 1. Department dropdown & charts only contain canonical Master DB depts (+ Belum Terdaftar di DB if unmatched)
  const masterDeptSet = new Set([
    ...masterDb.activeEmployees.map((e) => e.department),
    ...masterDb.resignedEmployees.map((e) => e.department),
  ]);
  for (const dept of snapshot.filterOptions.departments) {
    assert.equal(
      masterDeptSet.has(dept) || dept === 'Belum Terdaftar di DB',
      true,
      `Unexpected department in filterOptions: ${dept}`
    );
  }
  assert.equal(snapshot.filterOptions.departments.includes('BUBUT'), false);
  assert.equal(snapshot.filterOptions.departments.includes('PRD'), false);

  // 2. Employment Status dropdown & breakdown strictly exclude PKWTT and LAINNYA
  const statusList = snapshot.filterOptions.statuses as string[];
  assert.equal(statusList.includes('PKWTT'), false);
  assert.equal(statusList.includes('LAINNYA'), false);
  for (const st of snapshot.statusDistribution) {
    assert.notEqual(st.status, 'PKWTT');
    assert.notEqual(st.status, 'LAINNYA');
  }

  // 3. Shift group performance only includes A, B, C (excluding Engineering, OPEX, HRGA, ADMIN, NS, etc.)
  assert.deepEqual(
    snapshot.groupAttendance.map((g) => g.baseGroup),
    ['A', 'B', 'C']
  );
  assert.equal(snapshot.groupAttendanceSubgroups.length >= 3, true);
  for (const sg of snapshot.groupAttendanceSubgroups) {
    assert.equal(['A', 'B', 'C'].includes(sg.baseGroup), true);
  }

  // 4. Department Attendance 15-column aggregation matches total attendance records
  assert.equal(snapshot.departmentAttendance.length >= 5, true);
  const produksiRow = snapshot.departmentAttendance.find((d) => d.department === 'PRODUKSI');
  assert.ok(produksiRow, 'Expected PRODUKSI row in departmentAttendance');
  assert.equal(produksiRow.employeeCount > 0, true);
  assert.equal(produksiRow.targetWorkDays >= produksiRow.actualWorkDays, true);
  assert.equal(produksiRow.attendancePct > 0 && produksiRow.attendancePct <= 100, true);
  assert.equal(
    produksiRow.totalAbsenceDays,
    produksiRow.ct + produksiRow.sd + produksiRow.s + produksiRow.i + produksiRow.a + produksiRow.kk
  );
});

