import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Users,
  UserCheck,
  TrendingDown,
  Activity,
  ShieldCheck,
  Clock,
  Wallet,
  Building,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import type { AnalyticsSnapshot } from '../../types/hrga';
import { formatIdr, formatIdrCompact, formatNumber } from '../../utils/formatters';

interface ExecutiveOverviewTabProps {
  analytics: AnalyticsSnapshot;
  onSelectEmployee: (nik: string) => void;
}

export const ExecutiveOverviewTab: React.FC<ExecutiveOverviewTabProps> = ({
  analytics,
  onSelectEmployee,
}) => {
  const { kpis } = analytics;

  const renderDelta = (val: number | null, suffix = '%', invertGood = false) => {
    if (val === null) return <span className="text-xs text-slate-400">Baseline periode</span>;
    const isPositive = val > 0;
    const isGood = invertGood ? !isPositive : isPositive;
    const colorClass = val === 0 ? 'text-slate-500' : isGood ? 'text-emerald-700' : 'text-red-700';
    return (
      <span className={`inline-flex items-center gap-0.5 text-xs font-mono font-medium tabular-nums ${colorClass}`}>
        {isPositive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
        {isPositive ? '+' : ''}
        {val}
        {suffix} MoM
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 8 Executive KPI Scorecards */}
      <section aria-label="Ringkasan 8 KPI Eksekutif">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* KPI 1 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Active Headcount Akhir</span>
              <Users className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatNumber(kpis.activeHeadcountEnd)} <span className="text-sm font-sans font-normal text-slate-500">org</span>
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
              <span>HR {kpis.hrPayrollHeadcount} · FAT {kpis.fatPayrollHeadcount} · Office {kpis.officeNonPlantHeadcount}</span>
              {renderDelta(kpis.headcountDeltaMoM, ' org')}
            </div>
          </div>

          {/* KPI 2 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Rekrutmen &amp; Terminasi</span>
              <UserCheck className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              <span className="text-emerald-700">+{formatNumber(kpis.totalJoins)}</span>{' '}
              <span className="text-slate-300 font-normal">/</span>{' '}
              <span className="text-red-700">-{formatNumber(kpis.totalExits)}</span>
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>Voluntary: {kpis.voluntaryExits}</span>
              <span>Kontrak/Lain: {kpis.involuntaryExits}</span>
            </div>
          </div>

          {/* KPI 3 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Annualized Turnover Rate</span>
              <TrendingDown className="w-4 h-4 text-slate-400" />
            </div>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                kpis.annualizedTurnoverRate >= 15 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {kpis.annualizedTurnoverRate.toFixed(2)}%
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>Early &lt;1 Thn: {kpis.earlyAttritionRate.toFixed(1)}%</span>
              <span className="text-emerald-700 font-medium">Retensi {kpis.retentionRate.toFixed(1)}%</span>
            </div>
          </div>

          {/* KPI 4 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Tingkat Kehadiran Rata-Rata</span>
              <Activity className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {kpis.avgAttendancePct.toFixed(2)}%
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span className={kpis.totalAlpaDays > 0 ? 'text-red-700 font-medium' : ''}>
                Total Alpa (A): {formatNumber(kpis.totalAlpaDays)} hr
              </span>
              {renderDelta(kpis.attendanceDeltaMoM, '%')}
            </div>
          </div>

          {/* KPI 5 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Kecelakaan Kerja (K3 / KK)</span>
              <ShieldCheck className="w-4 h-4 text-slate-400" />
            </div>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                kpis.totalKkIncidents === 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatNumber(kpis.totalKkIncidents)}{' '}
              <span className="text-sm font-sans font-normal text-slate-500">hari KK</span>
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>{kpis.totalKkIncidents === 0 ? 'Status: Zero Accident' : `${analytics.safetyLogs.length} kejadian tercatat`}</span>
              <span className="font-mono tabular-nums">Target: 0</span>
            </div>
          </div>

          {/* KPI 6 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Jam &amp; Biaya Lembur Dibayar</span>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatIdrCompact(kpis.totalOvertimeCost)}
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>{formatNumber(kpis.totalOvertimeHoursPaid, 1)} jam dibayar</span>
              {renderDelta(kpis.overtimeCostDeltaMoM, '%', true)}
            </div>
          </div>

          {/* KPI 7 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Payroll Bruto &amp; Take Home Pay</span>
              <Wallet className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatIdrCompact(kpis.totalGrossPayroll)}
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>THP: {formatIdrCompact(kpis.totalTakeHomePay)}</span>
              {renderDelta(kpis.payrollDeltaMoM, '%', true)}
            </div>
          </div>

          {/* KPI 8 */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium">Statutory Perusahaan (BPJS)</span>
              <Building className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatIdrCompact(kpis.totalStatutoryCompany)}
            </p>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>Pot. Barang Hilang:</span>
              <span className="font-mono font-medium text-slate-800">
                {formatIdrCompact(kpis.totalPotonganBarangHilang)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Row 1 of Charts: Headcount In/Out Combo + Department Classification Stacked Bar */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              Tren Bulanan Headcount, Rekrutmen (Masuk) &amp; Terminasi (Keluar)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Konsolidasi 3 sinyal mutasi (Master DB, Sheet Resign, dan Cohort Presence Diffing)
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar yAxisId="right" dataKey="joins" name="Masuk (Join)" fill="#16a34a" radius={[3, 3, 0, 0]} barSize={14} />
                <Bar yAxisId="right" dataKey="exits" name="Keluar (Exit)" fill="#dc2626" radius={[3, 3, 0, 0]} barSize={14} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="activeHeadcount"
                  name="Active Headcount"
                  stroke="#0f172a"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-900">
              Sebaran Headcount per Departemen &amp; Klasifikasi Biaya Tenaga Kerja
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Segmentasi Direct Labour, Indirect Labour, dan OPEX sesuai Cost Center Kapuk Plant
            </p>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.departmentBreakdown} layout="vertical" margin={{ left: 12, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis dataKey="department" type="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="direct" name="DIRECT LABOUR" stackId="a" fill="#1d4ed8" />
                <Bar dataKey="indirect" name="INDIRECT" stackId="a" fill="#0f766e" />
                <Bar dataKey="opex" name="OPEX" stackId="a" fill="#64748b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 2 of Charts: Monthly Payroll Cost Breakdown vs Overtime + Status & PTKP Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Struktur Beban Payroll Bulanan vs Tren Lembur (IDR)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Komponen Gaji Pokok, Insentif, Lembur, dan BPJS Perusahaan · Rata-rata Gapok HR Non-FAT:{' '}
                <span className="font-mono font-semibold text-slate-700">{formatIdr(kpis.avgHrBasicSalary)}</span>
              </p>
              <p className="text-xs text-blue-800 mt-1 font-medium tabular-nums">
                Rekonsiliasi Lembur (PAYROLL ↔ LEMBUR): Total Biaya{' '}
                <span className="font-mono font-semibold">{formatIdr(kpis.totalOvertimeCost)}</span> ·{' '}
                <span className="font-mono font-semibold">{formatNumber(kpis.totalOvertimeHoursPaid, 1)} jam</span>{' '}
                dibayar
                {kpis.overtimeReconciledCount > 0
                  ? ` (${kpis.overtimeReconciledCount} baris otomatis dilengkapi dari sheet LEMBUR)`
                  : ''}
              </p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1_000_000)}Jt`}
                />
                <Tooltip formatter={(val) => formatIdr(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="basicSalary" name="Gaji Pokok" stackId="cost" fill="#1e293b" />
                <Bar dataKey="insentif" name="Insentif" stackId="cost" fill="#475569" />
                <Bar dataKey="companyBpjsTotal" name="BPJS Perusahaan" stackId="cost" fill="#0d9488" />
                <Bar dataKey="overtimePay" name="Biaya Lembur" stackId="cost" fill="#1d4ed8" />
                <Line
                  type="monotone"
                  dataKey="overtimePay"
                  name="Tren Lembur"
                  stroke="#d97706"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-1">
              Status Kerja &amp; Profil Pajak PTKP / TER
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Komposisi kontrak aktif &amp; kelompok pemotongan PPh21 TER
            </p>

            <div className="space-y-2.5 mb-6">
              {analytics.statusDistribution.map((s) => (
                <div key={s.status}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800">{s.status}</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {s.count} org ({s.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-800 rounded-full"
                      style={{ width: `${Math.min(100, s.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-700 mb-2.5">Distribusi PTKP / Kategori TER</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
              {analytics.ptkpDistribution.slice(0, 8).map((p) => (
                <div key={p.ptkp} className="flex items-center justify-between py-0.5">
                  <span className="text-slate-600">
                    {p.ptkp} <span className="text-[11px] text-slate-400">({p.kategori})</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900">{p.count}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Statutory Breakdown & Recent Movements Table */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Rincian Beban Statutory Perusahaan</h2>
          <p className="text-xs text-slate-500 mb-4">Akumulasi kontribusi wajib perusahaan pada periode aktif</p>
          <dl className="divide-y divide-slate-100 text-xs tabular-nums">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-600">BPJS Kesehatan Perusahaan (4%)</dt>
              <dd className="font-mono font-semibold text-slate-900">{formatIdr(kpis.bpjsKesCompany)}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-600">JHT Perusahaan (3,7%)</dt>
              <dd className="font-mono font-semibold text-slate-900">{formatIdr(kpis.jhtCompany)}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-600">JKK (0,89%)</dt>
              <dd className="font-mono font-semibold text-slate-900">{formatIdr(kpis.jkkCompany)}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-slate-600">JKM (0,3%)</dt>
              <dd className="font-mono font-semibold text-slate-900">{formatIdr(kpis.jkmCompany)}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between font-semibold bg-slate-50 px-2 -mx-2 rounded">
              <dt className="text-slate-900">Total Beban Statutory</dt>
              <dd className="font-mono text-blue-800">{formatIdr(kpis.totalStatutoryCompany)}</dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Log Mutasi Masuk &amp; Keluar Terbaru</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik baris karyawan untuk membuka Employee 360° Dossier
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {analytics.movements.length} total mutasi
            </span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Periode</th>
                  <th className="py-2 px-3 font-semibold">Tipe</th>
                  <th className="py-2 px-3 font-semibold">NIK / Nama</th>
                  <th className="py-2 px-3 font-semibold">Departemen</th>
                  <th className="py-2 px-3 font-semibold">Sinyal</th>
                  <th className="py-2 px-3 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.movements.slice(-8).reverse().map((mv, idx) => (
                  <tr key={`${mv.periodKey}-${mv.nik}-${idx}`} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{mv.periodLabel}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          mv.type === 'JOIN' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {mv.type === 'JOIN' ? 'Masuk' : 'Keluar'}
                      </span>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(mv.nik)}
                        className="text-left hover:text-blue-700 cursor-pointer"
                      >
                        <span className="font-mono text-slate-500 mr-1.5">{mv.nik}</span>
                        <span className="font-medium text-slate-900 underline-offset-2 hover:underline">
                          {mv.name}
                        </span>
                      </button>
                    </td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{mv.department}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {mv.signalSource}
                    </td>
                    <td className="py-2 px-3 text-slate-600 max-w-xs truncate">{mv.reason}</td>
                  </tr>
                ))}
                {analytics.movements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      Tidak ada mutasi pada filter periode ini.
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
