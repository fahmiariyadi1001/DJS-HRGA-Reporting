import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  Clock,
  ShieldAlert,
  FileBarChart2,
  FolderOpen,
  Download,
  Upload,
  Printer,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  GlobalFilterState,
  MasterDatabaseDataset,
  MonthlyReportDataset,
  NikAliasMap,
} from './types/hrga';
import { parseMasterDatabaseFile } from './parsers/databaseParser';
import { parseSalaryReportFile } from './parsers/salaryReportParser';
import {
  parseMasterCorrectionFile,
  type MasterCorrectionSummary,
} from './parsers/masterCorrectionImporter';
import {
  extractMasterCatalogs,
  resolveDepartmentSSoT,
  resolveEmploymentStatusSSoT,
} from './parsers/schemaDetector';
import { resolveCanonicalNik } from './engine/reconciliationEngine';
import { computeAnalyticsSnapshot } from './engine/analyticsEngine';
import { generateExecutiveAnnualReport } from './services/geminiAnalyst';
import { generateDjsKapukSimulationData } from './utils/simulationDataset';
import {
  clearSessionIndexedDb,
  loadSessionFromIndexedDb,
  saveSessionToIndexedDb,
} from './utils/storageService';
import { exportConsolidatedMasterExcel } from './utils/exportService';
import { BatchIngestionView } from './components/BatchIngestionView';
import { GlobalFilterBar } from './components/GlobalFilterBar';
import { FileManagerDrawer } from './components/FileManagerDrawer';
import { EmployeeDossierDrawer } from './components/EmployeeDossierDrawer';
import { BoardroomPrintView } from './components/BoardroomPrintView';
import { ExecutiveOverviewTab } from './components/tabs/ExecutiveOverviewTab';
import { DemographicsPkwtTab } from './components/tabs/DemographicsPkwtTab';
import { AttendanceDisciplineTab } from './components/tabs/AttendanceDisciplineTab';
import { OvertimeBoronganTab } from './components/tabs/OvertimeBoronganTab';
import { DataAuditTab } from './components/tabs/DataAuditTab';
import { ExecutiveAnalystTab } from './components/tabs/ExecutiveAnalystTab';

type ActiveTabId =
  | 'overview'
  | 'demographics'
  | 'attendance'
  | 'overtime'
  | 'audit'
  | 'analyst';

const NAV_TABS: Array<{ id: ActiveTabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Ringkasan Eksekutif', shortLabel: 'Eksekutif', icon: LayoutDashboard },
  { id: 'demographics', label: 'Demografi & Radar PKWT', shortLabel: 'Demografi', icon: Users },
  { id: 'attendance', label: 'Kehadiran, Shift & K3', shortLabel: 'Kehadiran', icon: CalendarCheck },
  { id: 'overtime', label: 'Lembur, Borongan & Biaya', shortLabel: 'Lembur', icon: Clock },
  { id: 'audit', label: 'Audit Data & Rekonsiliasi NIK', shortLabel: 'Audit NIK', icon: ShieldAlert },
  { id: 'analyst', label: 'Laporan Direksi & What-If', shortLabel: 'Laporan', icon: FileBarChart2 },
];

const DEFAULT_FILTERS: GlobalFilterState = {
  periodKey: 'ALL',
  department: 'ALL',
  classification: 'ALL',
  employmentStatus: 'ALL',
  searchQuery: '',
};

