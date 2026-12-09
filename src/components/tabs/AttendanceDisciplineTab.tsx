import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { AnalyticsSnapshot } from '../../types/hrga';
import { formatIdr, formatNumber } from '../../utils/formatters';

interface AttendanceDisciplineTabProps {
  analytics: AnalyticsSnapshot;
  onSelectEmployee: (nik: string) => void;
}

export const AttendanceDisciplineTab: React.FC<AttendanceDisciplineTabProps> = ({
  analytics,
  onSelectEmployee,
}) => {
  const shiftData = [
    { name: 'Shift 1 (Pagi)', hari: analytics.shiftDistribution.shift1 },
    { name: 'Shift 2 (Siang)', hari: analytics.shiftDistribution.shift2 },
    { name: 'Shift 3 (Malam)', hari: analytics.shiftDistribution.shift3 },
    { name: '½ Hari (D)', hari: analytics.shiftDistribution.halfDay },
  ];

  return (
    <div className="space-y-6">
      {/* Row 1: Monthly Attendance Trend & Shift 1/2/3 Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Tren Persentase Kehadiran Bulanan (%)</h2>
          <p className="text-xs text-slate-500 mb-4">
            Rata-rata periode aktif: <span className="font-mono font-semibold text-slate-800">{analytics.kpis.avgAttendancePct.toFixed(2)}%</span> · Total Alpa:{' '}
            <span className="font-mono font-semibold text-red-700">{analytics.kpis.totalAlpaDays} hari</span>
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[85, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <Tooltip formatter={(val) => `${Number(val ?? 0)}%`} />
                <Line
                  type="monotone"
                  dataKey="attendancePct"
                  name="% Kehadiran"
                  stroke="#1d4ed8"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Distribusi Hari Kerja Shift 1, Shift 2 &amp; Shift 3</h2>
          <p className="text-xs text-slate-500 mb-4">
            Total hari kerja aktual seluruh regu produksi dan operasional Kapuk Plant
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shiftData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val) => `${formatNumber(Number(val ?? 0))} hari-orang`} />
                <Bar dataKey="hari" name="Total Hari Kerja" fill="#0f172a" radius={[3, 3, 0, 0]} barSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 2: Group A/B/C Comparison + K3 Safety Log */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Perbandingan Performa Grup Shift (A / B / C)</h2>
          <p className="text-xs text-slate-500 mb-4">Kehadiran, Alpa, Sakit, Izin, dan K3 per regu shift</p>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Grup</th>
                  <th className="py-2 px-3 font-semibold text-right">Karyawan</th>
                  <th className="py-2 px-3 font-semibold text-right">% Hadir</th>
                  <th className="py-2 px-3 font-semibold text-right">Alpa (A)</th>
                  <th className="py-2 px-3 font-semibold text-right">Sakit</th>
                  <th className="py-2 px-3 font-semibold text-right">Izin</th>
                  <th className="py-2 px-3 font-semibold text-right">KK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.groupAttendance.map((g) => (
                  <tr key={g.grup} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">{g.grup}</td>
                    <td className="py-2 px-3 text-right font-mono">{g.headcount}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                      {g.avgAttendancePct.toFixed(2)}%
                    </td>
                    <td className={`py-2 px-3 text-right font-mono font-semibold ${g.alpa > 0 ? 'text-red-700' : ''}`}>
                      {g.alpa}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{g.sakit}</td>
                    <td className="py-2 px-3 text-right font-mono">{g.izin}</td>
                    <td className={`py-2 px-3 text-right font-mono font-semibold ${g.kk > 0 ? 'text-red-700' : ''}`}>
                      {g.kk}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-bold text-slate-900">Log Keselamatan &amp; Kecelakaan Kerja (K3 / KK)</h2>
            {analytics.safetyLogs.length === 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                Zero Accident
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                <ShieldAlert className="w-4 h-4" />
                {analytics.kpis.totalKkIncidents} Hari KK
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Pencatatan insiden Kecelakaan Kerja (kolom KK pada ABSENSI) untuk laporan P2K3
          </p>

          {analytics.safetyLogs.length === 0 ? (
            <div className="p-6 bg-emerald-50/60 border border-emerald-200 rounded-md text-center">
              <ShieldCheck className="w-7 h-7 text-emerald-700 mx-auto mb-2" />
              <p className="text-sm font-semibold text-emerald-900">Zero Accident Tercapai</p>
              <p className="text-xs text-emerald-700 mt-1">
                Tidak ada hari kehilangan kerja akibat Kecelakaan Kerja (KK) pada filter periode ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Periode</th>
                    <th className="py-2 px-3 font-semibold">Karyawan</th>
                    <th className="py-2 px-3 font-semibold">Departemen / Grup</th>
                    <th className="py-2 px-3 font-semibold text-right">Hari KK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.safetyLogs.map((log, idx) => (
                    <tr key={`${log.nik}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-slate-600">{log.periodLabel}</td>
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => onSelectEmployee(log.nik)}
                          className="font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer"
                        >
                          {log.name}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        {log.department} · Grup {log.grup}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-red-700">
                        {log.kkDays} hr
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Department Absenteeism Breakdown Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-1">
          Rincian Ketidakhadiran per Departemen (SD, S, I, A, CT, ½ Hari)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Perbandingan hari sakit dokter (SD), sakit tanpa surat (S), izin (I), alpa (A), cuti (CT), dan setengah hari (D)
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.departmentAbsenteeism}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="a" name="Alpa (A)" stackId="abs" fill="#dc2626" />
              <Bar dataKey="s" name="Sakit Tanpa Surat (S)" stackId="abs" fill="#d97706" />
              <Bar dataKey="i" name="Izin (I)" stackId="abs" fill="#64748b" />
              <Bar dataKey="sd" name="Sakit Dokter (SD)" stackId="abs" fill="#0284c7" />
              <Bar dataKey="ct" name="Cuti (CT)" stackId="abs" fill="#0d9488" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bradford Factor / Chronic Absenteeism Watchlist */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Bradford Factor &amp; Watchlist Ketidakhadiran Kronis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Peringkat berbasis rumus Bradford (S² × D), hari Alpa (A), Sakit Tanpa Surat (S), dan dampak Potongan Kehadiran (IDR)
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {analytics.bradfordWatchlist.length} karyawan terpantau
          </span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">NIK / Nama</th>
                <th className="py-2.5 px-3 font-semibold">Departemen</th>
                <th className="py-2.5 px-3 font-semibold text-right">Alpa (A)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Sakit (S)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Izin (I)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Skor Bradford</th>
                <th className="py-2.5 px-3 font-semibold text-right">Potongan Kehadiran</th>
                <th className="py-2.5 px-3 font-semibold text-right">% Hadir</th>
                <th className="py-2.5 px-3 font-semibold">Level Risiko</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.bradfordWatchlist.slice(0, 20).map((w) => (
                <tr key={w.nik} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectEmployee(w.nik)}
                      className="text-left hover:text-blue-700 cursor-pointer"
                    >
                      <span className="font-mono text-slate-500 mr-1.5">{w.nik}</span>
                      <span className="font-semibold text-slate-900 hover:underline underline-offset-2">
                        {w.name}
                      </span>
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{w.department}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-red-700">{w.alpaDays}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{w.sakitNoNoteDays}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{w.izinDays}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                    {formatNumber(w.bradfordScore)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatIdr(w.potonganKehadiranIdr)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">{w.attendancePct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        w.riskLevel === 'KRITIS'
                          ? 'text-red-700'
                          : w.riskLevel === 'TINGGI'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {w.riskLevel === 'KRITIS' && <AlertTriangle className="w-3.5 h-3.5" />}
                      {w.riskLevel}
                    </span>
                  </td>
                </tr>
              ))}
              {analytics.bradfordWatchlist.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Tidak ada pelanggaran ketidakhadiran pada filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
