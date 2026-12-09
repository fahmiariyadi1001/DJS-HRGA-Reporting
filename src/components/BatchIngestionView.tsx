import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertCircle,
  Play,
  ArrowRight,
  Database,
  CalendarRange,
} from 'lucide-react';
import type { MasterDatabaseDataset, MonthlyReportDataset } from '../types/hrga';
import { MONTH_SHORT_ID } from '../parsers/schemaDetector';

interface BatchIngestionViewProps {
  masterDb: MasterDatabaseDataset | null;
  monthlyReports: MonthlyReportDataset[];
  isParsing: boolean;
  parseError: string | null;
  onUploadMaster: (file: File) => Promise<void>;
  onUploadMonthlyFiles: (files: File[]) => Promise<void>;
  onLoadSimulation: () => void;
  onEnterDashboard: () => void;
}

export const BatchIngestionView: React.FC<BatchIngestionViewProps> = ({
  masterDb,
  monthlyReports,
  isParsing,
  parseError,
  onUploadMaster,
  onUploadMonthlyFiles,
  onLoadSimulation,
  onEnterDashboard,
}) => {
  const masterInputRef = useRef<HTMLInputElement>(null);
  const monthlyInputRef = useRef<HTMLInputElement>(null);
  const [dragTarget, setDragTarget] = useState<'master' | 'monthly' | null>(null);

  const loadedMonths = new Set(monthlyReports.map((r) => r.month));
  const hasAnyData = Boolean(masterDb) || monthlyReports.length > 0;

  const handleMasterDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (file) await onUploadMaster(file);
  };

  const handleMonthlyDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragTarget(null);
    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      /\.(xlsx|xls|xlsm)$/i.test(f.name)
    );
    if (files.length > 0) await onUploadMonthlyFiles(files);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center font-bold text-sm tracking-tight">
            DJS
          </div>
          <span className="font-semibold text-slate-900 tracking-tight text-base">
            HRGA Report
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onLoadSimulation}
            disabled={isParsing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            Muat Data Simulasi DJS Kapuk
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 lg:px-10 py-10 lg:py-12">
        <div className="mb-8">
          <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight">
            HRGA Report
          </h1>
        </div>

        {parseError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Gagal Memproses File Excel</p>
              <p className="text-red-700 mt-0.5">{parseError}</p>
            </div>
          </div>
        )}

        {/* Two Clear Batch File Dropzone Slots */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8 items-stretch">
          {/* Slot 1: Master Employee Database */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragTarget('master');
            }}
            onDragLeave={() => setDragTarget(null)}
            onDrop={handleMasterDrop}
            className={`bg-white border rounded-lg p-6 flex flex-col justify-between transition-colors ${
              dragTarget === 'master'
                ? 'border-blue-600 bg-blue-50/40'
                : masterDb
                  ? 'border-emerald-300'
                  : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Slot 1 · Data Induk</p>
                    <h2 className="text-base font-semibold text-slate-900">
                      Database Karyawan Master
                    </h2>
                  </div>
                </div>
                {masterDb && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Terunggah
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Format <span className="font-mono text-slate-800">Data Karyawan_*.xlsx</span> berisi sheet{' '}
                <span className="font-semibold text-slate-800">DATA KARYAWAN</span> (aktif) dan{' '}
                <span className="font-semibold text-slate-800">RESIGNED</span> (historis).
              </p>

              {masterDb ? (
                <div className="py-3 px-4 bg-slate-50 border border-slate-200 rounded-md mb-5">
                  <p className="text-xs font-semibold text-slate-900 truncate">{masterDb.fileName}</p>
                  <div className="flex items-center gap-3 text-xs text-slate-600 mt-1 tabular-nums">
                    <span>Aktif: {masterDb.activeEmployees.length} orang</span>
                    <span aria-hidden="true">·</span>
                    <span>Resigned: {masterDb.resignedEmployees.length} orang</span>
                  </div>
                </div>
              ) : (
                <div className="border border-dashed border-slate-300 rounded-md py-8 px-4 text-center mb-5 bg-slate-50/50">
                  <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">
                    Tarik &amp; lepas file Master Karyawan di sini
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Mendukung format .xlsx atau .xls</p>
                </div>
              )}
            </div>

            <div>
              <input
                ref={masterInputRef}
                type="file"
                accept=".xlsx,.xls,.xlsm"
                aria-label="Unggah Database Karyawan Master"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) await onUploadMaster(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isParsing}
                onClick={() => masterInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {masterDb ? 'Ganti File Master Karyawan' : 'Pilih File Data Karyawan (.xlsx)'}
              </button>
            </div>
          </section>

          {/* Slot 2: Monthly Salary Reports (1 to 12 files batch) */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragTarget('monthly');
            }}
            onDragLeave={() => setDragTarget(null)}
            onDrop={handleMonthlyDrop}
            className={`bg-white border rounded-lg p-6 flex flex-col justify-between transition-colors ${
              dragTarget === 'monthly'
                ? 'border-blue-600 bg-blue-50/40'
                : monthlyReports.length > 0
                  ? 'border-emerald-300'
                  : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <CalendarRange className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Slot 2 · Batch 1–12 Bulan</p>
                    <h2 className="text-base font-semibold text-slate-900">
                      Laporan Salary &amp; Absensi Bulanan
                    </h2>
                  </div>
                </div>
                {monthlyReports.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 tabular-nums">
                    <CheckCircle2 className="w-4 h-4" />
                    {monthlyReports.length} / 12 Bulan
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Pilih 1 s.d. 12 file <span className="font-mono text-slate-800">SALARY REPORT_*.xlsx</span> sekaligus.
                Periode &amp; cut-off diurutkan kronologis secara otomatis.
              </p>

              {/* 12-Month Coverage Strip */}
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 mb-5">
                {MONTH_SHORT_ID.map((label, idx) => {
                  const isLoaded = loadedMonths.has(idx + 1);
                  return (
                    <div
                      key={label}
                      className={`py-2 text-center rounded text-xs font-medium border tabular-nums ${
                        isLoaded
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      {label}
                    </div>
                  );
                })}
              </div>

              {monthlyReports.length === 0 && (
                <div className="border border-dashed border-slate-300 rounded-md py-6 px-4 text-center mb-5 bg-slate-50/50">
                  <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">
                    Tarik &amp; lepas 1 s.d. 12 file Salary Report di sini
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Otomatis parsing PAYROLL (HR + FAT + Overall Cost), ABSENSI, LEMBUR, REVISI, BORONGAN, RESIGN
                  </p>
                </div>
              )}
            </div>

            <div>
              <input
                ref={monthlyInputRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.xlsm"
                aria-label="Unggah Laporan Salary dan Absensi Bulanan"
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
                onClick={() => monthlyInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {monthlyReports.length > 0
                  ? 'Tambah File Salary Report Lainnya'
                  : 'Pilih 1–12 File Salary Report (.xlsx)'}
              </button>
            </div>
          </section>
        </div>

        {hasAnyData && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onEnterDashboard}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Buka HRGA Report
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
