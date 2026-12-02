import { useEffect, useState } from 'react';
import { Download, FileDown, Printer } from 'lucide-react';
import { apiRequest, downloadCsv, formatRupiah, formatTanggalID } from '../lib/api';
import {
  buildKopSuratHtml,
  downloadHtmlDocument,
  escapeHtml,
  printDocumentSync,
  resolveImageAsDataUrl,
} from '../lib/print';
import type { MailLog, PaymentRecord, SchoolSettings, Student, Teacher } from '../types';
import { KopSuratView } from './KopSuratView';

interface ReportsViewProps {
  token: string;
  schoolSettings: SchoolSettings | null;
}

type ReportKind = 'payments' | 'students' | 'teachers' | 'mail';

export function ReportsView({ token, schoolSettings }: ReportsViewProps) {
  const [reportKind, setReportKind] = useState<ReportKind>('payments');
  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [mailLogs, setMailLogs] = useState<MailLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    async function loadAll() {
      setLoading(true);
      setLoadError('');
      try {
        const [st, pay, tc, ml] = await Promise.all([
          apiRequest<Student[]>('/api/students', { token }),
          apiRequest<PaymentRecord[]>('/api/payments', { token }),
          apiRequest<Teacher[]>('/api/teachers', { token }),
          apiRequest<MailLog[]>('/api/mail-logs', { token }),
        ]);
        setStudents(st);
        setPayments(pay);
        setTeachers(tc);
        setMailLogs(ml);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Gagal memuat data laporan.');
      } finally {
        setLoading(false);
      }
    }
    loadAll();
  }, [token]);

  function handleExportCsv() {
    if (reportKind === 'payments') {
      downloadCsv(
        'Laporan_Pembayaran_SMK_YABOS.csv',
        ['No Kuitansi', 'NISN', 'Nama Siswa', 'Kelas', 'Jenis Pembayaran', 'Periode', 'Nominal', 'Status', 'Tanggal Bayar'],
        payments.map((p) => [
          p.receipt_no || '-',
          p.student_nisn || '',
          p.student_name || '',
          p.student_kelas || '',
          p.category,
          p.period_label,
          p.amount,
          p.status,
          p.paid_at || '-',
        ])
      );
    } else if (reportKind === 'students') {
      downloadCsv(
        'Laporan_Data_Siswa_SMK_YABOS.csv',
        ['NISN', 'NIPD', 'Nama', 'Jurusan', 'Kelas', 'Asal Sekolah', 'Tahun Masuk', 'Status', 'No Telepon'],
        students.map((s) => [
          s.nisn,
          s.nipd,
          s.nama,
          s.jurusan,
          s.kelas,
          s.asal_sekolah,
          s.tahun_masuk,
          s.status_siswa,
          s.no_telepon,
        ])
      );
    } else if (reportKind === 'teachers') {
      downloadCsv(
        'Laporan_Data_Guru_SMK_YABOS.csv',
        ['NIY', 'Kode Guru', 'NIK', 'Nama', 'Jabatan', 'Riwayat Pendidikan', 'Bidang Keahlian', 'No Telepon', 'Status'],
        teachers.map((t) => [
          t.niy,
          t.kode_guru,
          t.nik,
          t.nama,
          (t.jabatan || []).join('; '),
          (t.riwayat_pendidikan || []).join('; '),
          t.bidang_keahlian,
          t.no_telepon,
          t.status_guru,
        ])
      );
    } else {
      downloadCsv(
        'Arsip_Surat_Masuk_Keluar_SMK_YABOS.csv',
        ['No Agenda', 'Jenis', 'Nomor Surat', 'Tanggal Surat', 'Pengirim / Tujuan', 'Perihal', 'Sifat'],
        mailLogs.map((m) => [
          m.no_agenda,
          m.type,
          m.nomor_surat,
          m.tanggal_surat,
          m.pengirim_atau_tujuan,
          m.perihal,
          m.sifat,
        ])
      );
    }
  }

  const totalPaid = payments.filter((p) => p.status === 'LUNAS').reduce((a, b) => a + b.paid_amount, 0);
  const totalUnpaid = payments.filter((p) => p.status === 'BELUM BAYAR').reduce((a, b) => a + b.amount, 0);

  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [printNotice, setPrintNotice] = useState('');

  function buildPrintableReportBody(logoSrc: string, sigSrc: string, stampSrc: string): { title: string; body: string } {
    const kop = buildKopSuratHtml(schoolSettings, logoSrc, false);
    const titleMap: Record<ReportKind, string> = {
      payments: 'LAPORAN REKAPITULASI PEMBAYARAN & TAGIHAN SISWA',
      students: 'LAPORAN DATA INDUK PESERTA DIDIK',
      teachers: 'LAPORAN DATA PENDIDIK & TENAGA KEPENDIDIKAN',
      mail: 'BUKU AGENDA & ARSIP SURAT MASUK / KELUAR',
    };
    const reportTitle = titleMap[reportKind];
    const todayStr = formatTanggalID(new Date().toISOString().slice(0, 10));

    let tableHtml = '';
    if (reportKind === 'payments') {
      tableHtml = `
        <table>
          <thead><tr><th>No</th><th>No. Kuitansi</th><th>Nama Siswa</th><th>Kelas</th><th>Jenis Pembayaran</th><th style="text-align:right;">Nominal</th><th>Status</th></tr></thead>
          <tbody>
            ${payments
              .map(
                (p, idx) => `<tr>
                <td>${idx + 1}</td>
                <td style="font-family:monospace;">${escapeHtml(p.receipt_no || '-')}</td>
                <td>${escapeHtml(p.student_name)}</td>
                <td>${escapeHtml(p.student_kelas)}</td>
                <td>${escapeHtml(p.category)}${p.period_label ? ` (${escapeHtml(p.period_label)})` : ''}</td>
                <td style="text-align:right;font-family:monospace;">${escapeHtml(formatRupiah(p.amount))}</td>
                <td style="font-weight:700;">${escapeHtml(p.status)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
        <div style="margin-top:12px;padding-top:8px;border-top:1.5px solid #000;display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
          <span>Total Terbayar (Lunas): ${escapeHtml(formatRupiah(totalPaid))}</span>
          <span>Total Tunggakan (Belum Bayar): ${escapeHtml(formatRupiah(totalUnpaid))}</span>
        </div>
      `;
    } else if (reportKind === 'students') {
      tableHtml = `
        <table>
          <thead><tr><th>No</th><th>NISN</th><th>NIPD</th><th>Nama Lengkap</th><th>Kelas</th><th>Jurusan</th><th>Thn Masuk</th><th>Status</th></tr></thead>
          <tbody>
            ${students
              .map(
                (s, idx) => `<tr>
                <td>${idx + 1}</td>
                <td style="font-family:monospace;">${escapeHtml(s.nisn)}</td>
                <td style="font-family:monospace;">${escapeHtml(s.nipd || '-')}</td>
                <td>${escapeHtml(s.nama)}</td>
                <td>${escapeHtml(s.kelas)}</td>
                <td>${escapeHtml(s.jurusan)}</td>
                <td style="font-family:monospace;">${escapeHtml(s.tahun_masuk)}</td>
                <td style="font-weight:700;">${escapeHtml(s.status_siswa)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else if (reportKind === 'teachers') {
      tableHtml = `
        <table>
          <thead><tr><th>No</th><th>NIY</th><th>Kode</th><th>Nama Lengkap</th><th>Jabatan</th><th>Riwayat Pendidikan</th><th>Bidang Keahlian</th><th>Status</th></tr></thead>
          <tbody>
            ${teachers
              .map(
                (t, idx) => `<tr>
                <td>${idx + 1}</td>
                <td style="font-family:monospace;">${escapeHtml(t.niy)}</td>
                <td style="font-family:monospace;">${escapeHtml(t.kode_guru)}</td>
                <td>${escapeHtml(t.nama)}</td>
                <td>${escapeHtml((t.jabatan || []).join(', ') || '-')}</td>
                <td>${escapeHtml((t.riwayat_pendidikan || []).join(', ') || '-')}</td>
                <td>${escapeHtml(t.bidang_keahlian)}</td>
                <td style="font-weight:700;">${escapeHtml(t.status_guru)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } else {
      tableHtml = `
        <table>
          <thead><tr><th>No</th><th>Agenda</th><th>Jenis</th><th>Nomor Surat</th><th>Tgl Surat</th><th>Pengirim / Tujuan</th><th>Perihal</th></tr></thead>
          <tbody>
            ${mailLogs
              .map(
                (m, idx) => `<tr>
                <td>${idx + 1}</td>
                <td style="font-family:monospace;">${escapeHtml(m.no_agenda)}</td>
                <td style="font-weight:700;">${escapeHtml(m.type)}</td>
                <td style="font-family:monospace;">${escapeHtml(m.nomor_surat)}</td>
                <td>${escapeHtml(formatTanggalID(m.tanggal_surat))}</td>
                <td>${escapeHtml(m.pengirim_atau_tujuan)}</td>
                <td>${escapeHtml(m.perihal)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    }

    const body = `
      ${kop}
      <div style="text-align:center;margin-bottom:18px;">
        <div style="font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;">${escapeHtml(reportTitle)}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">Dicetak pada ${escapeHtml(todayStr)}</div>
      </div>
      ${tableHtml}
      <div style="margin-top:36px;display:flex;justify-content:flex-end;font-size:12px;">
        <div style="text-align:center;min-width:220px;position:relative;">
          <div>Sri Agung, ${escapeHtml(todayStr)}</div>
          <div style="font-weight:700;">Kepala ${escapeHtml(schoolSettings?.school_name || 'SMK YABOS')}</div>
          <div style="height:64px;position:relative;display:flex;align-items:center;justify-content:center;">
            ${stampSrc ? `<img src="${escapeHtml(stampSrc)}" alt="Cap" style="position:absolute;left:14px;top:2px;width:62px;height:62px;object-fit:contain;opacity:0.85;mix-blend-mode:multiply;" />` : ''}
            ${sigSrc ? `<img src="${escapeHtml(sigSrc)}" alt="TTD" style="max-height:56px;max-width:140px;object-fit:contain;mix-blend-mode:multiply;position:relative;z-index:1;" />` : ''}
          </div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(schoolSettings?.headmaster_name || 'Kepala Sekolah')}</div>
          ${schoolSettings?.headmaster_niy ? `<div style="font-family:monospace;font-size:11px;">NIY. ${escapeHtml(schoolSettings.headmaster_niy)}</div>` : ''}
        </div>
      </div>
    `;

    return { title: reportTitle, body };
  }

  const reportTableCss = `
    table { width: 100%; border-collapse: collapse; font-size: 11px; font-family: Arial, sans-serif; }
    th, td { border-bottom: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { border-top: 1.5px solid #000; border-bottom: 1.5px solid #000; background: #f8fafc; font-weight: 700; }
  `;

  function handlePrintReport() {
    setPrintNotice('');
    const logoSrc = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
    const sigSrc = schoolSettings?.headmaster_signature_url || '';
    const stampSrc = schoolSettings?.stamp_url || '';
    const { title, body } = buildPrintableReportBody(logoSrc, sigSrc, stampSrc);
    const { printed } = printDocumentSync(title, body, reportTableCss);
    if (!printed) {
      setPrintNotice(
        'Dialog cetak langsung dibatasi oleh frame preview browser. File laporan siap-cetak otomatis diunduh — buka file tersebut untuk mencetak.'
      );
      void handleDownloadReportHtml();
    }
  }

  async function handleDownloadReportHtml() {
    setDownloadingHtml(true);
    try {
      const [logoSrc, sigSrc, stampSrc] = await Promise.all([
        resolveImageAsDataUrl(schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png'),
        schoolSettings?.headmaster_signature_url
          ? resolveImageAsDataUrl(schoolSettings.headmaster_signature_url)
          : Promise.resolve(''),
        schoolSettings?.stamp_url ? resolveImageAsDataUrl(schoolSettings.stamp_url) : Promise.resolve(''),
      ]);
      const { title, body } = buildPrintableReportBody(logoSrc, sigSrc, stampSrc);
      downloadHtmlDocument(`Laporan_${reportKind}_SMK_YABOS.html`, title, body, reportTableCss);
    } finally {
      setDownloadingHtml(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Laporan, Arsip & Cetak</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih jenis laporan resmi dengan Kop Surat sekolah, ekspor CSV, atau cetak langsung ke PDF/kertas A4.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Unduh CSV
            </button>
            <button
              type="button"
              disabled={downloadingHtml}
              onClick={handleDownloadReportHtml}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <FileDown className="w-4 h-4" />
              Unduh Cetak (.html)
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak Laporan
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            {printNotice}
          </div>
        )}

        <div className="mt-4 inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {[
            { id: 'payments', label: 'Laporan Keuangan' },
            { id: 'students', label: 'Laporan Data Siswa' },
            { id: 'teachers', label: 'Laporan Data Guru' },
            { id: 'mail', label: 'Arsip Surat Masuk & Keluar' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportKind(t.id as ReportKind)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                reportKind === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Printable Official Report Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-9 print-sheet text-black">
        <KopSuratView settings={schoolSettings} />

        <div className="text-center mb-6">
          <h3 className="text-base sm:text-lg font-bold uppercase tracking-wide">
            {reportKind === 'payments' && 'LAPORAN REKAPITULASI PEMBAYARAN & TAGIHAN SISWA'}
            {reportKind === 'students' && 'LAPORAN DATA INDUK PESERTA DIDIK'}
            {reportKind === 'teachers' && 'LAPORAN DATA PENDIDIK & TENAGA KEPENDIDIKAN'}
            {reportKind === 'mail' && 'BUKU AGENDA & ARSIP SURAT MASUK / KELUAR'}
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Dicetak pada {formatTanggalID(new Date().toISOString().slice(0, 10))}
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 text-center py-8">Menyiapkan data laporan...</p>
        ) : loadError ? (
          <p className="text-sm text-rose-600 text-center py-8">{loadError}</p>
        ) : (
          <div className="overflow-x-auto">
            {reportKind === 'payments' && (
              <>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-black bg-slate-50">
                      <th className="py-2 px-2.5">No</th>
                      <th className="py-2 px-2.5">No. Kuitansi</th>
                      <th className="py-2 px-2.5">Nama Siswa</th>
                      <th className="py-2 px-2.5">Kelas</th>
                      <th className="py-2 px-2.5">Jenis Pembayaran</th>
                      <th className="py-2 px-2.5 text-right">Nominal</th>
                      <th className="py-2 px-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payments.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="py-2 px-2.5 tabular-nums">{idx + 1}</td>
                        <td className="py-2 px-2.5 font-mono">{p.receipt_no || '-'}</td>
                        <td className="py-2 px-2.5 font-medium">{p.student_name}</td>
                        <td className="py-2 px-2.5">{p.student_kelas}</td>
                        <td className="py-2 px-2.5">
                          {p.category} {p.period_label ? `(${p.period_label})` : ''}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">{formatRupiah(p.amount)}</td>
                        <td className="py-2 px-2.5 font-semibold">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-4 pt-3 border-t border-black flex flex-wrap justify-between gap-4 text-xs font-bold">
                  <span>Total Terbayar (Lunas): {formatRupiah(totalPaid)}</span>
                  <span>Total Tunggakan (Belum Bayar): {formatRupiah(totalUnpaid)}</span>
                </div>
              </>
            )}

            {reportKind === 'students' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-black bg-slate-50">
                    <th className="py-2 px-2.5">No</th>
                    <th className="py-2 px-2.5">NISN</th>
                    <th className="py-2 px-2.5">NIPD</th>
                    <th className="py-2 px-2.5">Nama Lengkap</th>
                    <th className="py-2 px-2.5">Kelas</th>
                    <th className="py-2 px-2.5">Jurusan</th>
                    <th className="py-2 px-2.5">Tahun Masuk</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.map((s, idx) => (
                    <tr key={s.id}>
                      <td className="py-2 px-2.5 tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-mono">{s.nisn}</td>
                      <td className="py-2 px-2.5 font-mono">{s.nipd || '-'}</td>
                      <td className="py-2 px-2.5 font-medium">{s.nama}</td>
                      <td className="py-2 px-2.5">{s.kelas}</td>
                      <td className="py-2 px-2.5">{s.jurusan}</td>
                      <td className="py-2 px-2.5 font-mono">{s.tahun_masuk}</td>
                      <td className="py-2 px-2.5 font-semibold">{s.status_siswa}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportKind === 'teachers' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-black bg-slate-50">
                    <th className="py-2 px-2.5">No</th>
                    <th className="py-2 px-2.5">NIY</th>
                    <th className="py-2 px-2.5">Kode</th>
                    <th className="py-2 px-2.5">Nama Lengkap</th>
                    <th className="py-2 px-2.5">Jabatan</th>
                    <th className="py-2 px-2.5">Riwayat Pendidikan</th>
                    <th className="py-2 px-2.5">Bidang Keahlian</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {teachers.map((t, idx) => (
                    <tr key={t.id}>
                      <td className="py-2 px-2.5 tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-mono">{t.niy}</td>
                      <td className="py-2 px-2.5 font-mono">{t.kode_guru}</td>
                      <td className="py-2 px-2.5 font-medium">{t.nama}</td>
                      <td className="py-2 px-2.5">{(t.jabatan || []).join(', ') || '-'}</td>
                      <td className="py-2 px-2.5">{(t.riwayat_pendidikan || []).join(', ') || '-'}</td>
                      <td className="py-2 px-2.5">{t.bidang_keahlian}</td>
                      <td className="py-2 px-2.5 font-semibold">{t.status_guru}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportKind === 'mail' && (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-black bg-slate-50">
                    <th className="py-2 px-2.5">No</th>
                    <th className="py-2 px-2.5">Agenda</th>
                    <th className="py-2 px-2.5">Jenis</th>
                    <th className="py-2 px-2.5">Nomor Surat</th>
                    <th className="py-2 px-2.5">Tgl Surat</th>
                    <th className="py-2 px-2.5">Pengirim / Tujuan</th>
                    <th className="py-2 px-2.5">Perihal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {mailLogs.map((m, idx) => (
                    <tr key={m.id}>
                      <td className="py-2 px-2.5 tabular-nums">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-mono">{m.no_agenda}</td>
                      <td className="py-2 px-2.5 font-semibold">{m.type}</td>
                      <td className="py-2 px-2.5 font-mono">{m.nomor_surat}</td>
                      <td className="py-2 px-2.5">{formatTanggalID(m.tanggal_surat)}</td>
                      <td className="py-2 px-2.5">{m.pengirim_atau_tujuan}</td>
                      <td className="py-2 px-2.5">{m.perihal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div className="mt-10 flex justify-end text-xs">
          <div className="text-center min-w-[210px] relative">
            <p>Sri Agung, {formatTanggalID(new Date().toISOString().slice(0, 10))}</p>
            <p className="font-semibold">Kepala {schoolSettings?.school_name || 'SMK YABOS'}</p>
            <div className="h-16 relative flex items-center justify-center">
              {schoolSettings?.stamp_url && (
                <img
                  src={schoolSettings.stamp_url}
                  alt="Cap Sekolah"
                  className="absolute left-3 top-0 w-16 h-16 object-contain opacity-85 mix-blend-multiply pointer-events-none"
                />
              )}
              {schoolSettings?.headmaster_signature_url && (
                <img
                  src={schoolSettings.headmaster_signature_url}
                  alt="TTD Kepala Sekolah"
                  className="max-h-14 max-w-[140px] object-contain mix-blend-multiply relative z-10"
                />
              )}
            </div>
            <p className="font-bold underline">{schoolSettings?.headmaster_name || 'Kepala Sekolah'}</p>
            {schoolSettings?.headmaster_niy && (
              <p className="font-mono mt-0.5">NIY. {schoolSettings.headmaster_niy}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
