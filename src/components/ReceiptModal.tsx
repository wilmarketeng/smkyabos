import { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { formatRupiah, formatTanggalID, terbilangRupiah } from '../lib/api';
import {
  buildKopSuratHtml,
  downloadHtmlDocument,
  escapeHtml,
  printDocumentSync,
  resolveImageAsDataUrl,
} from '../lib/print';
import type { PaymentRecord, SchoolSettings } from '../types';
import { KopSuratView } from './KopSuratView';

interface ReceiptModalProps {
  payment: PaymentRecord | null;
  schoolSettings: SchoolSettings | null;
  onClose: () => void;
}

export function ReceiptModal({ payment, schoolSettings, onClose }: ReceiptModalProps) {
  const [printNotice, setPrintNotice] = useState('');

  if (!payment) return null;

  const treasurer = schoolSettings?.treasurer_name || 'Bendahara Sekolah';
  const treasurerNiy = schoolSettings?.treasurer_niy || '';
  const treasurerSigUrl = schoolSettings?.treasurer_signature_url || '';
  const stampUrl = schoolSettings?.stamp_url || '';

  function buildReceiptHtml(logoSrc: string, stampSrc: string, sigSrc: string): string {
    const kop = buildKopSuratHtml(schoolSettings, logoSrc, true);
    const amountPaid = payment!.paid_amount || payment!.amount;
    const paidDate = formatTanggalID(payment!.paid_at || new Date().toISOString().slice(0, 10));

    return `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color:#0f172a; padding: 8px 4px;">
        ${kop}
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px dashed #94a3b8;padding-bottom:12px;margin-top:8px;">
          <div>
            <div style="font-size:16px;font-weight:800;letter-spacing:0.5px;">KUITANSI PEMBAYARAN</div>
            <div style="font-size:12px;color:#475569;font-family:monospace;margin-top:3px;">
              No. Kuitansi: <strong style="color:#0f172a;">${escapeHtml(payment!.receipt_no || '-')}</strong>
            </div>
          </div>
          <div style="text-align:right;font-size:12px;color:#475569;">
            <div>Tanggal Bayar: <strong style="color:#0f172a;">${escapeHtml(paidDate)}</strong></div>
            <div style="margin-top:2px;">Metode: <strong style="color:#0f172a;">${escapeHtml(payment!.payment_method)}</strong></div>
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:13px;">
          <tr><td style="width:180px;padding:5px 0;color:#475569;">Telah Diterima Dari</td><td style="padding:5px 0;font-weight:700;">: ${escapeHtml(payment!.student_name)}</td></tr>
          <tr><td style="padding:5px 0;color:#475569;">NISN / Kelas</td><td style="padding:5px 0;font-family:monospace;">: ${escapeHtml(payment!.student_nisn)} / ${escapeHtml(payment!.student_kelas)}</td></tr>
          <tr><td style="padding:5px 0;color:#475569;">Program Keahlian</td><td style="padding:5px 0;">: ${escapeHtml(payment!.student_jurusan)}</td></tr>
          <tr><td style="padding:5px 0;color:#475569;">Untuk Pembayaran</td><td style="padding:5px 0;font-weight:700;">: ${escapeHtml(payment!.category)}${payment!.period_label ? ` (${escapeHtml(payment!.period_label)})` : ''}</td></tr>
          ${payment!.notes ? `<tr><td style="padding:5px 0;color:#475569;">Keterangan</td><td style="padding:5px 0;">: ${escapeHtml(payment!.notes)}</td></tr>` : ''}
        </table>

        <div style="margin-top:18px;padding:14px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div style="font-size:11px;color:#64748b;">Terbilang</div>
            <div style="font-size:13px;font-style:italic;font-weight:600;color:#1e293b;">${escapeHtml(terbilangRupiah(amountPaid))}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;color:#64748b;">Jumlah Dibayar</div>
            <div style="font-size:20px;font-weight:800;font-family:monospace;color:#0f172a;">${escapeHtml(formatRupiah(amountPaid))}</div>
          </div>
        </div>

        <div style="margin-top:28px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;">
          <div style="border:2px solid #059669;color:#047857;padding:4px 14px;border-radius:6px;font-weight:800;letter-spacing:2px;">LUNAS</div>
          <div style="text-align:center;min-width:210px;position:relative;">
            <div>Sri Agung, ${escapeHtml(paidDate)}</div>
            <div style="margin-top:2px;">Bendahara / Petugas Penerima,</div>
            <div style="height:64px;position:relative;display:flex;align-items:center;justify-content:center;">
              ${
                stampSrc
                  ? `<img src="${escapeHtml(stampSrc)}" alt="Cap" style="position:absolute;left:18px;top:2px;width:58px;height:58px;object-fit:contain;opacity:0.85;mix-blend-mode:multiply;" />`
                  : ''
              }
              ${
                sigSrc
                  ? `<img src="${escapeHtml(sigSrc)}" alt="TTD Bendahara" style="max-height:54px;max-width:140px;object-fit:contain;mix-blend-mode:multiply;position:relative;z-index:1;" />`
                  : ''
              }
            </div>
            <div style="font-weight:700;text-decoration:underline;">${escapeHtml(treasurer)}</div>
            ${treasurerNiy ? `<div style="font-family:monospace;font-size:11px;margin-top:2px;">NIY. ${escapeHtml(treasurerNiy)}</div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function handlePrint() {
    setPrintNotice('');
    const logoSrc = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
    const body = buildReceiptHtml(logoSrc, stampUrl, treasurerSigUrl);
    const { printed } = printDocumentSync(`Kuitansi_${payment?.receipt_no || payment?.id}`, body);
    if (!printed) {
      setPrintNotice(
        'Dialog cetak langsung dibatasi oleh frame preview browser. File cetak kuitansi otomatis diunduh — buka file tersebut untuk mencetak.'
      );
      void handleDownloadHtml();
    }
  }

  async function handleDownloadHtml() {
    const [logoSrc, stampSrc, sigSrc] = await Promise.all([
      resolveImageAsDataUrl(schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png'),
      stampUrl ? resolveImageAsDataUrl(stampUrl) : Promise.resolve(''),
      treasurerSigUrl ? resolveImageAsDataUrl(treasurerSigUrl) : Promise.resolve(''),
    ]);
    const body = buildReceiptHtml(logoSrc, stampSrc, sigSrc);
    const safeNo = String(payment?.receipt_no || payment?.id).replace(/[/\\?%*:|"<>]/g, '-');
    downloadHtmlDocument(`Kuitansi_${safeNo}.html`, `Kuitansi ${payment?.receipt_no || ''}`, body);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200 overflow-hidden print-sheet my-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50 no-print">
          <h3 className="text-sm font-semibold text-slate-900">Kuitansi Pembayaran Resmi</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Cetak
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak Kuitansi
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kuitansi"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 no-print">
            {printNotice}
          </div>
        )}

        <div className="p-6 sm:p-8 text-slate-900">
          <KopSuratView settings={schoolSettings} compact />

          <div className="flex flex-wrap items-start justify-between gap-4 mt-4 pb-4 border-b border-dashed border-slate-300">
            <div>
              <p className="text-base font-bold tracking-wide uppercase">KUITANSI PEMBAYARAN</p>
              <p className="text-xs text-slate-600 mt-0.5 font-mono">
                No. Kuitansi: <span className="font-semibold text-slate-900">{payment.receipt_no || '-'}</span>
              </p>
            </div>
            <div className="text-left sm:text-right text-xs text-slate-600">
              <p>Tanggal Bayar: <span className="font-semibold text-slate-900">{formatTanggalID(payment.paid_at)}</span></p>
              <p className="mt-0.5">Metode: <span className="font-semibold text-slate-900">{payment.payment_method}</span></p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5 text-sm">
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-600">Telah Diterima Dari</span>
              <span className="col-span-8 font-semibold text-slate-900">: {payment.student_name}</span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-600">NISN / Kelas</span>
              <span className="col-span-8 font-mono text-slate-800">
                : {payment.student_nisn} / {payment.student_kelas}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-600">Program Keahlian</span>
              <span className="col-span-8 text-slate-800">: {payment.student_jurusan}</span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-600">Untuk Pembayaran</span>
              <span className="col-span-8 font-semibold text-slate-900">
                : {payment.category}{payment.period_label ? ` (${payment.period_label})` : ''}
              </span>
            </div>
            {payment.notes && (
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-4 text-slate-600">Keterangan</span>
                <span className="col-span-8 text-slate-700">: {payment.notes}</span>
              </div>
            )}
          </div>

          <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-500">Terbilang</p>
              <p className="text-sm font-medium italic text-slate-800">{terbilangRupiah(payment.paid_amount || payment.amount)}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Jumlah Dibayar</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatRupiah(payment.paid_amount || payment.amount)}
              </p>
            </div>
          </div>

          <div className="mt-8 flex items-end justify-between gap-6 text-xs">
            <div className="border-2 border-emerald-600 text-emerald-700 px-3 py-1 rounded font-bold tracking-widest uppercase">
              LUNAS
            </div>
            <div className="text-center min-w-[200px] relative">
              <p className="text-slate-700">Sri Agung, {formatTanggalID(payment.paid_at || new Date().toISOString().slice(0, 10))}</p>
              <p className="text-slate-700 mt-0.5">Bendahara / Petugas Penerima,</p>
              <div className="h-16 relative flex items-center justify-center my-0.5">
                {stampUrl && (
                  <img
                    src={stampUrl}
                    alt="Cap Sekolah"
                    className="absolute left-4 top-0 w-14 h-14 object-contain opacity-85 mix-blend-multiply pointer-events-none"
                  />
                )}
                {treasurerSigUrl && (
                  <img
                    src={treasurerSigUrl}
                    alt="TTD Bendahara"
                    className="max-h-14 max-w-[130px] object-contain mix-blend-multiply relative z-10 pointer-events-none"
                  />
                )}
              </div>
              <p className="font-bold underline text-slate-900">{treasurer}</p>
              {treasurerNiy && (
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">NIY. {treasurerNiy}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
