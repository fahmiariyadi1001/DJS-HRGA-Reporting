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

test('computeAnalyticsSnapshot performs alias-aware 2-way PAYROLL <-> LEMBUR reconciliation when PAYROLL overtime is 0', () => {
  const { masterDb, monthlyReports } = generateDjsKapukSimulationData();
  const jan = structuredClone(monthlyReports[0]);

  // Zero out PAYROLL overtime for the first 2 HR_CALCULATED employees who also have LEMBUR records in Jan
  const lemburByNik = new Map<string, { pay: number; hours: number }>();
  for (const ot of jan.overtimeRecords) {
    if (ot.upahLembur <= 0) continue;
    const prev = lemburByNik.get(ot.nik) || { pay: 0, hours: 0 };
    prev.pay += ot.upahLembur;
    prev.hours += ot.paidHours;
    lemburByNik.set(ot.nik, prev);
  }

  let zeroedCount = 0;
  let expectedRecoveredPay = 0;
  for (const p of jan.payrollRecords) {
    if (p.sourceType === 'HR_CALCULATED' && lemburByNik.has(p.employeeId) && zeroedCount < 2) {
      p.overtimePay = 0;
      p.overtimeDuration = 0;
      expectedRecoveredPay += lemburByNik.get(p.employeeId)!.pay;
      zeroedCount += 1;
    }
  }
  assert.equal(zeroedCount, 2);
  assert.equal(expectedRecoveredPay > 0, true);

  const snapshot = computeAnalyticsSnapshot(masterDb, [jan], {}, {
    periodKey: 'ALL',
    department: 'ALL',
    classification: 'ALL',
    employmentStatus: 'ALL',
    searchQuery: '',
  });

  assert.equal(snapshot.kpis.overtimeReconciledCount >= 2, true);
  assert.equal(snapshot.kpis.totalOvertimeCost >= expectedRecoveredPay, true);
  assert.equal(snapshot.monthlySeries[0].overtimePay, snapshot.kpis.totalOvertimeCost);
});

