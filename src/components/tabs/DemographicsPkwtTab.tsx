import React, { useMemo, useState } from 'react';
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
import { ArrowUpDown, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { AnalyticsSnapshot } from '../../types/hrga';
import { formatDateId } from '../../utils/formatters';

interface DemographicsPkwtTabProps {
  analytics: AnalyticsSnapshot;
  onSelectEmployee: (nik: string) => void;
}

export const DemographicsPkwtTab: React.FC<DemographicsPkwtTabProps> = ({
  analytics,
  onSelectEmployee,
}) => {
  const [urgencyFilter, setUrgencyFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<'days' | 'dept' | 'name'>('days');
  const [sortAsc, setSortAsc] = useState(true);

  const urgencyCounts = useMemo(() => {
    const counts = {
      overdue: 0,
      critical: 0,
      warning: 0,
      safe: 0,
    };
    for (const item of analytics.pkwtRadar) {
      if (item.urgency === 'LEWAT JATUH TEMPO') counts.overdue++;
      else if (item.urgency === 'KRITIS <= 30 HARI') counts.critical++;
      else if (item.urgency === 'WARNING 31-60 HARI') counts.warning++;
      else counts.safe++;
    }
    return counts;
  }, [analytics.pkwtRadar]);

  const filteredPkwt = useMemo(() => {
    const list = analytics.pkwtRadar.filter((p) => {
      if (urgencyFilter === 'ALL') return true;
      return p.urgency === urgencyFilter;
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'days') {
        cmp = (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999);
      } else if (sortField === 'dept') {
        cmp = a.employee.department.localeCompare(b.employee.department);
      } else {
        cmp = a.employee.name.localeCompare(b.employee.name);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [analytics.pkwtRadar, urgencyFilter, sortField, sortAsc]);

  const toggleSort = (field: 'days' | 'dept' | 'name') => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Age Pyramid & Tenure Cohorts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Piramida Usia &amp; Komposisi Gender</h2>
          <p className="text-xs text-slate-500 mb-4">
            {analytics.genderDistribution.map((g) => `${g.label}: ${g.count} org`).join(' · ')}
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.ageDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="male" name="Laki-laki" fill="#1e293b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="female" name="Perempuan" fill="#2563eb" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Kohort Masa Kerja (Length of Service)</h2>
          <p className="text-xs text-slate-500 mb-4">
            Distribusi pengalaman kerja tenaga kerja aktif (&lt;1 Thn hingga &gt;5 Thn)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.tenureDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="cohort" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" name="Jumlah Karyawan" fill="#0f766e" radius={[3, 3, 0, 0]} barSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Row 2: Domicile, Religion & Database Completeness Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Distribusi Domisili KTP</h2>
          <p className="text-xs text-slate-500 mb-4">Hasil ekstraksi kota/kabupaten dari alamat KTP</p>
          <div className="space-y-2.5 text-xs tabular-nums">
            {analytics.domicileDistribution.slice(0, 7).map((d) => {
              const maxVal = analytics.domicileDistribution[0]?.count || 1;
              return (
                <div key={d.city}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-slate-700 font-medium">{d.city}</span>
                    <span className="font-mono text-slate-900 font-semibold">{d.count} org</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 rounded-full"
                      style={{ width: `${Math.round((d.count / maxVal) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-1">Komposisi Agama</h2>
          <p className="text-xs text-slate-500 mb-4">Referensi perencanaan THR keagamaan &amp; jadwal hari besar</p>
          <div className="divide-y divide-slate-100 text-xs tabular-nums">
            {analytics.religionDistribution.map((r) => (
              <div key={r.label} className="py-2 flex items-center justify-between">
                <span className="text-slate-700">{r.label}</span>
                <span className="font-mono font-semibold text-slate-900">{r.count} org</span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-sm font-bold text-slate-900">Audit Kelengkapan Database</h2>
            <span className="font-mono text-sm font-bold text-blue-800 tabular-nums">
              {analytics.completenessAvg}%
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Kelengkapan 7 atribut wajib (NPWP, BPJS Kes/TK, Pendidikan, Nikah, Kontak Darurat, Tgl Masuk)
          </p>
          <div className="space-y-2.5 text-xs tabular-nums">
            {analytics.departmentBreakdown.map((dept) => (
              <div key={dept.department}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-700 font-medium truncate">{dept.department}</span>
                  <span
                    className={`font-mono font-semibold ${
                      dept.completenessAvg < 85
                        ? 'text-red-700'
                        : dept.completenessAvg < 95
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {dept.completenessAvg}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      dept.completenessAvg < 85
                        ? 'bg-red-600'
                        : dept.completenessAvg < 95
                          ? 'bg-amber-600'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${dept.completenessAvg}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* PKWT Contract Expiry Radar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Radar Jatuh Tempo Kontrak PKWT</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pemantauan sisa hari kontrak untuk mencegah risiko peralihan status demi hukum (PP 35/2021) · Klik karyawan untuk detail 360°
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {[
              { key: 'ALL', label: `Semua (${analytics.pkwtRadar.length})` },
              { key: 'LEWAT JATUH TEMPO', label: `Lewat (${urgencyCounts.overdue})` },
              { key: 'KRITIS <= 30 HARI', label: `Kritis ≤30h (${urgencyCounts.critical})` },
              { key: 'WARNING 31-60 HARI', label: `Warning 31–60h (${urgencyCounts.warning})` },
              { key: 'AMAN > 60 HARI', label: `Aman >60h (${urgencyCounts.safe})` },
            ].map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setUrgencyFilter(btn.key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  urgencyFilter === btn.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">NIK</th>
                <th className="py-2.5 px-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Nama Karyawan <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('dept')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Departemen / Jabatan <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">Awal Kontrak</th>
                <th className="py-2.5 px-3 font-semibold">Akhir Kontrak</th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('days')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    Sisa Hari <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold">Status Urgensi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredPkwt.map(({ employee, urgency, daysRemaining }) => (
                <tr key={employee.employeeCode} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {employee.employeeCode}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectEmployee(employee.employeeCode)}
                      className="font-semibold text-slate-900 hover:text-blue-700 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {employee.name}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                    {employee.department} · <span className="text-slate-500">{employee.jobPosition}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {formatDateId(employee.contractEffectiveDate)}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                    {formatDateId(employee.contractDeadlineDate)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap">
                    {daysRemaining !== null ? `${daysRemaining} hr` : '-'}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {urgency === 'LEWAT JATUH TEMPO' && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Lewat Jatuh Tempo
                      </span>
                    )}
                    {urgency === 'KRITIS <= 30 HARI' && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                        <Clock className="w-3.5 h-3.5" />
                        Kritis ≤ 30 Hari
                      </span>
                    )}
                    {urgency === 'WARNING 31-60 HARI' && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        Warning 31–60 Hari
                      </span>
                    )}
                    {urgency === 'AMAN > 60 HARI' && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aman &gt; 60 Hari
                      </span>
                    )}
                    {urgency === 'TANPA TANGGAL' && (
                      <span className="text-slate-400">Tanggal belum diisi</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPkwt.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Tidak ada karyawan PKWT pada kategori filter ini.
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
