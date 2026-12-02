import React, { useEffect, useState } from 'react';
import { Check, Download, PenTool, Printer, X } from 'lucide-react';
import { apiRequest, formatTanggalID, resizeImageFile } from '../lib/api';
import {
  downloadHtmlDocument,
  escapeHtml,
  printDocumentSync,
  resolveImageAsDataUrl,
} from '../lib/print';
import type { SchoolSettings, Student } from '../types';

interface StudentIdCardModalProps {
  token: string;
  student: Student | null;
  schoolSettings: SchoolSettings | null;
  onSettingsUpdated?: (next: SchoolSettings) => void;
  onClose: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    if (ctx.measureText(testLine).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, currentY);
      line = words[i] + ' ';
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, currentY);
  }
}

export function StudentIdCardModal({
  token,
  student,
  schoolSettings,
  onSettingsUpdated,
  onClose,
}: StudentIdCardModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [printNotice, setPrintNotice] = useState('');
  const [showSignPanel, setShowSignPanel] = useState(false);
  const [sigUrl, setSigUrl] = useState(schoolSettings?.headmaster_signature_url || '');
  const [stampUrl, setStampUrl] = useState(schoolSettings?.stamp_url || '');
  const [savingSign, setSavingSign] = useState(false);
  const [signSavedMsg, setSignSavedMsg] = useState('');
  const [signError, setSignError] = useState('');

  useEffect(() => {
    setSigUrl(schoolSettings?.headmaster_signature_url || '');
    setStampUrl(schoolSettings?.stamp_url || '');
  }, [schoolSettings, student?.id]);

  if (!student) return null;

  const logoUrl = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
  const yayasan = schoolSettings?.yayasan_name || 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)';
  const schoolName = schoolSettings?.school_name || 'SMK YABOS';
  const address =
    schoolSettings?.address ||
    'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin';
  const headmaster = schoolSettings?.headmaster_name || 'H. Ahmad Alfarizi, S.Pd., M.Pd.';
  const headmasterNiy = schoolSettings?.headmaster_niy || '198405122010011004';
  const validUntil = student.tahun_masuk
    ? `Juli ${Number(student.tahun_masuk) + 3}`
    : 'Selama Menjadi Siswa Aktif';

  async function handleFileSelect(
    target: 'sig' | 'stamp',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSignError('');
    setSignSavedMsg('');
    try {
      const dataUrl = await resizeImageFile(file, 500);
      if (target === 'sig') setSigUrl(dataUrl);
      else setStampUrl(dataUrl);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Gagal membaca file gambar.');
    }
  }

  async function handleSaveSignAndStamp() {
    if (!schoolSettings) return;
    setSavingSign(true);
    setSignError('');
    setSignSavedMsg('');
    try {
      const updated = await apiRequest<SchoolSettings>('/api/school-settings', {
        method: 'PUT',
        body: {
          ...schoolSettings,
          headmaster_signature_url: sigUrl,
          stamp_url: stampUrl,
        },
        token,
      });
      onSettingsUpdated?.(updated);
      setSignSavedMsg('Tanda tangan & cap sekolah tersimpan.');
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan & cap.');
    } finally {
      setSavingSign(false);
    }
  }

  async function handleDownloadPng() {
    if (!student) return;
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1012;
      canvas.height = 638;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Card background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle decorative border surface
      ctx.fillStyle = '#EEF2FA';
      ctx.fillRect(0, 148, canvas.width, 490);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(18, 164, canvas.width - 36, 456);

      // Header gradient banner
      const grad = ctx.createLinearGradient(0, 0, canvas.width, 148);
      grad.addColorStop(0, '#365496');
      grad.addColorStop(1, '#5B7AC2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, 148);

      // Gold accent line under header
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(0, 142, canvas.width, 6);

      // Logo box
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(30, 22, 102, 102, 14);
      ctx.fill();

      const logoImg = await loadImage(logoUrl);
      if (logoImg) {
        ctx.drawImage(logoImg, 38, 30, 86, 86);
      }

      // Header text
      ctx.fillStyle = '#DBEAFE';
      ctx.font = '600 20px sans-serif';
      ctx.fillText(yayasan.toUpperCase(), 152, 46);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px sans-serif';
      ctx.fillText(`KARTU TANDA PELAJAR — ${schoolName.toUpperCase()}`, 152, 86);

      ctx.fillStyle = '#E0E7FF';
      ctx.font = '400 17px sans-serif';
      wrapText(ctx, address, 152, 114, 825, 22);

      // Photo frame
      ctx.fillStyle = '#F1F5F9';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(38, 188, 200, 255, 12);
      ctx.fill();
      ctx.stroke();

      const photoImg = await loadImage(student.foto);
      if (photoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(38, 188, 200, 255, 12);
        ctx.clip();
        const scale = Math.max(200 / photoImg.width, 255 / photoImg.height);
        const w = photoImg.width * scale;
        const h = photoImg.height * scale;
        ctx.drawImage(photoImg, 38 + (200 - w) / 2, 188 + (255 - h) / 2, w, h);
        ctx.restore();
      } else {
        ctx.fillStyle = '#4E6BB0';
        ctx.font = '700 64px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(student.nama.slice(0, 2).toUpperCase(), 138, 336);
        ctx.textAlign = 'left';
      }

      // Status strip below photo
      ctx.fillStyle = student.status_siswa === 'AKTIF' ? '#DCFCE7' : '#F1F5F9';
      ctx.beginPath();
      ctx.roundRect(38, 460, 200, 38, 8);
      ctx.fill();
      ctx.fillStyle = student.status_siswa === 'AKTIF' ? '#166534' : '#334155';
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`STATUS: ${student.status_siswa}`, 138, 485);
      ctx.textAlign = 'left';

      // Student Details (TANPA KELAS)
      const labelX = 272;
      const valueX = 468;
      let y = 220;
      const rows: [string, string][] = [
        ['Nama Lengkap', student.nama],
        ['NISN / NIPD', `${student.nisn} / ${student.nipd || '-'}`],
        ['Tempat, Tgl Lahir', `${student.tempat_lahir || '-'}, ${formatTanggalID(student.tanggal_lahir)}`],
        ['Program Keahlian', student.jurusan],
        ['Alamat', student.alamat || '-'],
      ];

      for (const [label, val] of rows) {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 19px sans-serif';
        ctx.fillText(label, labelX, y);
        ctx.fillStyle = '#0F172A';
        ctx.font = label === 'Nama Lengkap' ? '700 23px sans-serif' : '500 19px sans-serif';
        ctx.fillText(':', labelX + 180, y);
        if (label === 'Program Keahlian' || label === 'Alamat') {
          wrapText(ctx, val, valueX, y, 500, 25);
          y += val.length > 36 ? 62 : 44;
        } else {
          ctx.fillText(val, valueX, y);
          y += 44;
        }
      }

      // Bottom Footer (Valid until & Principal Signature + Stamp)
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(272, 488);
      ctx.lineTo(970, 488);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '500 16px sans-serif';
      ctx.fillText(`Berlaku s.d: ${validUntil}`, 38, 550);
      ctx.fillText(`NPSN: ${schoolSettings?.npsn || '70005494'}`, 38, 578);

      ctx.fillStyle = '#0F172A';
      ctx.font = '500 17px sans-serif';
      ctx.fillText(`Mengetahui, Kepala ${schoolName}`, 660, 514);

      const [stampImg, sigImg] = await Promise.all([loadImage(stampUrl), loadImage(sigUrl)]);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      if (stampImg) {
        ctx.globalAlpha = 0.85;
        ctx.drawImage(stampImg, 635, 514, 96, 96);
        ctx.globalAlpha = 1;
      }
      if (sigImg) {
        const ratio = Math.min(180 / sigImg.width, 62 / sigImg.height);
        const sw = sigImg.width * ratio;
        const sh = sigImg.height * ratio;
        ctx.drawImage(sigImg, 700, 520 + (62 - sh) / 2, sw, sh);
      }
      ctx.restore();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 18px sans-serif';
      ctx.fillText(headmaster, 660, 592);
      ctx.fillStyle = '#475569';
      ctx.font = '400 15px monospace';
      ctx.fillText(`NIY. ${headmasterNiy}`, 660, 612);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `Kartu_Pelajar_${student.nisn}_${student.nama.replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  }

  function buildPrintableCardHtml(logoSrc: string, photoSrc: string, sigSrc: string, stampSrc: string): string {
    return `
      <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;display:flex;justify-content:center;padding-top:20px;">
        <div style="width:540px;border:1.5px solid #94a3b8;border-radius:14px;overflow:hidden;background:#fff;color:#0f172a;">
          <div style="background:linear-gradient(90deg,#365496,#5B7AC2);color:#fff;padding:12px 16px;border-bottom:4px solid #facc15;display:flex;align-items:center;gap:12px;">
            <div style="width:52px;height:52px;border-radius:10px;background:#fff;padding:4px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" style="width:100%;height:100%;object-fit:contain;" />` : ''}
            </div>
            <div style="min-width:0;">
              <div style="font-size:10px;font-weight:700;color:#dbeafe;text-transform:uppercase;">${escapeHtml(yayasan)}</div>
              <div style="font-size:15px;font-weight:800;text-transform:uppercase;line-height:1.25;">KARTU TANDA PELAJAR — ${escapeHtml(schoolName)}</div>
              <div style="font-size:9px;color:#e0e7ff;margin-top:2px;">${escapeHtml(address)}</div>
            </div>
          </div>

          <div style="padding:16px;display:flex;gap:16px;align-items:flex-start;">
            <div style="width:106px;flex-shrink:0;text-align:center;">
              <div style="width:106px;height:136px;border-radius:10px;background:#f1f5f9;border:1px solid #cbd5e1;overflow:hidden;display:flex;align-items:center;justify-content:center;">
                ${
                  photoSrc
                    ? `<img src="${escapeHtml(photoSrc)}" style="width:100%;height:100%;object-fit:cover;" />`
                    : `<span style="font-size:24px;font-weight:800;color:#4E6BB0;">${escapeHtml(student!.nama.slice(0, 2).toUpperCase())}</span>`
                }
              </div>
              <div style="margin-top:8px;padding:4px 6px;border-radius:6px;font-size:10px;font-weight:800;background:${student!.status_siswa === 'AKTIF' ? '#dcfce7' : '#f1f5f9'};color:${student!.status_siswa === 'AKTIF' ? '#166534' : '#334155'};">
                ${escapeHtml(student!.status_siswa)}
              </div>
            </div>

            <div style="flex:1;font-size:11.5px;line-height:1.45;">
              <table style="width:100%;border-collapse:collapse;">
                <tr><td style="width:110px;color:#64748b;padding:2px 0;vertical-align:top;">Nama</td><td style="font-weight:800;font-size:13px;padding:2px 0;">: ${escapeHtml(student!.nama)}</td></tr>
                <tr><td style="color:#64748b;padding:2px 0;vertical-align:top;">NISN / NIPD</td><td style="font-family:monospace;font-weight:700;padding:2px 0;">: ${escapeHtml(student!.nisn)} / ${escapeHtml(student!.nipd || '-')}</td></tr>
                <tr><td style="color:#64748b;padding:2px 0;vertical-align:top;">TTL</td><td style="padding:2px 0;">: ${escapeHtml(student!.tempat_lahir || '-')}, ${escapeHtml(formatTanggalID(student!.tanggal_lahir))}</td></tr>
                <tr><td style="color:#64748b;padding:2px 0;vertical-align:top;">Jurusan</td><td style="padding:2px 0;">: ${escapeHtml(student!.jurusan)}</td></tr>
                <tr><td style="color:#64748b;padding:2px 0;vertical-align:top;">Alamat</td><td style="padding:2px 0;">: ${escapeHtml(student!.alamat || '-')}</td></tr>
              </table>

              <div style="margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:flex-end;font-size:10.5px;">
                <div style="color:#475569;">
                  <div>Berlaku s.d: ${escapeHtml(validUntil)}</div>
                  <div style="font-family:monospace;">NPSN: ${escapeHtml(schoolSettings?.npsn || '70005494')}</div>
                </div>
                <div style="text-align:center;min-width:175px;position:relative;">
                  <div style="color:#475569;">Kepala ${escapeHtml(schoolName)}</div>
                  <div style="height:46px;position:relative;display:flex;align-items:center;justify-content:center;">
                    ${stampSrc ? `<img src="${escapeHtml(stampSrc)}" style="position:absolute;left:12px;top:0;width:50px;height:50px;object-fit:contain;opacity:0.85;mix-blend-mode:multiply;" />` : ''}
                    ${sigSrc ? `<img src="${escapeHtml(sigSrc)}" style="max-height:42px;max-width:120px;object-fit:contain;mix-blend-mode:multiply;position:relative;z-index:1;" />` : ''}
                  </div>
                  <div style="font-weight:800;text-decoration:underline;">${escapeHtml(headmaster)}</div>
                  <div style="font-family:monospace;font-size:9.5px;color:#475569;">NIY. ${escapeHtml(headmasterNiy)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function handlePrintCard() {
    setPrintNotice('');
    const body = buildPrintableCardHtml(logoUrl, student!.foto || '', sigUrl, stampUrl);
    const { printed } = printDocumentSync(`Kartu_Pelajar_${student!.nisn}`, body);
    if (!printed) {
      setPrintNotice(
        'Dialog cetak langsung dibatasi oleh frame preview browser. File kartu siap-cetak otomatis diunduh — buka file tersebut untuk mencetak.'
      );
      void (async () => {
        const [logoSrc, photoSrc, sigSrc, stampSrc] = await Promise.all([
          resolveImageAsDataUrl(logoUrl),
          student?.foto ? resolveImageAsDataUrl(student.foto) : Promise.resolve(''),
          sigUrl ? resolveImageAsDataUrl(sigUrl) : Promise.resolve(''),
          stampUrl ? resolveImageAsDataUrl(stampUrl) : Promise.resolve(''),
        ]);
        const offlineBody = buildPrintableCardHtml(logoSrc, photoSrc, sigSrc, stampSrc);
        downloadHtmlDocument(
          `Kartu_Pelajar_${student!.nisn}_${student!.nama.replace(/\s+/g, '_')}.html`,
          `Kartu Pelajar - ${student!.nama}`,
          offlineBody
        );
      })();
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200 overflow-hidden print-sheet my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50 no-print">
          <h3 className="text-sm font-bold text-slate-900">Kartu Tanda Pelajar — {student.nama}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSignPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                showSignPanel
                  ? 'bg-[#EEF2FA] border-[#6A81BE] text-[#4566AD]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              TTD & Cap
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Menyiapkan...' : 'Download PNG'}
            </button>
            <button
              type="button"
              onClick={handlePrintCard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak Kartu
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup kartu pelajar"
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

        {/* Inline Signature & Stamp Setup Panel */}
        {showSignPanel && (
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Tambah Tanda Tangan Kepala Sekolah & Cap Stempel pada Kartu Pelajar
              </p>
              <button
                type="button"
                disabled={savingSign}
                onClick={handleSaveSignAndStamp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {savingSign ? 'Menyimpan...' : 'Simpan Permanen'}
              </button>
            </div>
            {signError && <p className="text-xs text-rose-600">{signError}</p>}
            {signSavedMsg && <p className="text-xs text-emerald-700 font-medium">{signSavedMsg}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  {sigUrl ? (
                    <img src={sigUrl} alt="Preview TTD" className="w-full h-full object-contain mix-blend-multiply" />
                  ) : (
                    <span className="text-[10px] text-slate-400">TTD</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800">Gambar Tanda Tangan</p>
                  <div className="mt-1 flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-[#4E6BB0] hover:underline cursor-pointer">
                      Pilih File TTD
                      <input type="file" accept="image/*" onChange={(e) => handleFileSelect('sig', e)} className="hidden" />
                    </label>
                    {sigUrl && (
                      <button
                        type="button"
                        onClick={() => setSigUrl('')}
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                  {stampUrl ? (
                    <img src={stampUrl} alt="Preview Cap" className="w-full h-full object-contain mix-blend-multiply" />
                  ) : (
                    <span className="text-[10px] text-slate-400">Cap</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800">Gambar Cap / Stempel</p>
                  <div className="mt-1 flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-[#4E6BB0] hover:underline cursor-pointer">
                      Pilih File Cap
                      <input type="file" accept="image/*" onChange={(e) => handleFileSelect('stamp', e)} className="hidden" />
                    </label>
                    {stampUrl && (
                      <button
                        type="button"
                        onClick={() => setStampUrl('')}
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="p-5 sm:p-8 bg-[#F4F6FA] flex justify-center">
          {/* Official ID Card Visual (TANPA KELAS) */}
          <div className="w-full max-w-[580px] rounded-2xl bg-white border border-slate-300 shadow-md overflow-hidden text-slate-900">
            {/* Header */}
            <div className="bg-gradient-to-r from-[#365496] to-[#5B7AC2] text-white px-4 py-3.5 border-b-4 border-yellow-400 flex items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
                <img
                  src={logoUrl}
                  alt="Logo SMK YABOS"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-blue-100 uppercase tracking-wide truncate">
                  {yayasan}
                </p>
                <p className="text-sm sm:text-base font-extrabold tracking-wide uppercase leading-tight">
                  KARTU TANDA PELAJAR — {schoolName}
                </p>
                <p className="text-[10px] text-blue-100/90 line-clamp-1 mt-0.5">{address}</p>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-center sm:items-start">
              <div className="w-28 shrink-0 flex flex-col items-center gap-2">
                <div className="w-28 h-36 rounded-xl bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center">
                  {student.foto ? (
                    <img src={student.foto} alt={student.nama} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl font-bold text-[#4E6BB0]">
                      {student.nama.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <span
                  className={`w-full text-center py-1 rounded-lg text-[10px] font-bold tracking-wide ${
                    student.status_siswa === 'AKTIF'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {student.status_siswa}
                </span>
              </div>

              <div className="flex-1 w-full text-xs space-y-2">
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-4 text-slate-500 font-medium">Nama</span>
                  <span className="col-span-8 font-bold text-slate-900 text-sm">: {student.nama}</span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-4 text-slate-500 font-medium">NISN / NIPD</span>
                  <span className="col-span-8 font-mono font-semibold">
                    : {student.nisn} / {student.nipd || '-'}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-4 text-slate-500 font-medium">TTL</span>
                  <span className="col-span-8">
                    : {student.tempat_lahir || '-'}, {formatTanggalID(student.tanggal_lahir)}
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-4 text-slate-500 font-medium">Jurusan</span>
                  <span className="col-span-8">: {student.jurusan}</span>
                </div>
                <div className="grid grid-cols-12 gap-1">
                  <span className="col-span-4 text-slate-500 font-medium">Alamat</span>
                  <span className="col-span-8 leading-snug">: {student.alamat || '-'}</span>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-200 flex items-end justify-between gap-3 text-[11px]">
                  <div className="text-slate-500">
                    <p>Berlaku s.d: {validUntil}</p>
                    <p className="font-mono">NPSN: {schoolSettings?.npsn || '70005494'}</p>
                  </div>
                  <div className="text-center min-w-[165px] relative">
                    <p className="text-slate-600">Kepala {schoolName}</p>
                    <div className="h-12 relative flex items-center justify-center my-0.5">
                      {stampUrl && (
                        <img
                          src={stampUrl}
                          alt="Cap Sekolah"
                          className="absolute left-2 -top-1 w-12 h-12 object-contain opacity-85 mix-blend-multiply pointer-events-none"
                        />
                      )}
                      {sigUrl && (
                        <img
                          src={sigUrl}
                          alt="Tanda Tangan Kepala Sekolah"
                          className="max-h-11 max-w-[125px] object-contain mix-blend-multiply relative z-10 pointer-events-none"
                        />
                      )}
                    </div>
                    <p className="font-bold text-slate-900 underline">{headmaster}</p>
                    <p className="font-mono text-[10px] text-slate-500">NIY. {headmasterNiy}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
