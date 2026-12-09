import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  FileText,
  Sliders,
  MessageSquare,
  Send,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import type {
  AnalyticsSnapshot,
  GeminiExecutiveReport,
  MasterEmployee,
  OvertimeRecord,
  WhatIfInputs,
} from '../../types/hrga';
import { runWhatIfSimulation } from '../../engine/analyticsEngine';
import {
  answerHrgaQuestion,
  generateWhatIfCommentary,
  type QaResponse,
} from '../../services/geminiAnalyst';
import { formatIdr, formatIdrCompact, formatNumber } from '../../utils/formatters';

interface ExecutiveAnalystTabProps {
  analytics: AnalyticsSnapshot;
  report: GeminiExecutiveReport;
  employees: MasterEmployee[];
  overtimeRecords: OvertimeRecord[];
  onRegenerateReport: () => void;
  onPrintBoardroom: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: QaResponse['highlights'];
}

const SUGGESTED_QUESTIONS = [
  'Apa akar masalah lembur terbesar dan departemen tertinggi?',
  'Berapa kontrak PKWT yang kritis atau lewat jatuh tempo?',
  'Bagaimana tingkat turnover, retensi, dan early attrition?',
  'Siapa saja di watchlist Bradford Factor & berapa insiden K3?',
  'Berapa total beban Payroll Bruto, BPJS Perusahaan, dan Borongan?',
  'Apakah ada konflik NIK atau anomali data yang perlu diselesaikan?',
];

