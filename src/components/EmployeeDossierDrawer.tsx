import React from 'react';
import { X, Calendar, Briefcase, Clock, Wallet, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  MasterDatabaseDataset,
  MonthlyReportDataset,
  NikAliasMap,
} from '../types/hrga';
import {
  extractMasterCatalogs,
  parseShiftGroup,
  resolveDepartmentSSoT,
  resolveEmploymentStatusSSoT,
} from '../parsers/schemaDetector';
import { resolveCanonicalNik } from '../engine/reconciliationEngine';
import { classifyPkwtUrgency } from '../engine/analyticsEngine';
import { formatDateId, formatIdr, formatIdrCompact, formatNumber } from '../utils/formatters';

interface EmployeeDossierDrawerProps {
  selectedNik: string | null;
  onClose: () => void;
  masterDb: MasterDatabaseDataset | null;
  monthlyReports: MonthlyReportDataset[];
  nikAliases: NikAliasMap;
}

export const EmployeeDossierDrawer: React.FC<EmployeeDossierDrawerProps> = ({
  selectedNik,
  onClose,
  masterDb,
  monthlyReports,
  nikAliases,
}) => {
  if (!selectedNik) return null;

  const canonicalTarget = resolveCanonicalNik(selectedNik, nikAliases);
  const allMaster = [...(masterDb?.activeEmployees ?? []), ...(masterDb?.resignedEmployees ?? [])];
  const masterEmp = allMaster.find(
    (e) => resolveCanonicalNik(e.employeeCode, nikAliases) === canonicalTarget
  );

  const sortedReports = [...monthlyReports].sort((a, b) => a.periodKey.localeCompare(b.periodKey));

  const payrollHistory = sortedReports.flatMap((r) =>
    r.payrollRecords.filter((p) => resolveCanonicalNik(p.employeeId, nikAliases) === canonicalTarget)
  );
  const attendanceHistory = sortedReports.flatMap((r) =>
    r.attendanceRecords.filter((a) => resolveCanonicalNik(a.nik, nikAliases) === canonicalTarget)
  );
  const overtimeHistory = sortedReports.flatMap((r) =>
    r.overtimeRecords.filter((o) => resolveCanonicalNik(o.nik, nikAliases) === canonicalTarget)
  );
  const boronganHistory = sortedReports.flatMap((r) =>
    [...r.boronganProduksi, ...r.boronganMpc].filter(
      (b) =>
        (b.matchedNik && resolveCanonicalNik(b.matchedNik, nikAliases) === canonicalTarget) ||
        (masterEmp && b.workerName.toLowerCase() === masterEmp.name.toLowerCase())
    )
  );

  const displayName =
    masterEmp?.name ||
    payrollHistory[0]?.name ||
    attendanceHistory[0]?.name ||
    overtimeHistory[0]?.name ||
    canonicalTarget;

  const { departments: canonicalDepartments, statuses: canonicalStatuses } = extractMasterCatalogs(masterDb);

  const displayDept = resolveDepartmentSSoT(
    payrollHistory[0]?.department || attendanceHistory[0]?.department || '',
    masterEmp,
    canonicalDepartments
  );

  const displayPosition =
    masterEmp?.jobPosition || payrollHistory[0]?.jobPosition || overtimeHistory[0]?.jobPosition || '-';

  const displayStatus = resolveEmploymentStatusSSoT(
    payrollHistory[0]?.employmentStatus || attendanceHistory[0]?.status || '',
    masterEmp,
    canonicalStatuses
  );

  const totalOtPaidHours = overtimeHistory.reduce((s, o) => s + o.paidHours, 0);
  const totalOtCost = overtimeHistory.reduce((s, o) => s + o.upahLembur, 0);
  const totalAlpa = attendanceHistory.reduce((s, a) => s + a.aDays, 0);
  const avgAttendance =
    attendanceHistory.length > 0
      ? attendanceHistory.reduce((s, a) => s + a.attendancePct, 0) / attendanceHistory.length
      : 0;
  const totalBorongan = boronganHistory.reduce((s, b) => s + b.totalAmount, 0);

  const trendChartData = payrollHistory.map((p) => ({
    periode: p.periodLabel.slice(0, 3),
    thp: p.takeHomePay,
    lembur: p.overtimePay,
    bruto: p.grossSalary,
  }));

  const pkwtUrgency = masterEmp?.employmentStatus === 'PKWT' ? classifyPkwtUrgency(masterEmp.deadlineDays) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Dossier Karyawan ${displayName}`}
    >
      <div className="bg-white w-full max-w-3xl h-full flex flex-col border-l border-slate-200 shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <span>NIK {canonicalTarget}</span>
              <span aria-hidden="true">·</span>
              <span>{displayDept}</span>
              <span aria-hidden="true">·</span>
              <span>{displayStatus}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1">{displayName}</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {displayPosition} · {masterEmp?.jobClassification || payrollHistory[0]?.jobClassification || '-'} ·{' '}
              {masterEmp?.workArea || 'Kapuk Plant'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dossier karyawan"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 border border-slate-200 rounded-md bg-slate-50/70">
              <p className="text-xs text-slate-500">Rata-Rata Kehadiran</p>
              <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {attendanceHistory.length > 0 ? `${avgAttendance.toFixed(1)}%` : '-'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">Alpa: {totalAlpa} hari</p>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-md bg-slate-50/70">
              <p className="text-xs text-slate-500">Total Lembur</p>
              <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatNumber(totalOtPaidHours, 1)} jam
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">{formatIdrCompact(totalOtCost)}</p>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-md bg-slate-50/70">
              <p className="text-xs text-slate-500">Masa Kerja</p>
              <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {masterEmp?.lengthOfServiceYears !== null && masterEmp?.lengthOfServiceYears !== undefined
                  ? `${masterEmp.lengthOfServiceYears} thn`
                  : '-'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Masuk: {formatDateId(masterEmp?.joinDate)}</p>
            </div>
            <div className="p-3.5 border border-slate-200 rounded-md bg-slate-50/70">
              <p className="text-xs text-slate-500">Kelengkapan Data</p>
              <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
                {masterEmp ? `${masterEmp.completenessScore}%` : 'Belum di Master'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {masterEmp?.missingFields.length
                  ? `Kurang: ${masterEmp.missingFields.join(', ')}`
                  : masterEmp
                    ? 'Lengkap'
                    : 'Perlu sinkronisasi'}
              </p>
            </div>
          </div>

          {/* PKWT Contract Countdown */}
          {masterEmp && masterEmp.employmentStatus === 'PKWT' && (
            <div className="p-4 border border-slate-200 rounded-md bg-white flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-slate-600 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">Status Kontrak PKWT</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Periode: {formatDateId(masterEmp.contractEffectiveDate)} s.d.{' '}
                    {formatDateId(masterEmp.contractDeadlineDate)}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={`text-xs font-semibold ${
                    pkwtUrgency === 'LEWAT JATUH TEMPO' || pkwtUrgency === 'KRITIS <= 30 HARI'
                      ? 'text-red-700'
                      : pkwtUrgency === 'WARNING 31-60 HARI'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {pkwtUrgency}
                </p>
                <p className="text-xs font-mono text-slate-600 tabular-nums mt-0.5">
                  {masterEmp.deadlineDays !== null ? `${masterEmp.deadlineDays} hari` : '-'}
                </p>
              </div>
            </div>
          )}

          {/* Profile Grid */}
          {masterEmp && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-slate-500" />
                Profil Personal &amp; Kepatuhan
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3 text-xs border-t border-b border-slate-200 py-4">
                <div>
                  <p className="text-slate-500">Gender / Usia</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {masterEmp.gender === 'L' ? 'Laki-laki' : masterEmp.gender === 'P' ? 'Perempuan' : '-'} ·{' '}
                    {masterEmp.age ?? '-'} thn
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pendidikan / Agama</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {masterEmp.education} · {masterEmp.religion}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Status PTKP / TER</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {masterEmp.statusPtkp} · {masterEmp.kategoriPph21}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Domisili</p>
                  <p className="font-medium text-slate-900 mt-0.5">{masterEmp.domicileCity}</p>
                </div>
                <div>
                  <p className="text-slate-500">Status Kepatuhan BPJS</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    Kes: {masterEmp.bpjsKesehatan ? 'Terdaftar' : 'Kosong'} · TK:{' '}
                    {masterEmp.bpjsKetenagakerjaan ? 'Terdaftar' : 'Kosong'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Bank / Skema Gaji</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {masterEmp.bank} · {masterEmp.salaryType}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Salary / THP Trend */}
          {trendChartData.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-500" />
                Tren Take Home Pay &amp; Lembur Bulanan
              </h3>
              {payrollHistory.every((p) => p.sourceType === 'FAT_CALCULATED') ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                  Karyawan ini tercatat dalam kategori <strong>Hitung di FAT</strong> (nominal gaji tidak dicantumkan di sheet Payroll HR, tetap dihitung pada headcount dan absensi).
                </div>
              ) : (
                <div className="h-48 border border-slate-200 rounded-md p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="periode" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        tickFormatter={(v) => `${Math.round(v / 1_000_000)}Jt`}
                      />
                      <Tooltip formatter={(val) => formatIdr(Number(val ?? 0))} />
                      <Area
                        type="monotone"
                        dataKey="thp"
                        name="Take Home Pay"
                        stroke="#1d4ed8"
                        fill="#dbeafe"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="lembur"
                        name="Upah Lembur"
                        stroke="#0f766e"
                        fill="#ccfbf1"
                        strokeWidth={1.5}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          )}

          {/* Monthly Attendance History */}
          {attendanceHistory.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Riwayat Kehadiran &amp; Shift</h3>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Periode</th>
                      <th className="py-2 px-3 font-semibold">Grup</th>
                      <th className="py-2 px-3 font-semibold text-right">S1/S2/S3</th>
                      <th className="py-2 px-3 font-semibold text-right">SD</th>
                      <th className="py-2 px-3 font-semibold text-right">S</th>
                      <th className="py-2 px-3 font-semibold text-right">I</th>
                      <th className="py-2 px-3 font-semibold text-right">A</th>
                      <th className="py-2 px-3 font-semibold text-right">KK</th>
                      <th className="py-2 px-3 font-semibold text-right">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {attendanceHistory.map((a, idx) => (
                      <tr key={`${a.periodKey}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-medium text-slate-900">{a.periodLabel}</td>
                        <td className="py-2 px-3 text-slate-600">
                          {parseShiftGroup(a.grup).normalizedLabel || '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700">
                          {a.shift1}/{a.shift2}/{a.shift3}
                        </td>
                        <td className="py-2 px-3 text-right">{a.sdDays}</td>
                        <td className="py-2 px-3 text-right">{a.sDays}</td>
                        <td className="py-2 px-3 text-right">{a.iDays}</td>
                        <td className={`py-2 px-3 text-right font-semibold ${a.aDays > 0 ? 'text-red-700' : 'text-slate-600'}`}>
                          {a.aDays}
                        </td>
                        <td className={`py-2 px-3 text-right font-semibold ${a.kkDays > 0 ? 'text-red-700' : 'text-slate-600'}`}>
                          {a.kkDays}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                          {a.attendancePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Overtime Log */}
          {overtimeHistory.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                Log Transaksi Lembur ({overtimeHistory.length} entri)
              </h3>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Tanggal</th>
                      <th className="py-2 px-3 font-semibold">Jenis</th>
                      <th className="py-2 px-3 font-semibold">Uraian Lembur</th>
                      <th className="py-2 px-3 font-semibold text-right">Aktual / Dibayar</th>
                      <th className="py-2 px-3 font-semibold text-right">Upah</th>
                      <th className="py-2 px-3 font-semibold">Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {overtimeHistory.slice(0, 20).map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">{o.tanggalIn}</td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{o.jenisLembur}</td>
                        <td className="py-2 px-3 text-slate-800 max-w-xs truncate" title={o.description}>
                          {o.description}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                          {o.hoursWithoutBreak}j / {o.paidHours}j ({o.paidMultiplier}x)
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
                          {o.isFatZeroWage ? 'FAT (Rp 0)' : formatIdr(o.upahLembur)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {o.isMultiplierCompliant ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sesuai
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Cek Rasio
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Borongan History if applicable */}
          {totalBorongan > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">
                Riwayat Borongan ({formatIdr(totalBorongan)})
              </h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {boronganHistory.map((b, idx) => (
                  <div key={`${b.periodKey}-${idx}`} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span>
                      {b.periodLabel} · Borongan {b.unit} ({b.activeDays} hari aktif)
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatIdr(b.totalAmount)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
