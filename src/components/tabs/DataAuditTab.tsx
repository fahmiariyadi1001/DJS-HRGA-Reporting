import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  GitMerge,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  ShieldAlert,
  UserX,
  UserPlus,
} from 'lucide-react';
import type { AnalyticsSnapshot, IdentityConflict, NikAliasMap } from '../../types/hrga';
import { formatIdr } from '../../utils/formatters';

interface DataAuditTabProps {
  analytics: AnalyticsSnapshot;
  nikAliases: NikAliasMap;
  onMergeNikAlias: (secondaryNik: string, canonicalNik: string) => void;
  onRemoveNikAlias: (secondaryNik: string) => void;
  onSelectEmployee: (nik: string) => void;
}

export const DataAuditTab: React.FC<DataAuditTabProps> = ({
  analytics,
  nikAliases,
  onMergeNikAlias,
  onRemoveNikAlias,
  onSelectEmployee,
}) => {
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const { headcountBridge, conflicts, overallCostAudits } = analytics;

  const bridgeChartData = [
    { label: 'Master DB Aktif', jumlah: headcountBridge.masterDbActive, color: '#0f172a' },
    { label: 'HR Payroll Aktif', jumlah: headcountBridge.hrPayrollActive, color: '#1d4ed8' },
    { label: 'Hitung di FAT', jumlah: headcountBridge.fatPayrollActive, color: '#0d9488' },
    { label: 'Office Non-Plant', jumlah: headcountBridge.officeNonPlantRoster, color: '#64748b' },
    { label: 'Belum di Master', jumlah: headcountBridge.unregisteredInPayroll, color: '#d97706' },
    { label: 'Resign Masih Aktif', jumlah: headcountBridge.resignedStillInMaster, color: '#dc2626' },
  ];

  const countsByType = useMemo(() => {
    const res = {
      NIK_CONFLICT_SAME_ACCOUNT: 0,
      FUZZY_NAME_MATCH: 0,
      UNREGISTERED_WORKER: 0,
      STALE_RESIGNED: 0,
    };
    for (const c of conflicts) {
      res[c.conflictType]++;
    }
    return res;
  }, [conflicts]);

  const filteredConflicts = useMemo(() => {
    if (typeFilter === 'ALL') return conflicts;
    return conflicts.filter((c) => c.conflictType === typeFilter);
  }, [conflicts, typeFilter]);

  const aliasEntries = Object.entries(nikAliases);

  const renderConflictLabel = (type: IdentityConflict['conflictType']) => {
    switch (type) {
      case 'NIK_CONFLICT_SAME_ACCOUNT':
        return 'Konflik NIK (Rekening Identik)';
      case 'FUZZY_NAME_MATCH':
        return 'Kemiripan Nama (Fuzzy ≥ 88%)';
      case 'UNREGISTERED_WORKER':
        return 'Belum di Master DATA KARYAWAN';
      case 'STALE_RESIGNED':
        return 'Resign Masih di Daftar Aktif';
    }
  };

  return (
    <div className="space-y-6">
      {/* Headcount Bridge Waterfall */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Headcount Bridge Waterfall (Master DB vs HR Payroll vs FAT vs Office)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekonsiliasi populasi karyawan periode terbaru untuk menjelaskan selisih jumlah antara Master Database dan Sheet Payroll
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {conflicts.length} temuan terbuka · {aliasEntries.length} alias NIK aktif
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5 tabular-nums">
          {bridgeChartData.map((b) => (
            <div key={b.label} className="p-3 bg-slate-50 border border-slate-200 rounded-md">
              <p className="text-[11px] text-slate-500">{b.label}</p>
              <p className="text-lg font-bold font-mono text-slate-900 mt-0.5">{b.jumlah}</p>
            </div>
          ))}
        </div>

        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bridgeChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="jumlah" name="Jumlah Karyawan" radius={[3, 3, 0, 0]} barSize={46}>
                {bridgeChartData.map((entry) => (
                  <Cell key={entry.label} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Interactive NIK Conflict & Data Integrity Workbench */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Workbench Rekonsiliasi Identitas &amp; Konflik NIK (3-Tier Linker)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menggabungkan NIK duplikat via tombol 1-klik langsung memperbarui seluruh metrik, grafik, dan Dossier 360° secara real-time
            </p>
          </div>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0">
            {[
              { key: 'ALL', label: `Semua (${conflicts.length})` },
              { key: 'NIK_CONFLICT_SAME_ACCOUNT', label: `Konflik NIK (${countsByType.NIK_CONFLICT_SAME_ACCOUNT})` },
              { key: 'FUZZY_NAME_MATCH', label: `Fuzzy Nama (${countsByType.FUZZY_NAME_MATCH})` },
              { key: 'UNREGISTERED_WORKER', label: `Non-Master (${countsByType.UNREGISTERED_WORKER})` },
              { key: 'STALE_RESIGNED', label: `Resign Aktif (${countsByType.STALE_RESIGNED})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Aliases Bar */}
        {aliasEntries.length > 0 && (
          <div className="mb-4 p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-md">
            <p className="text-xs font-semibold text-emerald-900 mb-2">
              Alias NIK Aktif ({aliasEntries.length} penggabungan tersimpan)
            </p>
            <div className="flex flex-wrap gap-2">
              {aliasEntries.map(([sec, canon]) => (
                <div
                  key={sec}
                  className="inline-flex items-center gap-2 px-2.5 py-1 bg-white border border-emerald-200 rounded text-xs font-mono text-slate-800"
                >
                  <span>
                    {sec} → <strong>{canon}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveNikAlias(sec)}
                    aria-label={`Batalkan alias NIK ${sec}`}
                    className="text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {filteredConflicts.length === 0 ? (
          <div className="p-8 border border-slate-200 rounded-md text-center bg-slate-50/60">
            <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">Tidak Ada Anomali pada Kategori Ini</p>
            <p className="text-xs text-slate-500 mt-1">
              Seluruh identitas NIK, rekening bank, dan status karyawan aktif telah tersinkronisasi bersih.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {filteredConflicts.map((c) => {
              const canMerge =
                c.conflictType === 'NIK_CONFLICT_SAME_ACCOUNT' ||
                c.conflictType === 'FUZZY_NAME_MATCH';
              return (
                <div
                  key={c.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {c.conflictType === 'NIK_CONFLICT_SAME_ACCOUNT' && (
                        <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                      )}
                      {c.conflictType === 'FUZZY_NAME_MATCH' && (
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      )}
                      {c.conflictType === 'UNREGISTERED_WORKER' && (
                        <UserPlus className="w-4 h-4 text-amber-700 shrink-0" />
                      )}
                      {c.conflictType === 'STALE_RESIGNED' && (
                        <UserX className="w-4 h-4 text-red-700 shrink-0" />
                      )}
                      <span
                        className={`font-semibold ${
                          c.severity === 'KRITIS' ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {renderConflictLabel(c.conflictType)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-600">{c.department}</span>
                      {c.accountNumberMasked !== '-' && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono text-slate-500">Rek: {c.accountNumberMasked}</span>
                        </>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(c.canonicalNik)}
                        className="hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        {c.canonicalName} ({c.canonicalNik})
                      </button>
                      {c.secondaryNik !== c.canonicalNik && (
                        <span className="font-normal text-slate-600">
                          {' '}
                          ↔{' '}
                          <span className="font-semibold text-slate-900">
                            {c.secondaryName} ({c.secondaryNik})
                          </span>
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{c.explanation}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canMerge ? (
                      <button
                        type="button"
                        onClick={() => onMergeNikAlias(c.secondaryNik, c.canonicalNik)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        Gabungkan / Alias NIK
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(c.canonicalNik)}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        Lihat Dossier 360°
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Overall Cost Variance Cross-Check */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-1">
          Audit Rekonsiliasi Blok &ldquo;Overall Cost&rdquo; vs Penjumlahan Baris HR Payroll
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Membandingkan total DIRECT LABOUR &amp; INDIRECT LABOUR pada blok ringkasan bawah sheet PAYROLL terhadap hasil penjumlahan baris karyawan
        </p>
        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Periode</th>
                <th className="py-2.5 px-3 font-semibold text-right">Direct (Hitung)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Direct (Overall Cost)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Indirect (Hitung)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Selisih Total</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overallCostAudits.map(({ periodKey, periodLabel, block }) => {
                const hasVariance = Math.abs(block.varianceTotal) > 1000;
                return (
                  <tr key={periodKey} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">{periodLabel}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatIdr(block.calculatedDirectLabour)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {block.reportedDirectLabour !== null ? formatIdr(block.reportedDirectLabour) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatIdr(block.calculatedIndirectLabour)}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold ${
                        hasVariance ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {block.hasSummaryBlock ? formatIdr(block.varianceTotal) : 'Tanpa Blok'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {!block.hasSummaryBlock ? (
                        <span className="text-slate-400">Tidak Ada Ringkasan</span>
                      ) : hasVariance ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Perlu Verifikasi
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Cocok (0 Selisih)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
