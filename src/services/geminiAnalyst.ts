import type {
  AnalyticsSnapshot,
  GeminiExecutiveReport,
  MasterEmployee,
  OvertimeRecord,
  WhatIfInputs,
  WhatIfResult,
} from '../types/hrga';
import { formatIdr, formatIdrCompact, formatNumber } from '../utils/formatters';

export interface OvertimeClusterBucket {
  clusterName: string;
  estimatedHours: number;
  estimatedCostIdr: number;
  frequencyCount: number;
  operationalDriver: string;
  mitigationAction: string;
}

const CLUSTER_DEFINITIONS: Array<{
  name: string;
  keywords: string[];
  driver: string;
  mitigation: string;
}> = [
  {
    name: 'Perbaikan Mesin/Mould',
    keywords: [
      'mesin',
      'mould',
      'mold',
      'cetakan',
      'breakdown',
      'trouble',
      'repair',
      'perbaikan',
      'die',
      'injection',
      'extruder',
      'screw',
      'nozzle',
      'ganti part',
      'setting mould',
      'bongkar pasang mould',
      'press',
      'crusher',
    ],
    driver: 'Downtime mendadak pada mesin produksi dan penggantian/perbaikan mould di luar jadwal preventif.',
    mitigation: 'Terapkan jadwal Preventive Maintenance (PM) mingguan, siapkan spare-part fast-moving kritis, dan audit SMED setup mould.',
  },
  {
    name: 'Overload Produksi/Target',
    keywords: [
      'overload',
      'target',
      'kejar',
      'order',
      'urgent',
      'deadline',
      'produksi',
      'output',
      'export',
      'ekspor',
      'rush',
      'backlog',
      'tambahan shift',
      'kapasitas',
      'packing',
      'finishing',
      'sortir',
      'qc',
    ],
    driver: 'Lonjakan permintaan order mendesak dan ketidakseimbangan kapasitas lini produksi terhadap target bulanan.',
    mitigation: 'Lakukan smoothing jadwal PPIC, evaluasi rasio Direct Labour per lini, dan optimalkan pemanfaatan tenaga borongan saat peak season.',
  },
  {
    name: 'Maintenance Utility/Chiller',
    keywords: [
      'utility',
      'chiller',
      'kompresor',
      'compressor',
      'genset',
      'listrik',
      'panel',
      'pipa',
      'boiler',
      'cooling',
      'tower',
      'air',
      'pompa',
      'ac ',
      'trafo',
      'hydrant',
      'maintenance',
      'kalibrasi',
    ],
    driver: 'Pemeliharaan darurat infrastruktur utilitas pabrik (chiller, kompresor, kelistrikan) di luar jam operasional reguler.',
    mitigation: 'Jadwalkan overhaul utilitas secara terencana pada hari libur terjadwal dengan sistem shift bergilir teknisi utility.',
  },
  {
    name: 'Gudang/Bongkar Muat',
    keywords: [
      'gudang',
      'warehouse',
      'bongkar',
      'muat',
      'loading',
      'unloading',
      'kontainer',
      'container',
      'pengiriman',
      'delivery',
      'ekspedisi',
      'forklift',
      'stock opname',
      'stok',
      'material',
      'incoming',
      'outgoing',
      'mpc',
    ],
    driver: 'Kedatangan armada/kontainer di luar jam kerja normal serta aktivitas stock opname dan pengiriman akhir bulan.',
    mitigation: 'Tetapkan slot window penerimaan truk pemasok (booking dock), serta berlakukan split-shift tim logistik pada minggu tutup buku.',
  },
  {
    name: 'Support/Operasional',
    keywords: [],
    driver: 'Dukungan administrasi pabrik, kebersihan 5R, keamanan, audit internal, dan tugas lintas fungsi operasional.',
    mitigation: 'Standarisasi SOP persetujuan lembur (SPL) berbasis persetujuan Manajer Departemen sebelum pelaksanaan lembur non-produksi.',
  },
];