export default function App() {
  const [masterDb, setMasterDb] = useState<MasterDatabaseDataset | null>(null);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReportDataset[]>([]);
  const [nikAliases, setNikAliases] = useState<NikAliasMap>({});
  const [isSimulationData, setIsSimulationData] = useState(false);
  const [inDashboard, setInDashboard] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTabId>('overview');
  const [filters, setFilters] = useState<GlobalFilterState>(DEFAULT_FILTERS);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [fileDrawerOpen, setFileDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedEmployeeNik, setSelectedEmployeeNik] = useState<string | null>(null);
  const [reportVersion, setReportVersion] = useState(0);
  const [correctionSummary, setCorrectionSummary] = useState<MasterCorrectionSummary | null>(null);
  const correctionInputRef = React.useRef<HTMLInputElement>(null);

  // Hydrate persisted IndexedDB session (or ?autostart=1 for instant demo)
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    (async () => {
      const saved = await loadSessionFromIndexedDb();
      if (!active) return;

      if (saved && (saved.masterDb || saved.monthlyReports.length > 0)) {
        setMasterDb(saved.masterDb);
        setMonthlyReports(saved.monthlyReports);
        setNikAliases(saved.nikAliases || {});
        setIsSimulationData(Boolean(saved.isSimulationData));
        setInDashboard(true);
      } else if (autoStart) {
        const sim = generateDjsKapukSimulationData();
        setMasterDb(sim.masterDb);
        setMonthlyReports(sim.monthlyReports);
        setNikAliases({});
        setIsSimulationData(true);
        setInDashboard(true);
      }
      setHydrated(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  // Persist to IndexedDB whenever core dataset or aliases change
  useEffect(() => {
    if (!hydrated) return;
    if (!masterDb && monthlyReports.length === 0) return;
    saveSessionToIndexedDb({
      masterDb,
      monthlyReports,
      nikAliases,
      isSimulationData,
      lastUpdatedAt: new Date().toISOString(),
    });
  }, [hydrated, masterDb, monthlyReports, nikAliases, isSimulationData]);

  const handleUploadMaster = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const parsed = await parseMasterDatabaseFile(file);
      if (parsed.activeEmployees.length === 0 && parsed.resignedEmployees.length === 0) {
        setParseError(
          `File "${file.name}" tidak memiliki baris data karyawan yang valid. Pastikan terdapat sheet DATA KARYAWAN dengan kolom Employee code & Name.`
        );
      } else {
        setMasterDb(parsed);
        if (isSimulationData) {
          setMonthlyReports([]);
          setIsSimulationData(false);
        }
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal membaca file Excel Master.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleUploadMonthlyFiles = async (files: File[]) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const parsedList: MonthlyReportDataset[] = [];
      for (const file of files) {
        const parsed = await parseSalaryReportFile(file);
        parsedList.push(parsed);
      }

      setMonthlyReports((prev) => {
        const base = isSimulationData ? [] : prev;
        const byPeriod = new Map<string, MonthlyReportDataset>();
        base.forEach((r) => byPeriod.set(r.periodKey, r));
        parsedList.forEach((r) => byPeriod.set(r.periodKey, r));
        return Array.from(byPeriod.values()).sort((a, b) => a.periodKey.localeCompare(b.periodKey));
      });
      if (isSimulationData) {
        setMasterDb(null);
        setIsSimulationData(false);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal membaca file Salary Report.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleImportCorrectionExcel = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    setCorrectionSummary(null);
    try {
      const result = await parseMasterCorrectionFile(file, masterDb, monthlyReports);
      if (result.masterDb) {
        setMasterDb(result.masterDb);
      }
      setMonthlyReports(result.monthlyReports);
      setIsSimulationData(false);
      setInDashboard(true);
      setCorrectionSummary(result.summary);
      setReportVersion((v) => v + 1);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal membaca file Koreksi Master Excel.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSimulation = () => {
    setParseError(null);
    setCorrectionSummary(null);
    const sim = generateDjsKapukSimulationData();
    setMasterDb(sim.masterDb);
    setMonthlyReports(sim.monthlyReports);
    setNikAliases({});
    setFilters(DEFAULT_FILTERS);
    setIsSimulationData(true);
    setInDashboard(true);
    setActiveTab('overview');
    setFileDrawerOpen(false);
  };

  const handleRemoveMonthlyReport = (periodKey: string) => {
    setMonthlyReports((prev) => prev.filter((r) => r.periodKey !== periodKey));
  };

  const handleResetSession = async () => {
    await clearSessionIndexedDb();
    setMasterDb(null);
    setMonthlyReports([]);
    setNikAliases({});
    setIsSimulationData(false);
    setFilters(DEFAULT_FILTERS);
    setInDashboard(false);
    setFileDrawerOpen(false);
    setSelectedEmployeeNik(null);
  };

  const handleMergeNikAlias = (secondaryNik: string, canonicalNik: string) => {
    setNikAliases((prev) => ({
      ...prev,
      [secondaryNik]: canonicalNik,
    }));
  };

  const handleRemoveNikAlias = (secondaryNik: string) => {
    setNikAliases((prev) => {
      const next = { ...prev };
      delete next[secondaryNik];
      return next;
    });
  };

  const analytics = useMemo(
    () => computeAnalyticsSnapshot(masterDb, monthlyReports, nikAliases, filters),
    [masterDb, monthlyReports, nikAliases, filters]
  );

  const filteredOvertimeRecords = useMemo(() => {
    const { departments: canonicalDepartments, statuses: canonicalStatuses } = extractMasterCatalogs(masterDb);
    const masterByNik = new Map(
      [...(masterDb?.activeEmployees ?? []), ...(masterDb?.resignedEmployees ?? [])].map((e) => [
        resolveCanonicalNik(e.employeeCode, nikAliases),
        e,
      ])
    );
    const activeReports =
      filters.periodKey === 'ALL'
        ? monthlyReports
        : monthlyReports.filter((r) => r.periodKey === filters.periodKey);
    return activeReports.flatMap((r) =>
      r.overtimeRecords
        .map((o) => {
          const m = masterByNik.get(resolveCanonicalNik(o.nik, nikAliases));
          return {
            ...o,
            department: resolveDepartmentSSoT(o.department, m, canonicalDepartments),
            status: resolveEmploymentStatusSSoT(o.status, m, canonicalStatuses),
          };
        })
        .filter((o) => {
          if (filters.department !== 'ALL' && o.department !== filters.department) return false;
          if (filters.employmentStatus !== 'ALL' && o.status !== filters.employmentStatus) return false;
          return true;
        })
    );
  }, [masterDb, monthlyReports, nikAliases, filters]);

  const executiveReport = useMemo(() => {
    void reportVersion;
    return generateExecutiveAnnualReport(analytics, filteredOvertimeRecords);
  }, [analytics, filteredOvertimeRecords, reportVersion]);

  const openConflictCount = analytics.conflicts.length;
  const activeTabMeta = NAV_TABS.find((t) => t.id === activeTab)!;

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Memuat sesi DJS HRGA Intelligence...
      </div>
    );
  }

  if (!inDashboard) {
    return (
      <BatchIngestionView
        masterDb={masterDb}
        monthlyReports={monthlyReports}
        isParsing={isParsing}
        parseError={parseError}
        onUploadMaster={handleUploadMaster}
        onUploadMonthlyFiles={handleUploadMonthlyFiles}
        onLoadSimulation={handleLoadSimulation}
        onEnterDashboard={() => setInDashboard(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar Navigation (260px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-slate-900 text-slate-100 shrink-0 sticky top-0 h-screen no-print">
        <div className="h-16 px-5 border-b border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs tracking-tight shrink-0">
            DJS
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">DJS HRGA Intelligence</p>
            <p className="text-[11px] text-slate-400 truncate">Kapuk Plant · Command Center</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navigasi Modul Utama">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.id === 'audit' && openConflictCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums shrink-0">
                    {openConflictCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="text-[11px] text-slate-400 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Cakupan Laporan</span>
              <span className="font-mono text-slate-200">{monthlyReports.length} / 12 Bln</span>
            </div>
            <div className="flex justify-between">
              <span>Master Karyawan</span>
              <span className="font-mono text-slate-200">
                {masterDb ? `${masterDb.activeEmployees.length} org` : 'Kosong'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFileDrawerOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Kelola File / Tambah Bulan
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/50 no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi"
        >
          <div className="w-72 bg-slate-900 text-white h-full flex flex-col">
            <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold">DJS HRGA Intelligence</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Tutup menu navigasi"
                className="p-2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-medium cursor-pointer ${
                      isActive ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {tab.label}
                    </span>
                    {tab.id === 'audit' && openConflictCount > 0 && (
                      <span className="font-mono text-amber-300">{openConflictCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setFileDrawerOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-800 rounded-md cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Kelola File / Tambah Bulan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 lg:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 truncate">
                <span className="shrink-0">PT Dinito Jaya Sakti</span>
                <span aria-hidden="true">/</span>
                <span className="text-slate-900 font-semibold truncate">{activeTabMeta.label}</span>
                {isSimulationData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-blue-700 font-medium shrink-0">Mode Simulasi</span>
                  </>
                )}
              </div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate leading-tight">
                {activeTabMeta.label}
              </h1>
              {isSimulationData && (
                <p className="sm:hidden text-[11px] font-medium text-blue-700 leading-tight truncate">
                  Mode Simulasi · Kapuk Plant
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={correctionInputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await handleImportCorrectionExcel(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => setFileDrawerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Kelola File
            </button>
            <button
              type="button"
              disabled={isParsing}
              onClick={() => correctionInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Import Koreksi Excel</span>
              <span className="md:hidden">Koreksi</span>
            </button>
            <button
              type="button"
              onClick={() => exportConsolidatedMasterExcel(analytics, masterDb, monthlyReports, nikAliases)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Export Master Excel</span>
              <span className="md:hidden">Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Cetak atau PDF Laporan Direksi"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Cetak / PDF</span>
            </button>
          </div>
        </header>

        {/* Global Filter Bar */}
        <GlobalFilterBar
          filters={filters}
          options={analytics.filterOptions}
          onChange={setFilters}
        />

        {/* Active Tab Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto no-print">
          {correctionSummary && (
            <div
              role="status"
              className="mb-5 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start justify-between gap-3 text-xs text-emerald-950"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold text-emerald-900">{correctionSummary.message}</p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    File: {correctionSummary.fileName} · Sheet diterapkan: {correctionSummary.sheetsDetected.join(', ')} · Tersimpan otomatis di IndexedDB.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCorrectionSummary(null)}
                aria-label="Tutup notifikasi koreksi Excel"
                className="p-1 text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {parseError && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-lg flex items-start justify-between gap-3 text-xs text-red-900"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <p className="font-medium">{parseError}</p>
              </div>
              <button
                type="button"
                onClick={() => setParseError(null)}
                aria-label="Tutup pesan kesalahan"
                className="p-1 text-red-700 hover:text-red-950 hover:bg-red-100 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {activeTab === 'overview' && (
            <ExecutiveOverviewTab
              analytics={analytics}
              onSelectEmployee={setSelectedEmployeeNik}
            />
          )}
          {activeTab === 'demographics' && (
            <DemographicsPkwtTab
              analytics={analytics}
              onSelectEmployee={setSelectedEmployeeNik}
            />
          )}
          {activeTab === 'attendance' && (
            <AttendanceDisciplineTab
              analytics={analytics}
              onSelectEmployee={setSelectedEmployeeNik}
            />
          )}
          {activeTab === 'overtime' && (
            <OvertimeBoronganTab
              analytics={analytics}
              onSelectEmployee={setSelectedEmployeeNik}
            />
          )}
          {activeTab === 'audit' && (
            <DataAuditTab
              analytics={analytics}
              nikAliases={nikAliases}
              onMergeNikAlias={handleMergeNikAlias}
              onRemoveNikAlias={handleRemoveNikAlias}
              onSelectEmployee={setSelectedEmployeeNik}
            />
          )}
          {activeTab === 'analyst' && (
            <ExecutiveAnalystTab
              analytics={analytics}
              report={executiveReport}
              employees={masterDb?.activeEmployees ?? []}
              overtimeRecords={filteredOvertimeRecords}
              onRegenerateReport={() => setReportVersion((v) => v + 1)}
              onPrintBoardroom={() => window.print()}
            />
          )}
        </main>

        {/* Print-Only Boardroom Layout */}
        <BoardroomPrintView analytics={analytics} report={executiveReport} />
      </div>

      {/* Drawers */}
      <FileManagerDrawer
        isOpen={fileDrawerOpen}
        onClose={() => setFileDrawerOpen(false)}
        masterDb={masterDb}
        monthlyReports={monthlyReports}
        isSimulationData={isSimulationData}
        isParsing={isParsing}
        onUploadMaster={handleUploadMaster}
        onUploadMonthlyFiles={handleUploadMonthlyFiles}
        onImportCorrectionExcel={handleImportCorrectionExcel}
        onRemoveMonthlyReport={handleRemoveMonthlyReport}
        onLoadSimulation={handleLoadSimulation}
        onResetSession={handleResetSession}
      />

      <EmployeeDossierDrawer
        selectedNik={selectedEmployeeNik}
        onClose={() => setSelectedEmployeeNik(null)}
        masterDb={masterDb}
        monthlyReports={monthlyReports}
        nikAliases={nikAliases}
      />
    </div>
  );
}
