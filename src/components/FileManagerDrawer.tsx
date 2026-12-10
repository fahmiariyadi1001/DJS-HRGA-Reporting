import React, { useRef, useState } from 'react';
import {
  X,
  Upload,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  RotateCcw,
} from 'lucide-react';
import type { MasterDatabaseDataset, MonthlyReportDataset } from '../types/hrga';
import { MONTH_LABELS_ID, MONTH_SHORT_ID } from '../parsers/schemaDetector';

interface FileManagerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  masterDb: MasterDatabaseDataset | null;
  monthlyReports: MonthlyReportDataset[];
  isSimulationData: boolean;
  isParsing: boolean;
  onUploadMaster: (file: File) => Promise<void>;
  onUploadMonthlyFiles: (files: File[]) => Promise<void>;
  onImportCorrectionExcel: (file: File) => Promise<void>;
  onRemoveMonthlyReport: (periodKey: string) => void;
  onLoadSimulation: () => void;
  onResetSession: () => void;
}

export const FileManagerDrawer: React.FC<FileManagerDrawerProps> = ({
  isOpen,
  onClose,
  masterDb,
  monthlyReports,
  isSimulationData,
  isParsing,
  onUploadMaster,
  onUploadMonthlyFiles,
  onImportCorrectionExcel,
  onRemoveMonthlyReport,
  onLoadSimulation,
  onResetSession,
}) => {
  const masterRef = useRef<HTMLInputElement>(null);
  const monthlyRef = useRef<HTMLInputElement>(null);
  const correctionRef = useRef<HTMLInputElement>(null);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const sortedReports = [...monthlyReports].sort((a, b) => a.periodKey.localeCompare(b.periodKey));
  const reportByMonth = new Map<number, MonthlyReportDataset>();
  sortedReports.forEach((r) => reportByMonth.set(r.month, r));

  const inspectedReport =
    sortedReports.find((r) => r.periodKey === selectedPeriodKey) || sortedReports[sortedReports.length - 1] || null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Kelola File dan Tambah Bulan"
    >
      <div className="bg-white w-full max-w-2xl h-full flex flex-col border-l border-slate-200 shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Kelola File &amp; Cakupan 12 Bulan</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSimulationData
                ? 'Mode Data Simulasi DJS Kapuk aktif · Unggah file .xlsx asli kapan saja untuk mengganti'
                : 'Sesi tersimpan otomatis di IndexedDB browser'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel kelola file"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* 12-Month Coverage Matrix Jan-Des */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Matriks Cakupan Laporan Bulanan (Jan–Des)
              </h3>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {sortedReports.length}/12 Bulan Terisi
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {MONTH_SHORT_ID.map((shortLabel, idx) => {
                const monthNum = idx + 1;
                const rep = reportByMonth.get(monthNum);
                const isSelected = rep && inspectedReport?.periodKey === rep.periodKey;
                return (
                  <button
                    key={shortLabel}
                    type="button"
                    onClick={() => rep && setSelectedPeriodKey(rep.periodKey)}
                    className={`p-3 rounded-md border text-left transition-colors ${
                      rep
                        ? isSelected
                          ? 'bg-blue-50 border-blue-600 text-blue-950 cursor-pointer'
                          : 'bg-emerald-50/60 border-emerald-200 text-slate-900 hover:border-emerald-400 cursor-pointer'
                        : 'bg-slate-50 border-slate-200 text-slate-400 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{MONTH_LABELS_ID[idx]}</span>
                      {rep ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <span className="text-[11px] font-mono">—</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 truncate tabular-nums">
                      {rep ? `${rep.payrollRecords.length} baris payroll` : 'Belum diunggah'}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Upload Controls */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
              <p className="text-xs font-semibold text-slate-900 mb-1">Database Karyawan Master</p>
              <p className="text-xs text-slate-600 truncate mb-3">
                {masterDb ? `${masterDb.fileName} (${masterDb.activeEmployees.length} aktif)` : 'Belum diunggah'}
              </p>
              <input
                ref={masterRef}
                type="file"
                accept=".xlsx,.xls,.xlsm"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) await onUploadMaster(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isParsing}
                onClick={() => masterRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {masterDb ? 'Ganti Master .xlsx' : 'Unggah Master .xlsx'}
              </button>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
              <p className="text-xs font-semibold text-slate-900 mb-1">Tambah Salary Report Bulanan</p>
              <p className="text-xs text-slate-600 mb-3">
                Pilih 1 atau banyak file sekaligus (otomatis replace jika periode sama)
              </p>
              <input
                ref={monthlyRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.xlsm"
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length > 0) await onUploadMonthlyFiles(files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isParsing}
                onClick={() => monthlyRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Tambah File Bulanan (.xlsx)
              </button>
            </div>

            <div className="sm:col-span-2 p-4 bg-blue-50/70 border border-blue-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Import Koreksi Master Excel (Round-Trip Edit)
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Unggah kembali file hasil Export Master Excel yang sudah diedit (sheet Master_Karyawan_Clean, Rekap_Payroll_Bulanan, Rekap_Absensi_Bulanan, atau Mutasi_In_Out) untuk menimpa data secara otoritatif.
                </p>
              </div>
              <input
                ref={correctionRef}
                type="file"
                accept=".xlsx,.xls,.xlsm"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    await onImportCorrectionExcel(f);
                    onClose();
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isParsing}
                onClick={() => correctionRef.current?.click()}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-white border border-blue-300 hover:bg-blue-50 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Koreksi Excel
              </button>
            </div>
          </section>

          {/* Sheet-by-Sheet Parsing Logs */}
          <section className="pt-2 border-t border-slate-200 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Log Parsing Sheet-by-Sheet</h3>

            {masterDb && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileSpreadsheet className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {masterDb.fileName}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">Master DB</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {masterDb.parseLogs.map((log, i) => (
                    <div key={`${log.sheetName}-${i}`} className="px-4 py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-slate-800">{log.sheetName}</span>
                        <span className="tabular-nums text-slate-600">
                          {log.rowCount} baris · {log.status}
                        </span>
                      </div>
                      {log.notes.length > 0 && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{log.notes.join(' ')}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspectedReport && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {inspectedReport.periodLabel} — {inspectedReport.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500">Cut-off: {inspectedReport.cutoffRange}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMonthlyReport(inspectedReport.periodKey)}
                    aria-label={`Hapus laporan ${inspectedReport.periodLabel}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {inspectedReport.parseLogs.map((log, i) => (
                    <div key={`${log.sheetName}-${i}`} className="px-4 py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-medium text-slate-800">{log.sheetName}</span>
                        <span
                          className={`tabular-nums font-medium ${
                            log.status === 'OK'
                              ? 'text-emerald-700'
                              : log.status === 'WARNING'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {log.rowCount} baris · {log.status}
                        </span>
                      </div>
                      {log.notes.length > 0 && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{log.notes.join(' ')}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!masterDb && sortedReports.length === 0 && (
              <div className="p-4 border border-slate-200 rounded-md text-xs text-slate-500 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Belum ada file Excel yang dimuat pada sesi ini.
              </div>
            )}
          </section>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Sesi
          </button>

          <div className="flex items-center gap-2">
            {!isSimulationData && (
              <button
                type="button"
                onClick={onLoadSimulation}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Muat Data Simulasi
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