export function clusterOvertimeRootCauses(overtimeRecords: OvertimeRecord[]): OvertimeClusterBucket[] {
  const buckets = new Map<
    string,
    {
      clusterName: string;
      estimatedHours: number;
      estimatedCostIdr: number;
      frequencyCount: number;
      operationalDriver: string;
      mitigationAction: string;
    }
  >();

  for (const def of CLUSTER_DEFINITIONS) {
    buckets.set(def.name, {
      clusterName: def.name,
      estimatedHours: 0,
      estimatedCostIdr: 0,
      frequencyCount: 0,
      operationalDriver: def.driver,
      mitigationAction: def.mitigation,
    });
  }

  for (const rec of overtimeRecords) {
    const desc = `${rec.description} ${rec.department} ${rec.jobPosition}`.toLowerCase();
    let matchedName = 'Support/Operasional';

    for (const def of CLUSTER_DEFINITIONS) {
      if (def.keywords.length === 0) continue;
      if (def.keywords.some((kw) => desc.includes(kw))) {
        matchedName = def.name;
        break;
      }
    }

    const bucket = buckets.get(matchedName)!;
    bucket.estimatedHours += rec.paidHours;
    bucket.estimatedCostIdr += rec.upahLembur;
    bucket.frequencyCount += 1;
  }

  return Array.from(buckets.values())
    .map((b) => ({
      ...b,
      estimatedHours: Number(b.estimatedHours.toFixed(1)),
      estimatedCostIdr: Math.round(b.estimatedCostIdr),
    }))
    .filter((b) => b.frequencyCount > 0 || overtimeRecords.length === 0)
    .sort((a, b) => b.estimatedCostIdr - a.estimatedCostIdr || b.estimatedHours - a.estimatedHours);
}

/**
 * 100% Local, Deterministic TypeScript Executive Narrative & Annual Boardroom Report Engine.
 * Zero external API calls or paid keys required.
 */