test('Round-trip Export Master Excel -> Manual Edit -> Import Koreksi Excel updates Master DB, Payroll, Attendance, Mutations, and KPIs', async () => {
  const XLSX = await import('xlsx');
  const { parseMasterCorrectionWorkbook } = await import('../parsers/masterCorrectionImporter');

  const { masterDb, monthlyReports } = generateDjsKapukSimulationData();
  const initialReports = monthlyReports.slice(0, 2); // Jan & Feb for fast deterministic test
  const baseFilters = {
    periodKey: 'ALL',
    department: 'ALL',
    classification: 'ALL',
    employmentStatus: 'ALL',
    searchQuery: '',
  };

  const beforeSnapshot = computeAnalyticsSnapshot(masterDb, initialReports, {}, baseFilters);
  const wb = buildConsolidatedMasterWorkbook(beforeSnapshot, masterDb, initialReports, {});

  // Verify standardized Row-1 tabular headers on the 4 editable sheets
  const masterRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Master_Karyawan_Clean']);
  const payrollRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Rekap_Payroll_Bulanan']);
  const absensiRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Rekap_Absensi_Bulanan']);
  const mutasiRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Mutasi_In_Out']);

  const uniqueMasterNiks = new Set([
    ...masterDb.activeEmployees.map((e) => e.employeeCode),
    ...masterDb.resignedEmployees.map((e) => e.employeeCode),
  ]);
  assert.equal(masterRows.length, uniqueMasterNiks.size);
  assert.ok('NIK' in masterRows[0] && 'Status_Kerja' in masterRows[0] && 'No_Rekening' in masterRows[0]);
  assert.ok(payrollRows.length > 0 && 'Periode_Bulan' in payrollRows[0] && 'Biaya_Lembur' in payrollRows[0] && 'Jam_Lembur' in payrollRows[0]);
  assert.ok(absensiRows.length > 0 && 'Grup_Shift' in absensiRows[0] && 'Alpa_A' in absensiRows[0]);
  assert.ok('Tipe_Mutasi' in (mutasiRows[0] || { Tipe_Mutasi: '' }));

  // Simulate user editing the exported Excel workbook:
  // 1. Change first active employee's Department to ENGINEERING and Status_Kerja to PERMANENT
  const firstActiveRow = masterRows.find((r) => String(r.Status_Aktif) === 'AKTIF')!;
  const targetNik = String(firstActiveRow.NIK);
  firstActiveRow.Departemen = 'ENGINEERING';
  firstActiveRow.Status_Kerja = 'PERMANENT';

  // 2. Increase Biaya_Lembur by +5,000,000 and Jam_Lembur by +100 on the first HR_CALCULATED payroll row
  const firstHrPayroll = payrollRows.find((r) => String(r.Source_Payroll) === 'HR_CALCULATED')!;
  const prevOtPay = Number(firstHrPayroll.Biaya_Lembur) || 0;
  const prevOtHours = Number(firstHrPayroll.Jam_Lembur) || 0;
  firstHrPayroll.Biaya_Lembur = prevOtPay + 5_000_000;
  firstHrPayroll.Jam_Lembur = prevOtHours + 100;

  // 3. Zero out Biaya_Lembur on a second HR_CALCULATED payroll row with existing overtime (verify it stays 0 after re-import!)
  const secondHrWithOt = payrollRows.find(
    (r) => String(r.Source_Payroll) === 'HR_CALCULATED' && r !== firstHrPayroll && Number(r.Biaya_Lembur) > 0
  );
  const removedOtPay = secondHrWithOt ? Number(secondHrWithOt.Biaya_Lembur) : 0;
  const removedOtHours = secondHrWithOt ? Number(secondHrWithOt.Jam_Lembur) : 0;
  if (secondHrWithOt) {
    secondHrWithOt.Biaya_Lembur = 0;
    secondHrWithOt.Jam_Lembur = 0;
  }

  // 4. Add +3 Alpa_A days on the first attendance row
  absensiRows[0].Alpa_A = (Number(absensiRows[0].Alpa_A) || 0) + 3;

  // 5. Add a manual RESIGN mutation row
  mutasiRows.push({
    Periode_Bulan: '2026-02',
    Tipe_Mutasi: 'RESIGN',
    NIK: 'DJS9999',
    Nama: 'Karyawan Koreksi Manual',
    Departemen: 'PRODUKSI',
    Tanggal_Efektif: '2026-02-18',
    Sumber_Deteksi: 'Koreksi Manual HRGA',
  });

  // Write edited sheets back into workbook and parse via masterCorrectionImporter
  wb.Sheets['Master_Karyawan_Clean'] = XLSX.utils.json_to_sheet(masterRows);
  wb.Sheets['Rekap_Payroll_Bulanan'] = XLSX.utils.json_to_sheet(payrollRows);
  wb.Sheets['Rekap_Absensi_Bulanan'] = XLSX.utils.json_to_sheet(absensiRows);
  wb.Sheets['Mutasi_In_Out'] = XLSX.utils.json_to_sheet(mutasiRows);

  const imported = parseMasterCorrectionWorkbook(wb, 'DJS_HRGA_Master_Report_EDITED.xlsx', masterDb, initialReports);
  assert.equal(imported.summary.masterEmployeeCount, masterRows.length);
  assert.equal(imported.summary.payrollMonthsUpdated, 2);
  assert.equal(imported.summary.attendanceMonthsUpdated, 2);
  assert.equal(imported.summary.message.includes('Koreksi Master Excel berhasil dimuat'), true);

  // Verify Master DB override persisted
  const updatedEmp = imported.masterDb!.activeEmployees.find((e) => e.employeeCode === targetNik);
  assert.ok(updatedEmp);
  assert.equal(updatedEmp.department, 'ENGINEERING');
  assert.equal(updatedEmp.employmentStatus, 'PERMANENT');

  // Verify AnalyticsSnapshot reflects exact edited KPIs (and zeroed overtime stayed 0!)
  const afterSnapshot = computeAnalyticsSnapshot(imported.masterDb, imported.monthlyReports, {}, baseFilters);
  const expectedNetOtDelta = 5_000_000 - removedOtPay;
  const expectedNetHoursDelta = 100 - removedOtHours;

  assert.equal(
    Math.abs(afterSnapshot.kpis.totalOvertimeCost - (beforeSnapshot.kpis.totalOvertimeCost + expectedNetOtDelta)) < 1,
    true,
    `Expected OT cost ${beforeSnapshot.kpis.totalOvertimeCost + expectedNetOtDelta}, got ${afterSnapshot.kpis.totalOvertimeCost}`
  );
  assert.equal(
    Math.abs(afterSnapshot.kpis.totalOvertimeHoursPaid - (beforeSnapshot.kpis.totalOvertimeHoursPaid + expectedNetHoursDelta)) < 0.2,
    true,
    `Expected OT hours ${beforeSnapshot.kpis.totalOvertimeHoursPaid + expectedNetHoursDelta}, got ${afterSnapshot.kpis.totalOvertimeHoursPaid}`
  );
  assert.equal(afterSnapshot.kpis.totalAlpaDays, beforeSnapshot.kpis.totalAlpaDays + 3);
});


