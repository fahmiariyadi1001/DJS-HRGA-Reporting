import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  ComposedChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ShieldAlert, ShieldCheck, AlertTriangle, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import type { AnalyticsSnapshot } from '../../types/hrga';
import { formatIdr, formatNumber } from '../../utils/formatters';

interface AttendanceDisciplineTabProps {
  analytics: AnalyticsSnapshot;
  onSelectEmployee: (nik: string) => void;
}

type DeptAttendanceSortKey =
  | 'department'
  | 'employeeCount'
  | 'targetWorkDays'
  | 'actualWorkDays'
  | 'attendancePct'
  | 'shift1'
  | 'shift2'
  | 'shift3'
  | 'ct'
  | 'sd'
  | 's'
  | 'i'
  | 'a'
  | 'kk'
  | 'totalPotonganDays';

export const AttendanceDisciplineTab: React.FC<AttendanceDisciplineTabProps> = ({
  analytics,
  onSelectEmployee,
}) => {
  const [shiftViewMode, setShiftViewMode] = useState<'SUMMARY' | 'SUBGROUP'>('SUMMARY');
  const [sortKey, setSortKey] = useState<DeptAttendanceSortKey>('employeeCount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const shiftData = [
    { name: 'Shift 1 (Pagi)', hari: analytics.shiftDistribution.shift1 },
    { name: 'Shift 2 (Siang)', hari: analytics.shiftDistribution.shift2 },
    { name: 'Shift 3 (Malam)', hari: analytics.shiftDistribution.shift3 },
    { name: '½ Hari (D)', hari: analytics.shiftDistribution.halfDay },
  ];

  const handleSort = (key: DeptAttendanceSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'department' ? 'asc' : 'desc');
    }
  };

  const sortedDepartmentAttendance = useMemo(() => {
    const rows = [...analytics.departmentAttendance];
    rows.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      const numA = Number(valA);
      const numB = Number(valB);
      return sortDir === 'asc' ? numA - numB : numB - numA;
    });
    return rows;
  }, [analytics.departmentAttendance, sortKey, sortDir]);

  const deptAttendanceTotals = useMemo(() => {
    const rows = analytics.departmentAttendance;
    const employeeCount = rows.reduce((s, r) => s + r.employeeCount, 0);
    const targetWorkDays = rows.reduce((s, r) => s + r.targetWorkDays, 0);
    const actualWorkDays = rows.reduce((s, r) => s + r.actualWorkDays, 0);
    const attendancePct =
      targetWorkDays > 0
        ? Number(((actualWorkDays / targetWorkDays) * 100).toFixed(2))
        : rows.length > 0
          ? Number((rows.reduce((s, r) => s + r.attendancePct, 0) / rows.length).toFixed(2))
          : 0;
    return {
      employeeCount,
      targetWorkDays,
      actualWorkDays,
      attendancePct,
      shift1: rows.reduce((s, r) => s + r.shift1, 0),
      shift2: rows.reduce((s, r) => s + r.shift2, 0),
      shift3: rows.reduce((s, r) => s + r.shift3, 0),
      ct: rows.reduce((s, r) => s + r.ct, 0),
      sd: rows.reduce((s, r) => s + r.sd, 0),
      s: rows.reduce((s, r) => s + r.s, 0),
      i: rows.reduce((s, r) => s + r.i, 0),
      a: rows.reduce((s, r) => s + r.a, 0),
      kk: rows.reduce((s, r) => s + r.kk, 0),
      totalPotonganDays: rows.reduce((s, r) => s + r.totalPotonganDays, 0),
    };
  }, [analytics.departmentAttendance]);

  const activeShiftRows =
    shiftViewMode === 'SUMMARY' ? analytics.groupAttendance : analytics.groupAttendanceSubgroups;

  const hasSubgroups =
    analytics.groupAttendanceSubgroups.length > analytics.groupAttendance.length ||
    analytics.groupAttendanceSubgroups.some((s) => s.subGroup !== 'Reguler' && s.subGroup !== '');

  const renderSortIcon = (key: DeptAttendanceSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-700 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-700 shrink-0" />
    );
  };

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

      {/* Prominent Section: Statistik & Rekapitulasi Kehadiran per Departemen */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Statistik &amp; Rekapitulasi Kehadiran per Departemen
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan tingkat kehadiran (%) dan total ketidakhadiran per departemen sesuai Master Database Karyawan
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {analytics.departmentAttendance.length} departemen aktif
          </span>
        </div>

        {/* Grouped Bar Chart: % Kehadiran vs Total Ketidakhadiran */}
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={analytics.departmentAttendance} margin={{ top: 8, right: 16, left: 4, bottom: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="department"
                tick={{ fontSize: 11, fill: '#334155' }}
                interval={0}
                angle={analytics.departmentAttendance.length > 7 ? -20 : 0}
                textAnchor={analytics.departmentAttendance.length > 7 ? 'end' : 'middle'}
                height={analytics.departmentAttendance.length > 7 ? 56 : 32}
              />
              <YAxis
                yAxisId="left"
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 11, fill: '#1d4ed8' }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#dc2626' }}
              />
              <Tooltip
                formatter={(val, name) =>
                  String(name).includes('%')
                    ? `${Number(val ?? 0).toFixed(2)}%`
                    : `${formatNumber(Number(val ?? 0))} hari`
                }
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                yAxisId="left"
                dataKey="attendancePct"
                name="% Kehadiran"
                fill="#1d4ed8"
                radius={[3, 3, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                yAxisId="right"
                dataKey="totalAbsenceDays"
                name="Total Ketidakhadiran (Hari)"
                fill="#dc2626"
                radius={[3, 3, 0, 0]}
                maxBarSize={32}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Sortable 15-Column Summary Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                {(
                  [
                    { key: 'department', label: 'Departemen', align: 'left' },
                    { key: 'employeeCount', label: 'Jumlah Karyawan', align: 'right' },
                    { key: 'targetWorkDays', label: 'Target Hari Kerja', align: 'right' },
                    { key: 'actualWorkDays', label: 'Actual Hari Kerja', align: 'right' },
                    { key: 'attendancePct', label: '% Kehadiran', align: 'right' },
                    { key: 'shift1', label: 'Shift 1', align: 'right' },
                    { key: 'shift2', label: 'Shift 2', align: 'right' },
                    { key: 'shift3', label: 'Shift 3', align: 'right' },
                    { key: 'ct', label: 'Cuti (CT)', align: 'right' },
                    { key: 'sd', label: 'Sakit Dokter (SD)', align: 'right' },
                    { key: 's', label: 'Sakit Potong (S)', align: 'right' },
                    { key: 'i', label: 'Izin (I)', align: 'right' },
                    { key: 'a', label: 'Alpa (A)', align: 'right' },
                    { key: 'kk', label: 'Kecelakaan Kerja (KK)', align: 'right' },
                    { key: 'totalPotonganDays', label: 'Total Hari Potongan', align: 'right' },
                  ] as Array<{ key: DeptAttendanceSortKey; label: string; align: 'left' | 'right' }>
                ).map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-2.5 font-semibold whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.key === 'department' ? 'sticky left-0 z-10 bg-slate-50 border-r border-slate-200' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ${
                        col.align === 'right' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <span>{col.label}</span>
                      {renderSortIcon(col.key)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedDepartmentAttendance.map((row) => (
                <tr key={row.department} className="group hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-semibold text-slate-900 whitespace-nowrap sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-100">
                    {row.department}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.employeeCount)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.targetWorkDays)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.actualWorkDays)}</td>
                  <td
                    className={`py-2 px-2.5 text-right font-mono font-semibold ${
                      row.attendancePct < 92 ? 'text-amber-700' : 'text-slate-900'
                    }`}
                  >
                    {row.attendancePct.toFixed(2)}%
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.shift1)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.shift2)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.shift3)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.ct)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.sd)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.s)}</td>
                  <td className="py-2 px-2.5 text-right font-mono">{formatNumber(row.i)}</td>
                  <td
                    className={`py-2 px-2.5 text-right font-mono font-semibold ${
                      row.a > 0 ? 'text-red-700' : 'text-slate-700'
                    }`}
                  >
                    {formatNumber(row.a)}
                  </td>
                  <td
                    className={`py-2 px-2.5 text-right font-mono font-semibold ${
                      row.kk > 0 ? 'text-red-700' : 'text-slate-700'
                    }`}
                  >
                    {formatNumber(row.kk)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono font-semibold text-slate-900">
                    {formatNumber(row.totalPotonganDays)}
                  </td>
                </tr>
              ))}
              {sortedDepartmentAttendance.length === 0 && (
                <tr>
                  <td colSpan={15} className="py-8 text-center text-slate-400">
                    Tidak ada data kehadiran departemen pada filter periode ini.
                  </td>
                </tr>
              )}
            </tbody>
            {sortedDepartmentAttendance.length > 0 && (
              <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-900">
                <tr>
                  <td className="py-2.5 px-2.5 whitespace-nowrap sticky left-0 z-10 bg-slate-50 border-r border-slate-200">
                    Total / Rata-rata
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.employeeCount)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.targetWorkDays)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.actualWorkDays)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono text-blue-800">
                    {deptAttendanceTotals.attendancePct.toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.shift1)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.shift2)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.shift3)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.ct)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.sd)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.s)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.i)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono text-red-700">
                    {formatNumber(deptAttendanceTotals.a)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono text-red-700">
                    {formatNumber(deptAttendanceTotals.kk)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono">
                    {formatNumber(deptAttendanceTotals.totalPotonganDays)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Row 2: Group A/B/C Comparison + K3 Safety Log */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Perbandingan Performa Grup Shift (A / B / C)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya regu shift A, B, dan C (entri non-shift seperti Admin, OPEX, GA, Engineering dikecualikan)
              </p>
            </div>
            {hasSubgroups && (
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setShiftViewMode('SUMMARY')}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                    shiftViewMode === 'SUMMARY'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Total A / B / C
                </button>
                <button
                  type="button"
                  onClick={() => setShiftViewMode('SUBGROUP')}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                    shiftViewMode === 'SUBGROUP'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rincian Sub-Grup
                </button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">
                    {shiftViewMode === 'SUMMARY' ? 'Grup Shift' : 'Sub-Grup Shift'}
                  </th>
                  <th className="py-2 px-3 font-semibold text-right">Karyawan</th>
                  <th className="py-2 px-3 font-semibold text-right">% Hadir</th>
                  <th className="py-2 px-3 font-semibold text-right">Alpa (A)</th>
                  <th className="py-2 px-3 font-semibold text-right">Sakit</th>
                  <th className="py-2 px-3 font-semibold text-right">Izin</th>
                  <th className="py-2 px-3 font-semibold text-right">KK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeShiftRows.map((g) => (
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
                {activeShiftRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400">
                      Tidak ada data regu shift A / B / C pada filter ini.
                    </td>
                  </tr>
                )}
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
                        {log.department}
                        {log.grup ? ` · Grup ${log.grup}` : ''}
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

      {/* Department Absenteeism Breakdown Chart (Horizontal with 140px Y-axis width) */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-1">
          Rincian Ketidakhadiran per Departemen (SD, S, I, A, CT)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Perbandingan hari sakit dokter (SD), sakit tanpa surat (S), izin (I), alpa (A), dan cuti (CT) per departemen Master DB
        </p>
        <div style={{ height: Math.max(280, analytics.departmentAbsenteeism.length * 34 + 60) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.departmentAbsenteeism} layout="vertical" margin={{ left: 12, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis dataKey="department" type="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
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