export const ExecutiveAnalystTab: React.FC<ExecutiveAnalystTabProps> = ({
  analytics,
  report,
  employees,
  overtimeRecords,
  onRegenerateReport,
  onPrintBoardroom,
}) => {
  const [whatIf, setWhatIf] = useState<WhatIfInputs>({
    overtimeEfficiencyPct: 15,
    convertPkhlToPkwtCount: 5,
    umpIncreasePct: 6,
    targetTurnoverReductionPct: 20,
  });

  const [questionInput, setQuestionInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Halo! Saya siap menjawab pertanyaan eksekutif secara instan langsung dari dataset HRGA PT Dinito Jaya Sakti (Kapuk Plant) yang sedang dimuat. Silakan pilih pertanyaan cepat di bawah atau ketik pertanyaan maupun nama/NIK karyawan.',
    },
  ]);

  const whatIfResult = useMemo(
    () => runWhatIfSimulation(analytics, whatIf),
    [analytics, whatIf]
  );

  const whatIfCommentary = useMemo(
    () => generateWhatIfCommentary(whatIf, whatIfResult, analytics),
    [whatIf, whatIfResult, analytics]
  );

  const handleAsk = (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (!trimmed) return;
    const response = answerHrgaQuestion(trimmed, analytics, employees, overtimeRecords);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: response.answer,
        highlights: response.highlights,
      },
    ]);
    setQuestionInput('');
  };

  return (
    <div className="space-y-6">
      {/* Executive Report Header Banner */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Mesin Analitik &amp; Narasi Eksekutif Lokal · 100% Deterministik &amp; Privat
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              {report.executiveSummary.headline}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Disusun otomatis dari metrik terhitung · Diperbarui {new Date(report.generatedAt).toLocaleTimeString('id-ID')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRegenerateReport}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Generate Laporan Tahunan Direksi
            </button>
            <button
              type="button"
              onClick={onPrintBoardroom}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / PDF Direksi
            </button>
          </div>
        </div>

        {/* Section A: Ringkasan Eksekutif & Sorotan */}
        <div className="pt-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-600" />
            <h3 className="text-sm font-bold text-slate-900">
              1. Ringkasan Eksekutif &amp; Sorotan Kinerja Utama HRGA
            </h3>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            {report.executiveSummary.overviewParagraph}
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {report.executiveSummary.keyHighlights.map((item, idx) => (
              <li
                key={idx}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Section B: Analisis Akar Masalah Lembur (5 Keyword Clusters) */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-slate-900">
            2. Analisis Akar Masalah Lembur (Klasterisasi Deskripsi Operasional)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengelompokan teks Overtime Description menjadi 5 klaster operasional utama dengan total jam dibayar dan biaya Rupiah eksak
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
          <div className="xl:col-span-2 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.overtimeRootCauses} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1_000_000)}Jt`}
                />
                <YAxis
                  dataKey="clusterName"
                  type="category"
                  width={168}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip formatter={(val) => formatIdr(Number(val ?? 0))} />
                <Bar dataKey="estimatedCostIdr" name="Biaya Lembur (IDR)" fill="#1d4ed8" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="xl:col-span-3 overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Klaster Akar Masalah</th>
                  <th className="py-2.5 px-3 font-semibold text-right">SPL</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Jam Dibayar</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total Biaya</th>
                  <th className="py-2.5 px-3 font-semibold">Rekomendasi Mitigasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.overtimeRootCauses.map((c) => (
                  <tr key={c.clusterName} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900">{c.clusterName}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{c.operationalDriver}</p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{c.frequencyCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                      {formatNumber(c.estimatedHours, 1)} j
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatIdr(c.estimatedCostIdr)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 leading-relaxed max-w-xs">
                      {c.mitigationAction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section C & D: Peta Risiko SDM & Roadmap Q1-Q4 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            3. Peta Risiko SDM (Turnover, Kontrak PKWT, Disiplin &amp; K3)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Penilaian tingkat risiko berbasis ambang batas kepatuhan operasional &amp; regulasi
          </p>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {report.hrRiskMap.map((risk) => (
              <div key={risk.riskDomain} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">{risk.riskDomain}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      risk.severity === 'TINGGI'
                        ? 'text-red-700'
                        : risk.severity === 'SEDANG'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {risk.severity === 'TINGGI' ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Risiko {risk.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-800">{risk.finding}</p>
                <p className="text-[11px] text-slate-500">
                  Dampak: {risk.businessImpact} · PIC: {risk.owner}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            4. Rekomendasi Strategis &amp; Prioritas Action Plan Tahun Depan
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Peta jalan kuartalan (Q1–Q4) untuk optimalisasi biaya tenaga kerja dan kepatuhan Kapuk Plant
          </p>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {report.strategicRoadmap.map((step) => (
              <div key={step.priority} className="p-3.5 flex items-start gap-3">
                <div className="w-9 h-9 rounded-md bg-slate-900 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  {step.priority}
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-slate-900">{step.initiative}</p>
                  <p className="text-slate-700">Target KPI: {step.targetKpi}</p>
                  <p className="text-emerald-800 font-medium">Dampak: {step.estimatedImpact}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Interactive What-If Manpower & Cost Simulator + HRGA Data Q&A */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* What-If Simulator */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-1">
            <Sliders className="w-4 h-4 text-blue-700" />
            <h3 className="text-base font-bold text-slate-900">
              Simulator What-If Anggaran &amp; Tenaga Kerja Tahunan
            </h3>
          </div>
          <p className="text-xs text-slate-500 mb-5">
            Geser parameter untuk memproyeksikan dampak langsung terhadap anggaran payroll, BPJS, dan lembur tahun depan
          </p>

          <div className="space-y-4 mb-6">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="sim-ot" className="font-medium text-slate-700">
                  Efisiensi Pengurangan Jam Lembur
                </label>
                <span className="font-mono font-bold text-blue-800 tabular-nums">
                  -{whatIf.overtimeEfficiencyPct}%
                </span>
              </div>
              <input
                id="sim-ot"
                type="range"
                min={0}
                max={40}
                step={1}
                value={whatIf.overtimeEfficiencyPct}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, overtimeEfficiencyPct: Number(e.target.value) })
                }
                className="w-full accent-blue-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="sim-pkhl" className="font-medium text-slate-700">
                  Konversi Karyawan PKHL / Borongan ke PKWT
                </label>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {whatIf.convertPkhlToPkwtCount} orang
                </span>
              </div>
              <input
                id="sim-pkhl"
                type="range"
                min={0}
                max={30}
                step={1}
                value={whatIf.convertPkhlToPkwtCount}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, convertPkhlToPkwtCount: Number(e.target.value) })
                }
                className="w-full accent-blue-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="sim-ump" className="font-medium text-slate-700">
                  Proyeksi Kenaikan UMP / Gaji Pokok
                </label>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  +{whatIf.umpIncreasePct}%
                </span>
              </div>
              <input
                id="sim-ump"
                type="range"
                min={0}
                max={15}
                step={0.5}
                value={whatIf.umpIncreasePct}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, umpIncreasePct: Number(e.target.value) })
                }
                className="w-full accent-blue-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="sim-turn" className="font-medium text-slate-700">
                  Target Penurunan Turnover (Hemat Rekrutmen)
                </label>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  -{whatIf.targetTurnoverReductionPct}%
                </span>
              </div>
              <input
                id="sim-turn"
                type="range"
                min={0}
                max={50}
                step={5}
                value={whatIf.targetTurnoverReductionPct}
                onChange={(e) =>
                  setWhatIf({ ...whatIf, targetTurnoverReductionPct: Number(e.target.value) })
                }
                className="w-full accent-blue-700 cursor-pointer"
              />
            </div>
          </div>

          {/* Simulation Financial Summary */}
          <div className="border border-slate-200 rounded-md p-4 bg-slate-50 space-y-2 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Baseline Biaya Tenaga Kerja / Tahun</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatIdr(whatIfResult.baselineAnnualTotalCost)}
              </span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Penghematan Efisiensi Lembur (-{whatIf.overtimeEfficiencyPct}%)</span>
              <span className="font-mono font-semibold">-{formatIdr(whatIfResult.overtimeSavings)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Penghematan Biaya Rekrutmen/Turnover</span>
              <span className="font-mono font-semibold">-{formatIdr(whatIfResult.replacementSavings)}</span>
            </div>
            <div className="flex justify-between text-red-700">
              <span>Kenaikan Gaji Pokok + BPJS (+{whatIf.umpIncreasePct}%)</span>
              <span className="font-mono font-semibold">
                +{formatIdr(whatIfResult.umpCostDelta + whatIfResult.statutoryDelta)}
              </span>
            </div>
            <div className="flex justify-between text-amber-800">
              <span>Tambahan Statutory &amp; THR Konversi PKWT ({whatIf.convertPkhlToPkwtCount} org)</span>
              <span className="font-mono font-semibold">+{formatIdr(whatIfResult.conversionCostDelta)}</span>
            </div>
            <div className="pt-2.5 mt-2 border-t border-slate-200 flex items-center justify-between text-sm font-bold">
              <span className="text-slate-900">Proyeksi Total Anggaran Baru</span>
              <span className="font-mono text-slate-900">
                {formatIdrCompact(whatIfResult.projectedAnnualTotalCost)}{' '}
                <span
                  className={`text-xs ${
                    whatIfResult.netAnnualImpact <= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  ({whatIfResult.netImpactPct > 0 ? '+' : ''}
                  {whatIfResult.netImpactPct}%)
                </span>
              </span>
            </div>
          </div>

          <div className="mt-4 p-3.5 bg-white border border-slate-200 rounded-md text-xs text-slate-700 whitespace-pre-line leading-relaxed">
            {whatIfCommentary}
          </div>
        </section>

        {/* Interactive HRGA Data Q&A */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col">
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4 text-blue-700" />
            <h3 className="text-base font-bold text-slate-900">Tanya Data HRGA (Q&amp;A Interaktif Lokal)</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Ajukan pertanyaan dalam Bahasa Indonesia mengenai KPI, lembur, PKWT, absensi, payroll, audit NIK, atau cari nama/NIK karyawan
          </p>

          {/* Suggested Quick Queries */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => handleAsk(sq)}
                className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors text-left cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>

          {/* Conversation Feed */}
          <div className="flex-1 min-h-[260px] max-h-[380px] overflow-y-auto border border-slate-200 rounded-md p-3.5 bg-slate-50/70 space-y-3 mb-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3 rounded-md text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white ml-8'
                    : 'bg-white border border-slate-200 text-slate-800 mr-4'
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>
                {msg.highlights && msg.highlights.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-slate-100 tabular-nums">
                    {msg.highlights.map((h) => (
                      <div key={h.label} className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                        <p className="text-[10px] text-slate-500">{h.label}</p>
                        <p className="font-mono font-semibold text-slate-900">{h.value}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(questionInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Contoh: Berapa kontrak PKWT kritis? atau ketik nama/NIK..."
              aria-label="Pertanyaan data HRGA"
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Tanya
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
