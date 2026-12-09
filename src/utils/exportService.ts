import * as XLSX from 'xlsx';
import type { AnalyticsSnapshot, MasterDatabaseDataset } from '../types/hrga';

export function buildConsolidatedMasterWorkbook(
  analytics: AnalyticsSnapshot,
  masterDb: MasterDatabaseDataset | null
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const { kpis } = analytics;

  // 1. Executive_KPIs
  const kpiRows = [
    { Metrik: 'Perusahaan / Plant', Nilai: 'PT Dinito Jaya Sakti — Kapuk Plant', Satuan: '-' },
    { Metrik: 'Tanggal Ekspor', Nilai: new Date().toLocaleDateString('id-ID'), Satuan: '-' },
    { Metrik: 'Active Headcount Akhir Periode', Nilai: kpis.activeHeadcountEnd, Satuan: 'Orang' },
    { Metrik: 'Headcount HR Payroll', Nilai: kpis.hrPayrollHeadcount, Satuan: 'Orang' },
    { Metrik: 'Headcount Hitung di FAT', Nilai: kpis.fatPayrollHeadcount, Satuan: 'Orang' },
    { Metrik: 'Headcount Office / Non-Plant', Nilai: kpis.officeNonPlantHeadcount, Satuan: 'Orang' },
    { Metrik: 'Total Rekrutmen (Masuk)', Nilai: kpis.totalJoins, Satuan: 'Orang' },
    { Metrik: 'Total Terminasi (Keluar)', Nilai: kpis.totalExits, Satuan: 'Orang' },
    { Metrik: 'Annualized Turnover Rate', Nilai: kpis.annualizedTurnoverRate, Satuan: '%' },
    { Metrik: 'Early Attrition Rate (< 1 Thn)', Nilai: kpis.earlyAttritionRate, Satuan: '%' },
    { Metrik: 'Retention Rate', Nilai: kpis.retentionRate, Satuan: '%' },
    { Metrik: 'Tingkat Kehadiran Rata-Rata', Nilai: kpis.avgAttendancePct, Satuan: '%' },
    { Metrik: 'Total Hari Alpa (A)', Nilai: kpis.totalAlpaDays, Satuan: 'Hari' },
    { Metrik: 'Insiden Kecelakaan Kerja (KK)', Nilai: kpis.totalKkIncidents, Satuan: 'Hari' },
    { Metrik: 'Total Jam Lembur Dibayar', Nilai: kpis.totalOvertimeHoursPaid, Satuan: 'Jam' },
    { Metrik: 'Total Biaya Lembur', Nilai: kpis.totalOvertimeCost, Satuan: 'IDR' },
    { Metrik: 'Total Beban Payroll Bruto', Nilai: kpis.totalGrossPayroll, Satuan: 'IDR' },
    { Metrik: 'Total Take Home Pay (THP)', Nilai: kpis.totalTakeHomePay, Satuan: 'IDR' },
    { Metrik: 'Total Beban Statutory Perusahaan (BPJS)', Nilai: kpis.totalStatutoryCompany, Satuan: 'IDR' },
    { Metrik: 'Potongan Barang Hilang / Rusak', Nilai: kpis.totalPotonganBarangHilang, Satuan: 'IDR' },
    { Metrik: 'Total Pembayaran Borongan (Produksi + MPC)', Nilai: kpis.totalBoronganPayout, Satuan: 'IDR' },
    { Metrik: 'Rata-rata Gaji Pokok HR (Non-FAT)', Nilai: kpis.avgHrBasicSalary, Satuan: 'IDR' },
    { Metrik: 'Skor Kelengkapan Master Database', Nilai: analytics.completenessAvg, Satuan: '%' },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'Executive_KPIs');

  // 2. Master_Karyawan_Clean
  const masterRows = (masterDb?.activeEmployees ?? []).map((e) => ({
    NIK: e.employeeCode,
    Nama: e.name,
    Departemen: e.department,
    Jabatan: e.jobPosition,
    Klasifikasi: e.jobClassification,
    Status_Kerja: e.employmentStatus,
    Tanggal_Masuk: e.joinDate || '-',
    Masa_Kerja_Thn: e.lengthOfServiceYears ?? '-',
    Akhir_Kontrak: e.contractDeadlineDate || '-',
    Sisa_Hari_Kontrak: e.deadlineDays ?? '-',
    Usia: e.age ?? '-',
    Gender: e.gender,
    Agama: e.religion,
    Domisili: e.domicileCity,
    Pendidikan: e.education,
    PTKP: e.statusPtkp,
    Kategori_TER: e.kategoriPph21,
    Bank: e.bank,
    Skor_Kelengkapan_Pct: e.completenessScore,
    Field_Kosong: e.missingFields.join(', ') || '-',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(masterRows.length > 0 ? masterRows : [{ Info: 'Tidak ada data master karyawan' }]),
    'Master_Karyawan_Clean'
  );

  // 3. Mutasi_In_Out
  const movementRows = analytics.movements.map((m) => ({
    Periode: m.periodLabel,
    Tipe: m.type === 'JOIN' ? 'MASUK' : 'KELUAR',
    NIK: m.nik,
    Nama: m.name,
    Departemen: m.department,
    Jabatan: m.jobPosition,
    Tanggal: m.eventDate || '-',
    Sumber_Sinyal: m.signalSource,
    Kategori_Keluar: m.exitCategory || '-',
    Masa_Kerja_Bulan: m.tenureMonths ?? '-',
    Keterangan: m.reason,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(movementRows.length > 0 ? movementRows : [{ Info: 'Belum ada data mutasi' }]),
    'Mutasi_In_Out'
  );

  // 4. Rekap_Payroll_Bulanan
  const payrollRows = analytics.monthlySeries.map((m) => ({
    Periode: m.periodLabel,
    Headcount_Aktif: m.activeHeadcount,
    HR_Payroll_Count: m.hrPayrollCount,
    FAT_Count: m.fatPayrollCount,
    Gaji_Pokok_IDR: m.basicSalary,
    Insentif_IDR: m.insentif,
    Lembur_IDR: m.overtimePay,
    Revisi_IDR: m.revisiPay,
    BPJS_Perusahaan_IDR: m.companyBpjsTotal,
    Payroll_Bruto_IDR: m.grossPayroll,
    Take_Home_Pay_IDR: m.takeHomePay,
    Potongan_Kehadiran_IDR: m.potonganKehadiran,
    Potongan_Barang_Hilang_IDR: m.potonganBarangHilang,
    Borongan_IDR: m.boronganTotal,
    Selisih_Overall_Cost_IDR: m.overallCostVariance,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(payrollRows.length > 0 ? payrollRows : [{ Info: 'Belum ada laporan payroll bulanan' }]),
    'Rekap_Payroll_Bulanan'
  );

  // 5. Rekap_Absensi_Bulanan
  const absensiRows = analytics.monthlySeries.map((m) => ({
    Periode: m.periodLabel,
    Headcount: m.activeHeadcount,
    Rata_Rata_Kehadiran_Pct: m.attendancePct,
    Total_Alpa_Hari: m.alpaDays,
    Insiden_KK_Hari: m.kkIncidents,
    Turnover_Bulanan_Pct: m.turnoverRatePct,
    Masuk: m.joins,
    Keluar: m.exits,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(absensiRows.length > 0 ? absensiRows : [{ Info: 'Belum ada data absensi' }]),
    'Rekap_Absensi_Bulanan'
  );

  // 6. Rekap_Lembur_Dept
  const lemburRows = analytics.overtimeByDept.map((d) => ({
    Departemen: d.department,
    Jam_Dengan_Istirahat: d.hoursWithBreak,
    Jam_Tanpa_Istirahat: d.hoursWithoutBreak,
    Jam_Dibayar: d.paidHours,
    Jam_Hari_Kerja: d.hariKerjaHours,
    Jam_Libur_Nasional: d.liburNasionalHours,
    Rata_Rata_Multiplier: d.avgMultiplier,
    Total_Upah_Lembur_IDR: d.upahLembur,
    Baris_FAT_Upah_Nol: d.fatZeroCount,
    Temuan_Multiplier: d.nonCompliantCount,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(lemburRows.length > 0 ? lemburRows : [{ Info: 'Belum ada data lembur' }]),
    'Rekap_Lembur_Dept'
  );

  // 7. Audit_Data_Anomalies
  const anomalyRows = analytics.conflicts.map((c) => ({
    ID_Temuan: c.id,
    Tipe_Anomali: c.conflictType,
    Tingkat: c.severity,
    NIK_Utama: c.canonicalNik,
    Nama_Utama: c.canonicalName,
    NIK_Sekunder: c.secondaryNik,
    Nama_Sekunder: c.secondaryName,
    Departemen: c.department,
    Rekening_Tersamar: c.accountNumberMasked,
    Kemiripan_Pct: Math.round(c.similarityScore * 100),
    Status: c.resolved ? 'TERSELESAIKAN' : 'TERBUKA',
    Penjelasan: c.explanation,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(anomalyRows.length > 0 ? anomalyRows : [{ Info: 'Tidak ditemukan anomali integritas data' }]),
    'Audit_Data_Anomalies'
  );

  return wb;
}

export function exportConsolidatedMasterExcel(
  analytics: AnalyticsSnapshot,
  masterDb: MasterDatabaseDataset | null
): void {
  const wb = buildConsolidatedMasterWorkbook(analytics, masterDb);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `DJS_HRGA_Konsolidasi_Tahunan_${stamp}.xlsx`);
}
