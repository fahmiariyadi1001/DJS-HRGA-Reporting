import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AnalyticsSnapshot } from '../../types/hrga';
import { formatIdr, formatIdrCompact, formatNumber } from '../../utils/formatters';

interface OvertimeBoronganTabProps {
  analytics: AnalyticsSnapshot;
  onSelectEmployee: (nik: string) => void;
}

export const OvertimeBoronganTab: React.FC<OvertimeBoronganTabProps> = ({
  analytics,
  onSelectEmployee,
}) => {
  const { overtimeComplianceAudit, boronganSummary, revisionSummary } = analytics;

  return (
    <div className="space-y-6">
      {/* Overtime Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Jam Lembur Dibayar</p>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {formatNumber(analytics.kpis.totalOvertimeHoursPaid, 1)} jam
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Aktual tanpa istirahat: {formatNumber(analytics.kpis.totalOvertimeHoursActual, 1)} jam
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Upah Lembur</p>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {formatIdrCompact(analytics.kpis.totalOvertimeCost)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {formatNumber(overtimeComplianceAudit.totalTransactions)} transaksi lembur
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Audit Multiplier Kemenaker</p>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {overtimeComplianceAudit.avgMultiplier}x rata-rata
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            <span className={overtimeComplianceAudit.nonCompliantCount > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-700'}>
              {overtimeComplianceAudit.nonCompliantCount} perlu cek
            </span>{' '}
            · FAT Rp 0: {overtimeComplianceAudit.fatZeroWageCount} baris
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Total Borongan &amp; Revisi</p>
          <p className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-1">
            {formatIdrCompact(boronganSummary.produksiTotal + boronganSummary.mpcTotal)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Revisi: {revisionSummary.totalRecords} baris ({formatIdrCompact(revisionSummary.totalAmount)})
          </p>
        </div>
      </div>

      {/* Overtime by Dept & by Type */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 xl:col-span-2">
          <h2 className="text-sm font-bold text-slate-900 mb-1">
            Biaya &amp; Jam Lembur per Departemen (Hari Kerja vs Hari Libur Nasional)
          </h2>
          <p className="text-xs text-slate-500 mb-1">
            Perbandingan jam lembur dibayar untuk mengidentifikasi unit kerja dengan beban lembur tertinggi
          </p>
          <p className="text-xs text-blue-800 font-medium mb-4 tabular-nums">
            Total Terkonsolidasi: <span className="font-mono font-semibold">{formatIdr(analytics.kpis.totalOvertimeCost)}</span> ·{' '}
            <span className="font-mono font-semibold">{formatNumber(analytics.kpis.totalOvertimeHoursPaid, 1)} jam</span> dibayar
            {analytics.kpis.overtimeReconciledCount > 0
              ? ` (${analytics.kpis.overtimeReconciledCount} baris direkonsiliasi dari sheet LEMBUR)`
              : ''}
          </p>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.overtimeByDept} layout="vertical" margin={{ left: 12, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis dataKey="department" type="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="hariKerjaHours" name="Jam Hari Kerja" stackId="ot" fill="#1d4ed8" />
                <Bar dataKey="liburNasionalHours" name="Jam Libur Nasional" stackId="ot" fill="#d97706" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-1">Komposisi Jenis Lembur</h2>
            <p className="text-xs text-slate-500 mb-4">Hari Kerja vs Hari Libur Nasional</p>
            <div className="space-y-4">
              {analytics.overtimeByType.map((t) => (
                <div key={t.jenis} className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                    <span>{t.jenis}</span>
                    <span className="font-mono">{formatIdrCompact(t.upahLembur)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mt-1.5 font-mono tabular-nums">
                    <span>Aktual: {t.actualHours} jam</span>
                    <span>Dibayar: {t.paidHours} jam</span>
                    <span>{t.transactions} SPL</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-800 mb-2">Top Jabatan dengan Lembur Tertinggi</h3>
            <div className="space-y-1.5 text-xs tabular-nums">
              {analytics.overtimeByPosition.slice(0, 5).map((p) => (
                <div key={p.jobPosition} className="flex items-center justify-between gap-2">
                  <span className="text-slate-700 truncate">{p.jobPosition}</span>
                  <span className="font-mono font-semibold text-slate-900 shrink-0">
                    {formatIdrCompact(p.upahLembur)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Top 15 Overtime Earners & Kemenaker Compliance Flagged Rows */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Top 15 Penerima Upah Lembur Tertinggi</h2>
          <p className="text-xs text-slate-500 mb-3">Klik karyawan untuk memeriksa detail transaksi lembur pada Dossier 360°</p>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">#</th>
                  <th className="py-2 px-3 font-semibold">Karyawan</th>
                  <th className="py-2 px-3 font-semibold">Dept</th>
                  <th className="py-2 px-3 font-semibold text-right">Aktual / Dibayar</th>
                  <th className="py-2 px-3 font-semibold text-right">Upah Lembur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.topOvertimeEarners.map((e, i) => (
                  <tr key={e.nik} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(e.nik)}
                        className="font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        {e.name}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{e.department}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                      {e.actualHours}j / {e.paidHours}j ({e.avgMultiplier}x)
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatIdr(e.upahLembur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">
            Audit Kepatuhan Multiplier Kemenaker &amp; Baris FAT (Upah Rp 0)
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Memeriksa rasio Jam Dibayar / Jam Aktual terhadap formula PP 35/2021 serta menandai staf FAT
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-semibold">Periode / Karyawan</th>
                  <th className="py-2 px-3 font-semibold">Jenis</th>
                  <th className="py-2 px-3 font-semibold text-right">Rasio</th>
                  <th className="py-2 px-3 font-semibold">Status Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overtimeComplianceAudit.flaggedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(row.nik)}
                        className="font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        {row.name}
                      </button>
                      <p className="text-[11px] text-slate-500">{row.periodLabel} · {row.department}</p>
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{row.jenisLembur}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">
                      {row.paidHours}j / {row.hoursWithoutBreak}j ({row.paidMultiplier}x)
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {row.isFatZeroWage ? (
                        <span className="text-slate-700 font-medium">FAT (Upah Rp 0)</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Multiplier Menyimpang
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {overtimeComplianceAudit.flaggedRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-emerald-700 font-medium">
                      <CheckCircle2 className="w-4 h-4 inline mr-1.5" />
                      Seluruh transaksi lembur memenuhi rasio kepatuhan Kemenaker.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Borongan Performance Tracker & Audit Log REVISI */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-bold text-slate-900">Pelacak Kinerja Borongan (Produksi &amp; MPC)</h2>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              Produksi {formatIdrCompact(boronganSummary.produksiTotal)} · MPC {formatIdrCompact(boronganSummary.mpcTotal)}
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Tren pembayaran upah borongan harian/bulanan untuk unit Produksi ({boronganSummary.produksiWorkers} pekerja) dan MPC ({boronganSummary.mpcWorkers} pekerja)
          </p>
          <div className="h-56 mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={boronganSummary.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1_000_000)}Jt`}
                />
                <Tooltip formatter={(val) => formatIdr(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="produksi" name="Borongan Produksi" fill="#1e293b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="mpc" name="Borongan MPC" fill="#0d9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Pekerja Borongan</th>
                  <th className="py-2 px-3 font-semibold">Unit</th>
                  <th className="py-2 px-3 font-semibold text-right">Hari Aktif</th>
                  <th className="py-2 px-3 font-semibold text-right">Rata-rata/Hari</th>
                  <th className="py-2 px-3 font-semibold text-right">Total Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {boronganSummary.topWorkers.slice(0, 8).map((w) => (
                  <tr key={`${w.unit}-${w.workerName}`} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-medium text-slate-900">{w.workerName}</td>
                    <td className="py-2 px-3 text-slate-600">{w.unit}</td>
                    <td className="py-2 px-3 text-right font-mono">{w.activeDays} hr</td>
                    <td className="py-2 px-3 text-right font-mono">{formatIdr(w.avgPerDay)}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                      {formatIdr(w.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-bold text-slate-900">Audit Log REVISI (Koreksi Payroll &amp; Absensi)</h2>
            <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
              {revisionSummary.totalRecords} koreksi · {formatIdr(revisionSummary.totalAmount)}
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Riwayat penyesuaian unpaid overtime dan koreksi kehadiran lintas bulan
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-semibold">Periode</th>
                  <th className="py-2 px-3 font-semibold">Karyawan</th>
                  <th className="py-2 px-3 font-semibold">Keterangan</th>
                  <th className="py-2 px-3 font-semibold text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {revisionSummary.records.map((rv, idx) => (
                  <tr key={`${rv.periodKey}-${rv.employeeId}-${idx}`} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{rv.periodLabel}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(rv.employeeId)}
                        className="font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        {rv.name}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-slate-700">{rv.keterangan}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatIdr(rv.amount)}
                    </td>
                  </tr>
                ))}
                {revisionSummary.records.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Tidak ada transaksi revisi pada filter periode ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
