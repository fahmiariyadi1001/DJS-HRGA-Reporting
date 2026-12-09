import React from 'react';
import type { AnalyticsSnapshot, GeminiExecutiveReport } from '../types/hrga';
import { formatIdr, formatIdrCompact, formatNumber } from '../utils/formatters';

interface BoardroomPrintViewProps {
  analytics: AnalyticsSnapshot;
  report: GeminiExecutiveReport;
}

export const BoardroomPrintView: React.FC<BoardroomPrintViewProps> = ({ analytics, report }) => {
  const { kpis } = analytics;
  const periodRange =
    analytics.monthlySeries.length >= 2
      ? `${analytics.monthlySeries[0].periodLabel} – ${analytics.monthlySeries[analytics.monthlySeries.length - 1].periodLabel}`
      : analytics.monthlySeries[0]?.periodLabel || 'Konsolidasi Master';

  return (
    <div className="hidden print-only bg-white text-slate-900 p-2">
      {/* Header */}
      <div className="border-b-2 border-slate-900 pb-4 mb-6 flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-600">
            PT DINITO JAYA SAKTI · KAPUK PLANT
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Laporan Tahunan Eksekutif HRGA &amp; Analitik Tenaga Kerja
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Periode Pelaporan: {periodRange} · Dicetak pada {new Date().toLocaleDateString('id-ID')}
          </p>
        </div>
        <div className="text-right text-xs font-mono text-slate-700">
          <p>DJS HRGA Intelligence</p>
          <p>Dokumen Direksi · Rahasia Internal</p>
        </div>
      </div>

      {/* 8 Executive Scorecards */}
      <div className="grid grid-cols-4 gap-3 mb-6 print-avoid-break">
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Active Headcount Akhir</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{formatNumber(kpis.activeHeadcountEnd)} org</p>
          <p className="text-[10px] text-slate-500">HR {kpis.hrPayrollHeadcount} · FAT {kpis.fatPayrollHeadcount} · Office {kpis.officeNonPlantHeadcount}</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Rekrutmen &amp; Terminasi</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">+{kpis.totalJoins} / -{kpis.totalExits}</p>
          <p className="text-[10px] text-slate-500">Voluntary {kpis.voluntaryExits} · Kontrak/Non-Vol {kpis.involuntaryExits}</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Annualized Turnover</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{kpis.annualizedTurnoverRate.toFixed(2)}%</p>
          <p className="text-[10px] text-slate-500">Early Attrition &lt;1 Thn: {kpis.earlyAttritionRate.toFixed(1)}%</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Kehadiran &amp; K3</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{kpis.avgAttendancePct.toFixed(2)}%</p>
          <p className="text-[10px] text-slate-500">Alpa: {kpis.totalAlpaDays} hr · KK: {kpis.totalKkIncidents} hr</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Total Beban Payroll Bruto</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{formatIdrCompact(kpis.totalGrossPayroll)}</p>
          <p className="text-[10px] text-slate-500">THP: {formatIdrCompact(kpis.totalTakeHomePay)}</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Total Lembur Dibayar</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{formatIdrCompact(kpis.totalOvertimeCost)}</p>
          <p className="text-[10px] text-slate-500">{formatNumber(kpis.totalOvertimeHoursPaid, 1)} jam dibayar</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Beban Statutory BPJS</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{formatIdrCompact(kpis.totalStatutoryCompany)}</p>
          <p className="text-[10px] text-slate-500">Barang Hilang: {formatIdrCompact(kpis.totalPotonganBarangHilang)}</p>
        </div>
        <div className="border border-slate-300 p-3 rounded">
          <p className="text-[11px] text-slate-600">Borongan &amp; Kelengkapan</p>
          <p className="text-lg font-bold font-mono tabular-nums mt-1">{formatIdrCompact(kpis.totalBoronganPayout)}</p>
          <p className="text-[10px] text-slate-500">Kelengkapan Master: {analytics.completenessAvg}%</p>
        </div>
      </div>

      {/* Executive Narrative */}
      <div className="mb-6 print-avoid-break">
        <h2 className="text-base font-bold text-slate-900 mb-2">1. Ringkasan Eksekutif Direksi</h2>
        <p className="text-xs text-slate-800 leading-relaxed mb-3">{report.executiveSummary.overviewParagraph}</p>
        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-800">
          {report.executiveSummary.keyHighlights.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      </div>

      {/* Department Summary Table */}
      <div className="mb-6 print-avoid-break">
        <h2 className="text-base font-bold text-slate-900 mb-2">2. Rekapitulasi Departemen</h2>
        <table className="w-full text-xs border-collapse border border-slate-300 tabular-nums">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-2 py-1.5 text-left">Departemen</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Headcount</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Kehadiran</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Jam Lembur</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Biaya Lembur</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">Payroll Bruto</th>
            </tr>
          </thead>
          <tbody>
            {analytics.departmentBreakdown.map((d) => (
              <tr key={d.department}>
                <td className="border border-slate-300 px-2 py-1 font-medium">{d.department}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{d.total}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{d.attendancePct}%</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{d.overtimeHoursPaid}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatIdr(d.overtimeCost)}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatIdr(d.grossPayroll)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Risk Map & Strategic Roadmap */}
      <div className="print-break-before">
        <h2 className="text-base font-bold text-slate-900 mb-2">3. Peta Risiko SDM &amp; Akar Masalah Lembur</h2>
        <div className="grid grid-cols-2 gap-4 mb-6">
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Klaster Akar Masalah Lembur</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Jam</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Biaya (IDR)</th>
              </tr>
            </thead>
            <tbody>
              {report.overtimeRootCauses.map((c) => (
                <tr key={c.clusterName}>
                  <td className="border border-slate-300 px-2 py-1 font-medium">{c.clusterName}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{c.estimatedHours}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatIdr(c.estimatedCostIdr)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Domain Risiko</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Level</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Temuan Utama</th>
              </tr>
            </thead>
            <tbody>
              {report.hrRiskMap.map((r) => (
                <tr key={r.riskDomain}>
                  <td className="border border-slate-300 px-2 py-1 font-medium">{r.riskDomain}</td>
                  <td className="border border-slate-300 px-2 py-1 font-semibold">{r.severity}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.finding}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-base font-bold text-slate-900 mb-2">4. Prioritas Action Plan HRGA Tahun Depan</h2>
        <table className="w-full text-xs border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-2 py-1.5 text-left">Kuartal</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Inisiatif Strategis</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Target KPI</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">Estimasi Dampak</th>
            </tr>
          </thead>
          <tbody>
            {report.strategicRoadmap.map((rm) => (
              <tr key={rm.priority}>
                <td className="border border-slate-300 px-2 py-1 font-mono font-bold">{rm.priority}</td>
                <td className="border border-slate-300 px-2 py-1 font-medium">{rm.initiative}</td>
                <td className="border border-slate-300 px-2 py-1">{rm.targetKpi}</td>
                <td className="border border-slate-300 px-2 py-1">{rm.estimatedImpact}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