export function generateExecutiveAnnualReport(
  analytics: AnalyticsSnapshot,
  overtimeRecords: OvertimeRecord[]
): GeminiExecutiveReport {
  const { kpis } = analytics;
  const monthsCovered = analytics.monthlySeries.length;
  const periodSpan =
    monthsCovered >= 2
      ? `${analytics.monthlySeries[0].periodLabel} – ${analytics.monthlySeries[monthsCovered - 1].periodLabel} (${monthsCovered} bulan)`
      : monthsCovered === 1
        ? analytics.monthlySeries[0].periodLabel
        : 'Master Database';

  const topDeptHeadcount = analytics.departmentBreakdown[0];
  const topOvertimeDept = analytics.overtimeByDept[0];
  const overtimeClusters = clusterOvertimeRootCauses(overtimeRecords);
  const topCluster = overtimeClusters[0];

  const overduePkwt = analytics.pkwtRadar.filter((p) => p.urgency === 'LEWAT JATUH TEMPO').length;
  const criticalPkwt = analytics.pkwtRadar.filter((p) => p.urgency === 'KRITIS <= 30 HARI').length;
  const warningPkwt = analytics.pkwtRadar.filter((p) => p.urgency === 'WARNING 31-60 HARI').length;
  const criticalBradford = analytics.bradfordWatchlist.filter((b) => b.riskLevel === 'KRITIS').length;
  const openConflicts = analytics.conflicts.filter((c) => !c.resolved).length;
  const totalCostVariance = analytics.overallCostAudits.reduce(
    (s, a) => s + Math.abs(a.block.varianceTotal),
    0
  );

  const otShareOfGross =
    kpis.totalGrossPayroll > 0
      ? Number(((kpis.totalOvertimeCost / kpis.totalGrossPayroll) * 100).toFixed(1))
      : 0;

  const headline = `Laporan Eksekutif HRGA PT Dinito Jaya Sakti (Kapuk Plant) — ${periodSpan}`;

  const overviewParagraph =
    `Selama periode ${periodSpan}, operasional Kapuk Plant mencatat kekuatan tenaga kerja aktif akhir periode sebanyak ` +
    `${formatNumber(kpis.activeHeadcountEnd)} karyawan (terdiri dari ${formatNumber(kpis.hrPayrollHeadcount)} HR Payroll, ` +
    `${formatNumber(kpis.fatPayrollHeadcount)} Hitung di FAT, dan ${formatNumber(kpis.officeNonPlantHeadcount)} roster Office/Non-Plant), ` +
    `dengan konsentrasi terbesar di departemen ${topDeptHeadcount ? `${topDeptHeadcount.department} (${topDeptHeadcount.total} orang)` : 'Produksi'}. ` +
    `Total beban Payroll Bruto mencapai ${formatIdr(kpis.totalGrossPayroll)} (Take Home Pay ${formatIdr(kpis.totalTakeHomePay)}) ` +
    `ditambah kontribusi statutory BPJS perusahaan sebesar ${formatIdr(kpis.totalStatutoryCompany)}. ` +
    `Tingkat kehadiran rata-rata berada di angka ${kpis.avgAttendancePct.toFixed(2)}% dengan tingkat turnover tahunan (Annualized Turnover Rate) ` +
    `${kpis.annualizedTurnoverRate.toFixed(2)}% (retensi ${kpis.retentionRate.toFixed(2)}%) dan total biaya lembur ${formatIdr(kpis.totalOvertimeCost)} ` +
    `(${otShareOfGross}% dari Payroll Bruto).`;

  const keyHighlights: string[] = [
    `Dinamika Tenaga Kerja: ${formatNumber(kpis.totalJoins)} karyawan masuk vs ${formatNumber(kpis.totalExits)} keluar (${kpis.voluntaryExits} sukarela, ${kpis.involuntaryExits} habis kontrak/non-sukarela), dengan rasio Early Attrition (<1 tahun) sebesar ${kpis.earlyAttritionRate.toFixed(1)}%.`,
    `Efisiensi Lembur & Borongan: Total ${formatNumber(kpis.totalOvertimeHoursPaid)} jam lembur dibayar (${formatIdr(kpis.totalOvertimeCost)}), didominasi departemen ${topOvertimeDept ? `${topOvertimeDept.department} (${formatIdrCompact(topOvertimeDept.upahLembur)})` : 'Produksi'}${topCluster ? ` dengan pemicu utama "${topCluster.clusterName}" (${formatIdrCompact(topCluster.estimatedCostIdr)})` : ''}. Total pembayaran borongan Produksi & MPC mencapai ${formatIdr(kpis.totalBoronganPayout)}.`,
    `Disiplin & K3 (Zero Accident Tracker): Total ${formatNumber(kpis.totalAlpaDays)} hari Alpa (A) tercatat di seluruh unit dengan ${formatNumber(kpis.totalKkIncidents)} hari/insiden Kecelakaan Kerja (KK) serta potongan barang hilang/rusak sebesar ${formatIdr(kpis.totalPotonganBarangHilang)}.`,
    `Kepatuhan Kontrak & Tata Kelola Data: Terdapat ${overduePkwt} kontrak PKWT melewati jatuh tempo, ${criticalPkwt} kontrak kritis (≤30 hari), rata-rata kelengkapan Master Database ${analytics.completenessAvg}%, serta ${openConflicts} temuan rekonsiliasi identitas/NIK yang perlu dituntaskan.`,
  ];

  const hrRiskMap: GeminiExecutiveReport['hrRiskMap'] = [
    {
      riskDomain: 'Turnover & Retensi',
      severity:
        kpis.annualizedTurnoverRate >= 15 || kpis.earlyAttritionRate >= 45
          ? 'TINGGI'
          : kpis.annualizedTurnoverRate >= 8
            ? 'SEDANG'
            : 'RENDAH',
      finding: `Annualized Turnover Rate ${kpis.annualizedTurnoverRate.toFixed(2)}% (${kpis.totalExits} keluar) dengan Early Attrition (<1 tahun) sebesar ${kpis.earlyAttritionRate.toFixed(1)}%.`,
      businessImpact: 'Meningkatkan biaya rekrutmen ulang, menurunkan produktivitas lini baru, dan memicu lembur pengganti di lini Direct Labour.',
      owner: 'HRGA Manager & Kepala Departemen Produksi',
    },
    {
      riskDomain: 'Kontrak PKWT',
      severity: overduePkwt > 0 || criticalPkwt >= 3 ? 'TINGGI' : warningPkwt > 0 ? 'SEDANG' : 'RENDAH',
      finding: `${overduePkwt} kontrak PKWT lewat jatuh tempo, ${criticalPkwt} kontrak kritis (≤30 hari), dan ${warningPkwt} kontrak berstatus warning (31–60 hari).`,
      businessImpact: 'Risiko kepatuhan UU Cipta Kerja / PP 35/2021 (potensi peralihan status demi hukum menjadi PKWTT jika kontrak kedaluwarsa tidak diperpanjang tepat waktu).',
      owner: 'Industrial Relations & HR Administration',
    },
    {
      riskDomain: 'Disiplin & Absensi',
      severity: kpis.avgAttendancePct < 94 || criticalBradford >= 4 ? 'TINGGI' : kpis.totalAlpaDays > 15 ? 'SEDANG' : 'RENDAH',
      finding: `Kehadiran rata-rata ${kpis.avgAttendancePct.toFixed(2)}% dengan ${kpis.totalAlpaDays} hari Alpa dan ${criticalBradford} karyawan berstatus Bradford Factor KRITIS.`,
      businessImpact: 'Ketidakhadiran mendadak mengganggu formasi shift (Grup A/B/C) dan memaksa rekan kerja mengambil jam lembur tambahan.',
      owner: 'Supervisor Shift & HR Operations',
    },
    {
      riskDomain: 'K3 & Kecelakaan Kerja',
      severity: kpis.totalKkIncidents >= 3 ? 'TINGGI' : kpis.totalKkIncidents >= 1 ? 'SEDANG' : 'RENDAH',
      finding:
        kpis.totalKkIncidents === 0
          ? 'Zero Accident tercapai sepanjang periode pelaporan tanpa kehilangan hari kerja akibat KK.'
          : `Tercatat ${kpis.totalKkIncidents} hari kehilangan kerja akibat Kecelakaan Kerja (KK) pada ${analytics.safetyLogs.length} kejadian.`,
      businessImpact: 'Berpotensi memengaruhi premi JKK BPJS Ketenagakerjaan, keselamatan operator, dan kelancaran operasional pabrik.',
      owner: 'Tim P2K3 / HSE Kapuk Plant',
    },
    {
      riskDomain: 'Integritas Data & Payroll',
      severity:
        openConflicts >= 3 || totalCostVariance > 100000 || analytics.overtimeComplianceAudit.nonCompliantCount > 5
          ? 'TINGGI'
          : openConflicts > 0 || analytics.completenessAvg < 90
            ? 'SEDANG'
            : 'RENDAH',
      finding: `${openConflicts} anomali NIK/identitas terbuka, kelengkapan database ${analytics.completenessAvg}%, ${analytics.overtimeComplianceAudit.nonCompliantCount} baris multiplier lembur menyimpang, dan ${kpis.totalRevisionCount} koreksi REVISI (${formatIdr(kpis.totalRevisionAmount)}).`,
      businessImpact: 'Berisiko menyebabkan kesalahan transfer payroll, koreksi berulang lintas bulan, dan hambatan audit FAT/eksternal.',
      owner: 'HR Payroll Officer & Tim FAT',
    },
  ];

  const potentialOtSaving = Math.round(kpis.totalOvertimeCost * 0.2);

  const strategicRoadmap: GeminiExecutiveReport['strategicRoadmap'] = [
    {
      priority: 'Q1',
      initiative: 'Penertiban Kontrak PKWT Kritis & Rekonsiliasi Master NIK Terpadu',
      targetKpi: `0 kontrak PKWT lewat jatuh tempo; kelengkapan Master Data ≥ 98%; 0 konflik NIK Payroll–FAT.`,
      estimatedImpact: 'Menghilangkan risiko hukum ketenagakerjaan & memangkas transaksi REVISI payroll hingga 70%.',
    },
    {
      priority: 'Q2',
      initiative: `Program Efisiensi Lembur Berbasis Akar Masalah (${topCluster ? topCluster.clusterName : 'Perbaikan Mesin & Overload'})`,
      targetKpi: 'Penurunan jam lembur dibayar sebesar 15%–20% melalui Preventive Maintenance & penjadwalan PPIC.',
      estimatedImpact: `Potensi penghematan biaya lembur sekitar ${formatIdr(potentialOtSaving)} per tahun.`,
    },
    {
      priority: 'Q3',
      initiative: 'Intervensi Disiplin Shift (Bradford Watchlist) & Program Retensi 90 Hari Pertama',
      targetKpi: 'Tingkat kehadiran ≥ 96,5%, penurunan hari Alpa ≥ 35%, dan Early Attrition (<1 tahun) < 25%.',
      estimatedImpact: 'Stabilitas output lini Direct Labour & pengurangan biaya rekrutmen/pelatihan ulang.',
    },
    {
      priority: 'Q4',
      initiative: 'Penguatan Zero Accident P2K3 & Optimalisasi Komposisi PKWT vs PKHL/Borongan',
      targetKpi: '0 insiden KK (Zero Accident), audit kepatuhan multiplier lembur Kemenaker 100%, serta kalibrasi budget UMP tahun depan.',
      estimatedImpact: 'Kesiapan penuh anggaran tenaga kerja tahunan & tata kelola K3 berstandar audit.',
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    modelUsed: 'DJS Local Deterministic Analytics Engine',
    executiveSummary: {
      headline,
      overviewParagraph,
      keyHighlights,
    },
    overtimeRootCauses: overtimeClusters,
    hrRiskMap,
    strategicRoadmap,
  };
}

export function generateWhatIfCommentary(
  inputs: WhatIfInputs,
  result: WhatIfResult,
  analytics: AnalyticsSnapshot
): string {
  const direction = result.netAnnualImpact <= 0 ? 'penghematan neto' : 'kenaikan anggaran neto';
  const absDelta = Math.abs(result.netAnnualImpact);

  const lines: string[] = [
    `Simulasi skenario menghasilkan ${direction} sebesar ${formatIdr(absDelta)} (${result.netImpactPct > 0 ? '+' : ''}${result.netImpactPct}%) terhadap baseline tahunan ${formatIdr(result.baselineAnnualTotalCost)}.`,
  ];

  if (inputs.overtimeEfficiencyPct > 0) {
    lines.push(
      `• Pengendalian lembur sebesar -${inputs.overtimeEfficiencyPct}% menghemat ${formatIdr(result.overtimeSavings)}/tahun — rekomendasi fokus pada klaster akar masalah lembur tertinggi di ${analytics.overtimeByDept[0]?.department || 'Produksi'}.`
    );
  }
  if (inputs.umpIncreasePct > 0) {
    lines.push(
      `• Proyeksi kenaikan UMP/Gaji Pokok +${inputs.umpIncreasePct}% menambah beban gaji pokok ${formatIdr(result.umpCostDelta)} serta eskalasi otomatis BPJS Perusahaan (8,89%) sebesar ${formatIdr(result.statutoryDelta)}.`
    );
  }
  if (inputs.convertPkhlToPkwtCount > 0) {
    lines.push(
      `• Konversi ${inputs.convertPkhlToPkwtCount} karyawan PKHL/Borongan ke PKWT memerlukan tambahan alokasi statutory & THR sebesar ${formatIdr(result.conversionCostDelta)}/tahun, namun meningkatkan stabilitas shift dan kepatuhan regulasi.`
    );
  }
  if (inputs.targetTurnoverReductionPct > 0) {
    lines.push(
      `• Penurunan turnover sebesar -${inputs.targetTurnoverReductionPct}% berpotensi menghemat biaya rekrutmen & onboarding sekitar ${formatIdr(result.replacementSavings)}/tahun.`
    );
  }

  return lines.join('\n');
}

export interface QaResponse {
  answer: string;
  highlights?: Array<{ label: string; value: string }>;
}

/**
 * 100% Local Indonesian HRGA Data Q&A Engine operating directly on the in-memory dataset.
 */
export function answerHrgaQuestion(
  rawQuestion: string,
  analytics: AnalyticsSnapshot,
  employees: MasterEmployee[],
  overtimeRecords: OvertimeRecord[]
): QaResponse {
  const q = rawQuestion.trim().toLowerCase();
  if (!q) {
    return {
      answer: 'Silakan masukkan pertanyaan terkait headcount, turnover, payroll, lembur, kontrak PKWT, absensi, K3, borongan, atau nama/NIK karyawan.',
    };
  }

  const { kpis } = analytics;

  // 1. Check if asking about a specific employee by NIK or Name
  const matchedEmp = employees.find(
    (e) =>
      (e.employeeCode.length >= 4 && q.includes(e.employeeCode.toLowerCase())) ||
      (e.name.length >= 5 && q.includes(e.name.toLowerCase()))
  );
  if (matchedEmp) {
    const empOt = overtimeRecords.filter(
      (o) => o.nik.toUpperCase() === matchedEmp.employeeCode.toUpperCase()
    );
    const totalOtHours = empOt.reduce((s, o) => s + o.paidHours, 0);
    const totalOtPay = empOt.reduce((s, o) => s + o.upahLembur, 0);
    const bradford = analytics.bradfordWatchlist.find((b) => b.nik === matchedEmp.employeeCode);

    return {
      answer:
        `Profil Karyawan ${matchedEmp.name} (NIK ${matchedEmp.employeeCode}): ` +
        `Bekerja di departemen ${matchedEmp.department} sebagai ${matchedEmp.jobPosition} (${matchedEmp.jobClassification}, status ${matchedEmp.employmentStatus}). ` +
        `Tanggal masuk: ${matchedEmp.joinDate || 'Tidak tercatat'} (masa kerja ${matchedEmp.lengthOfServiceYears ?? '-'} tahun), ` +
        `kelengkapan data master ${matchedEmp.completenessScore}%${matchedEmp.missingFields.length > 0 ? ` (kurang: ${matchedEmp.missingFields.join(', ')})` : ''}. ` +
        `Akumulasi lembur pada periode aktif: ${totalOtHours.toFixed(1)} jam dibayar (${formatIdr(totalOtPay)}).` +
        (bradford ? ` Skor Bradford: ${bradford.bradfordScore} (${bradford.alpaDays} hari Alpa, kehadiran ${bradford.attendancePct}%).` : ''),
      highlights: [
        { label: 'Departemen', value: matchedEmp.department },
        { label: 'Status', value: matchedEmp.employmentStatus },
        { label: 'Jam Lembur', value: `${totalOtHours.toFixed(1)} jam` },
        { label: 'Kelengkapan Data', value: `${matchedEmp.completenessScore}%` },
      ],
    };
  }

  // 2. Overtime / Lembur & Root Cause
  if (q.includes('lembur') || q.includes('overtime') || q.includes('akar masalah')) {
    const clusters = clusterOvertimeRootCauses(overtimeRecords);
    const topDept = analytics.overtimeByDept[0];
    const top3Earners = analytics.topOvertimeEarners
      .slice(0, 3)
      .map((e, i) => `${i + 1}. ${e.name} (${e.department}): ${e.paidHours} jam / ${formatIdr(e.upahLembur)}`)
      .join('; ');
    const topClustersStr = clusters
      .slice(0, 3)
      .map((c) => `${c.clusterName} (${c.estimatedHours} jam, ${formatIdrCompact(c.estimatedCostIdr)})`)
      .join(', ');

    return {
      answer:
        `Total jam lembur dibayar mencapai ${formatNumber(kpis.totalOvertimeHoursPaid)} jam (aktual tanpa istirahat ${formatNumber(kpis.totalOvertimeHoursActual)} jam) dengan biaya ${formatIdr(kpis.totalOvertimeCost)}. ` +
        `Departemen dengan biaya lembur tertinggi adalah ${topDept ? `${topDept.department} (${formatIdr(topDept.upahLembur)}, ${topDept.paidHours} jam)` : '-'}. ` +
        `Klaster akar masalah dominan: ${topClustersStr || 'Belum ada uraian lembur'}. ` +
        `Top 3 penerima lembur: ${top3Earners || '-'}. ` +
        `Audit kepatuhan Kemenaker mencatat rata-rata multiplier ${analytics.overtimeComplianceAudit.avgMultiplier}x dengan ${analytics.overtimeComplianceAudit.nonCompliantCount} transaksi perlu peninjauan dan ${analytics.overtimeComplianceAudit.fatZeroWageCount} baris FAT (upah Rp 0).`,
      highlights: [
        { label: 'Total Biaya Lembur', value: formatIdrCompact(kpis.totalOvertimeCost) },
        { label: 'Jam Dibayar', value: `${formatNumber(kpis.totalOvertimeHoursPaid)} jam` },
        { label: 'Dept Tertinggi', value: topDept?.department || '-' },
        { label: 'Rata-rata Multiplier', value: `${analytics.overtimeComplianceAudit.avgMultiplier}x` },
      ],
    };
  }

  // 3. PKWT Contract Expiry
  if (q.includes('pkwt') || q.includes('kontrak') || q.includes('jatuh tempo') || q.includes('habis')) {
    const overdue = analytics.pkwtRadar.filter((p) => p.urgency === 'LEWAT JATUH TEMPO');
    const critical = analytics.pkwtRadar.filter((p) => p.urgency === 'KRITIS <= 30 HARI');
    const warning = analytics.pkwtRadar.filter((p) => p.urgency === 'WARNING 31-60 HARI');
    const topUrgent = [...overdue, ...critical]
      .slice(0, 4)
      .map((p) => `${p.employee.name} (${p.employee.department}, sisa ${p.daysRemaining} hari)`)
      .join('; ');

    return {
      answer:
        `Dari total ${analytics.pkwtRadar.length} karyawan berstatus PKWT: ${overdue.length} kontrak telah LEWAT JATUH TEMPO, ${critical.length} berstatus KRITIS (≤ 30 hari), dan ${warning.length} berstatus WARNING (31–60 hari). ` +
        (topUrgent
          ? `Prioritas tindak lanjut segera: ${topUrgent}.`
          : 'Saat ini seluruh kontrak PKWT berada pada zona aman (> 60 hari).'),
      highlights: [
        { label: 'Lewat Jatuh Tempo', value: `${overdue.length} orang` },
        { label: 'Kritis (≤30 Hari)', value: `${critical.length} orang` },
        { label: 'Warning (31-60 Hari)', value: `${warning.length} orang` },
        { label: 'Total PKWT', value: `${analytics.pkwtRadar.length} orang` },
      ],
    };
  }

  // 4. Turnover / Resign / Mutasi In-Out
  if (q.includes('turnover') || q.includes('resign') || q.includes('keluar') || q.includes('masuk') || q.includes('mutasi') || q.includes('retensi')) {
    return {
      answer:
        `Tercatat ${formatNumber(kpis.totalJoins)} karyawan masuk dan ${formatNumber(kpis.totalExits)} karyawan keluar (${kpis.voluntaryExits} sukarela / mengundurkan diri, ${kpis.involuntaryExits} habis kontrak atau non-sukarela). ` +
        `Annualized Turnover Rate berada di ${kpis.annualizedTurnoverRate.toFixed(2)}% dengan Retention Rate ${kpis.retentionRate.toFixed(2)}% dan Early Attrition (< 1 tahun masa kerja) sebesar ${kpis.earlyAttritionRate.toFixed(1)}%.`,
      highlights: [
        { label: 'Annualized Turnover', value: `${kpis.annualizedTurnoverRate.toFixed(2)}%` },
        { label: 'Retention Rate', value: `${kpis.retentionRate.toFixed(2)}%` },
        { label: 'Early Attrition (<1 Thn)', value: `${kpis.earlyAttritionRate.toFixed(1)}%` },
        { label: 'Masuk / Keluar', value: `+${kpis.totalJoins} / -${kpis.totalExits}` },
      ],
    };
  }

  // 5. Attendance / Absensi / Alpa / Bradford / K3 / Shift
  if (
    q.includes('absen') ||
    q.includes('hadir') ||
    q.includes('alpa') ||
    q.includes('bradford') ||
    q.includes('k3') ||
    q.includes('kecelakaan') ||
    q.includes('shift') ||
    q.includes('disiplin')
  ) {
    const topWatch = analytics.bradfordWatchlist
      .slice(0, 3)
      .map((w) => `${w.name} (${w.department}: skor ${w.bradfordScore}, ${w.alpaDays} Alpa, potongan ${formatIdrCompact(w.potonganKehadiranIdr)})`)
      .join('; ');
    return {
      answer:
        `Tingkat kehadiran rata-rata pabrik adalah ${kpis.avgAttendancePct.toFixed(2)}% dengan total ${formatNumber(kpis.totalAlpaDays)} hari Alpa (A) dan ${formatNumber(kpis.totalKkIncidents)} hari insiden Kecelakaan Kerja (KK). ` +
        `Distribusi shift kerja: Shift 1 (${formatNumber(analytics.shiftDistribution.shift1)} hari), Shift 2 (${formatNumber(analytics.shiftDistribution.shift2)} hari), Shift 3 (${formatNumber(analytics.shiftDistribution.shift3)} hari). ` +
        `Watchlist Bradford Factor tertinggi: ${topWatch || 'Tidak ada karyawan berisiko tinggi'}.`,
      highlights: [
        { label: 'Rata-rata Kehadiran', value: `${kpis.avgAttendancePct.toFixed(2)}%` },
        { label: 'Total Hari Alpa', value: `${kpis.totalAlpaDays} hari` },
        { label: 'Insiden K3 (KK)', value: `${kpis.totalKkIncidents} hari` },
        { label: 'Watchlist Kritis', value: `${analytics.bradfordWatchlist.filter((w) => w.riskLevel === 'KRITIS').length} orang` },
      ],
    };
  }

  // 6. Payroll / Gaji / BPJS / Statutory / Potongan / Borongan / Revisi
  if (
    q.includes('payroll') ||
    q.includes('gaji') ||
    q.includes('biaya') ||
    q.includes('bpjs') ||
    q.includes('statutory') ||
    q.includes('borongan') ||
    q.includes('revisi') ||
    q.includes('thp') ||
    q.includes('potongan')
  ) {
    return {
      answer:
        `Total Beban Payroll Bruto mencapai ${formatIdr(kpis.totalGrossPayroll)} dengan Take Home Pay ${formatIdr(kpis.totalTakeHomePay)}. ` +
        `Rata-rata Gaji Pokok HR-Calculated (tidak termasuk baris kosong FAT) adalah ${formatIdr(kpis.avgHrBasicSalary)} dan rata-rata THP ${formatIdr(kpis.avgHrTakeHomePay)}. ` +
        `Beban Statutory Perusahaan sebesar ${formatIdr(kpis.totalStatutoryCompany)} (BPJS Kes 4%: ${formatIdrCompact(kpis.bpjsKesCompany)}, JHT 3,7%: ${formatIdrCompact(kpis.jhtCompany)}, JKK: ${formatIdrCompact(kpis.jkkCompany)}, JKM: ${formatIdrCompact(kpis.jkmCompany)}). ` +
        `Total pembayaran Borongan (Produksi & MPC): ${formatIdr(kpis.totalBoronganPayout)}, Potongan Barang Hilang/Rusak: ${formatIdr(kpis.totalPotonganBarangHilang)}, dan Koreksi REVISI: ${kpis.totalRevisionCount} baris (${formatIdr(kpis.totalRevisionAmount)}).`,
      highlights: [
        { label: 'Payroll Bruto', value: formatIdrCompact(kpis.totalGrossPayroll) },
        { label: 'Take Home Pay', value: formatIdrCompact(kpis.totalTakeHomePay) },
        { label: 'Statutory BPJS', value: formatIdrCompact(kpis.totalStatutoryCompany) },
        { label: 'Total Borongan', value: formatIdrCompact(kpis.totalBoronganPayout) },
      ],
    };
  }

  // 7. Audit / NIK / Anomali / Kelengkapan
  if (q.includes('audit') || q.includes('nik') || q.includes('konflik') || q.includes('anomali') || q.includes('lengkap')) {
    const open = analytics.conflicts.filter((c) => !c.resolved);
    return {
      answer:
        `Pusat Integritas Data mendeteksi ${open.length} temuan terbuka (${open.filter((c) => c.conflictType === 'NIK_CONFLICT_SAME_ACCOUNT').length} konflik NIK rekening sama, ` +
        `${open.filter((c) => c.conflictType === 'FUZZY_NAME_MATCH').length} potensi duplikasi ejaan nama, ` +
        `${open.filter((c) => c.conflictType === 'UNREGISTERED_WORKER').length} karyawan belum ada di Master DB, dan ` +
        `${open.filter((c) => c.conflictType === 'STALE_RESIGNED').length} karyawan resign masih di daftar aktif). ` +
        `Rata-rata skor kelengkapan Master Database saat ini ${analytics.completenessAvg}%. Anda dapat menyelesaikan konflik NIK secara 1-klik pada Tab Audit Data & Rekonsiliasi NIK.`,
      highlights: [
        { label: 'Temuan Terbuka', value: `${open.length} kasus` },
        { label: 'Kelengkapan Master', value: `${analytics.completenessAvg}%` },
        { label: 'HR vs FAT Aktif', value: `${analytics.headcountBridge.hrPayrollActive} / ${analytics.headcountBridge.fatPayrollActive}` },
        { label: 'Office Non-Plant', value: `${analytics.headcountBridge.officeNonPlantRoster} orang` },
      ],
    };
  }

  // 8. Default Executive Summary fallback
  const topDept = analytics.departmentBreakdown[0];
  return {
    answer:
      `Ringkasan PT Dinito Jaya Sakti (Kapuk Plant): Active Headcount akhir periode ${formatNumber(kpis.activeHeadcountEnd)} karyawan (departemen terbesar: ${topDept?.department || '-'} dengan ${topDept?.total || 0} orang), ` +
      `Annualized Turnover ${kpis.annualizedTurnoverRate.toFixed(2)}%, rata-rata kehadiran ${kpis.avgAttendancePct.toFixed(2)}%, ` +
      `total Payroll Bruto ${formatIdr(kpis.totalGrossPayroll)}, dan biaya lembur ${formatIdr(kpis.totalOvertimeCost)}. ` +
      `Coba tanyakan lebih spesifik mengenai: "lembur & akar masalah", "kontrak PKWT kritis", "turnover & retensi", "absensi & Bradford", "payroll & BPJS", "audit NIK", atau ketik nama/NIK karyawan tertentu.`,
    highlights: [
      { label: 'Headcount Aktif', value: `${kpis.activeHeadcountEnd} orang` },
      { label: 'Payroll Bruto', value: formatIdrCompact(kpis.totalGrossPayroll) },
      { label: 'Biaya Lembur', value: formatIdrCompact(kpis.totalOvertimeCost) },
      { label: 'Kehadiran', value: `${kpis.avgAttendancePct.toFixed(2)}%` },
    ],
  };
}
