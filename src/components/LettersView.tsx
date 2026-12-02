import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, formatTanggalID, resizeImageFile } from '../lib/api';
import {
  buildKopSuratHtml,
  buildSignersHtml,
  downloadHtmlDocument,
  escapeHtml,
  printDocumentSync,
  resolveImageAsDataUrl,
} from '../lib/print';
import type { Letter, LetterSigner, LetterTemplate, SchoolSettings, Teacher } from '../types';
import { KopSuratView } from './KopSuratView';

interface LettersViewProps {
  token: string;
  schoolSettings: SchoolSettings | null;
  onDataChanged: () => void;
}

const TEMPAT_SUGGESTIONS = [
  'Sri Agung',
  'Banyuasin',
  'Palembang',
  'Jakarta',
  'Sekayu',
  'Prabumulih',
  'Lubuklinggau',
  'Bandung',
  'Surabaya',
];

function createDefaultHeadmasterSigner(settings: SchoolSettings | null): LetterSigner {
  return {
    id: `sig-hm-${Date.now()}`,
    jabatan: 'Mengetahui,\nKepala SMK YABOS',
    nama: settings?.headmaster_name || 'H. Ahmad Alfarizi, S.Pd., M.Pd.',
    niy: settings?.headmaster_niy || '198405122010011004',
    signature_url: settings?.headmaster_signature_url || '',
    use_stamp: true,
    position: 'right',
    row: 1,
  };
}

const FALLBACK_TEMPLATES: LetterTemplate[] = [
  {
    id: 1,
    name: 'Surat Keterangan Aktif Siswa',
    default_perihal: 'Surat Keterangan Siswa Aktif',
    default_tujuan: 'Orang Tua / Wali Siswa & Instansi Terkait',
    default_tempat: 'Sri Agung',
    default_lampiran: '-',
    default_isi: `Yang bertanda tangan di bawah ini Kepala SMK YABOS Yayasan Al-Farizi Boarding School menerangkan bahwa:\n\nNama Siswa : [Nama Lengkap Siswa]\nNISN       : [NISN]\nKelas      : [Kelas / Jurusan]\n\nAdalah benar peserta didik aktif SMK YABOS pada Tahun Pelajaran 2026/2027 dan berkelakuan baik selama menempuh pendidikan.\n\nDemikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.`,
    default_signers: [],
    created_at: '',
  },
  {
    id: 2,
    name: 'Surat Pengantar PKL',
    default_perihal: 'Permohonan Penempatan Praktek Kerja Lapangan (PKL)',
    default_tujuan: 'Pimpinan Dunia Usaha / Dunia Industri (DU/DI)',
    default_tempat: 'Sri Agung',
    default_lampiran: '1 Berkas Daftar Nama Siswa',
    default_isi: `Dengan hormat,\n\nSehubungan dengan pelaksanaan program kurikulum sekolah kejuruan di SMK YABOS, bersama ini kami mengajukan permohonan penempatan Praktek Kerja Lapangan (PKL) bagi siswa kami kompetensi keahlian ATPH / TSM.\n\nAdapun pelaksanaan PKL direncanakan berlangsung selama 3 (tiga) bulan. Besar harapan kami Bapak/Ibu berkenan menerima dan membimbing siswa kami.\n\nAtas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.`,
    default_signers: [],
    created_at: '',
  },
  {
    id: 3,
    name: 'Surat Keluar Umum',
    default_perihal: 'Pemberitahuan Resmi Sekolah',
    default_tujuan: 'Pihak Terkait',
    default_tempat: 'Sri Agung',
    default_lampiran: '-',
    default_isi: `Dengan hormat,\n\nMelalui surat ini kami sampaikan informasi resmi dari SMK YABOS Yayasan Al-Farizi Boarding School terkait pelaksanaan kegiatan sekolah.\n\nDemikian surat ini disampaikan, atas perhatian dan kerja samanya kami ucapkan terima kasih.`,
    default_signers: [],
    created_at: '',
  },
];

interface SignersBuilderProps {
  signers: LetterSigner[];
  onChange: (next: LetterSigner[]) => void;
  schoolSettings: SchoolSettings | null;
  teachers: Teacher[];
  title?: string;
}

function SignersBuilder({
  signers,
  onChange,
  schoolSettings,
  teachers,
  title = 'Penandatangan Surat (Bisa >1 & Atur Posisi)',
}: SignersBuilderProps) {
  function addPreset(preset: Partial<LetterSigner>) {
    const next: LetterSigner = {
      id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      jabatan: preset.jabatan ?? '',
      nama: preset.nama ?? '',
      niy: preset.niy ?? '',
      signature_url: preset.signature_url ?? '',
      use_stamp: preset.use_stamp ?? false,
      position: preset.position ?? (signers.length === 0 ? 'right' : signers.length === 1 ? 'left' : 'center'),
      row: preset.row ?? (signers.length >= 2 ? 2 : 1),
    };
    onChange([...signers, next]);
  }

  function updateItem(id: string, patch: Partial<LetterSigner>) {
    onChange(signers.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function removeItem(id: string) {
    onChange(signers.filter((s) => s.id !== id));
  }

  async function handleUploadSig(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 450);
      updateItem(id, { signature_url: dataUrl });
    } catch {
      // ignore invalid file
    }
  }

  const extraSigners = schoolSettings?.extra_signers || [];

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800">{title}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              addPreset({
                jabatan: 'Kepala SMK YABOS',
                nama: schoolSettings?.headmaster_name || 'Kepala Sekolah',
                niy: schoolSettings?.headmaster_niy || '',
                signature_url: schoolSettings?.headmaster_signature_url || '',
                use_stamp: true,
              })
            }
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#4E6BB0] hover:bg-slate-100 cursor-pointer"
          >
            + Kepsek
          </button>
          <button
            type="button"
            onClick={() =>
              addPreset({
                jabatan: 'Bendahara Sekolah',
                nama: schoolSettings?.treasurer_name || 'Bendahara',
                niy: schoolSettings?.treasurer_niy || '',
                signature_url: schoolSettings?.treasurer_signature_url || '',
                use_stamp: false,
              })
            }
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#4E6BB0] hover:bg-slate-100 cursor-pointer"
          >
            + Bendahara
          </button>
          <button
            type="button"
            onClick={() => addPreset({ jabatan: 'Wali Kelas / Guru', nama: '', niy: '', use_stamp: false })}
            className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            + Lainnya
          </button>
        </div>
      </div>

      {(extraSigners.length > 0 || teachers.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {extraSigners.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                const found = extraSigners.find((x) => x.id === e.target.value);
                if (found) {
                  addPreset({
                    jabatan: found.jabatan,
                    nama: found.name,
                    niy: found.niy,
                    signature_url: found.signature_url,
                    use_stamp: false,
                  });
                  e.target.value = '';
                }
              }}
              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700 focus:outline-none"
            >
              <option value="">+ Dari Daftar TTD Kop Surat...</option>
              {extraSigners.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({x.jabatan})
                </option>
              ))}
            </select>
          )}
          {teachers.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                const found = teachers.find((t) => t.id === Number(e.target.value));
                if (found) {
                  addPreset({
                    jabatan: found.jabatan?.[0] || 'Guru Mata Pelajaran',
                    nama: found.nama,
                    niy: found.niy,
                    signature_url: '',
                    use_stamp: false,
                  });
                  e.target.value = '';
                }
              }}
              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700 focus:outline-none"
            >
              <option value="">+ Dari Data Guru...</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama} ({t.jabatan?.[0] || 'Guru'})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {signers.length === 0 ? (
        <p className="text-[11px] text-slate-500 text-center py-2 bg-white rounded-lg border border-dashed border-slate-200">
          Belum ada penandatangan. Klik tombol "+ Kepsek", "+ Bendahara", atau "+ Lainnya" di atas.
        </p>
      ) : (
        <div className="space-y-2.5">
          {signers.map((s, idx) => (
            <div key={s.id} className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#4E6BB0]">Penandatangan #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem(s.id)}
                  aria-label="Hapus penandatangan"
                  className="p-1 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={s.jabatan}
                  onChange={(e) => updateItem(s.id, { jabatan: e.target.value })}
                  placeholder="Jabatan (mis: Kepala SMK YABOS)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none"
                />
                <input
                  type="text"
                  value={s.nama}
                  onChange={(e) => updateItem(s.id, { nama: e.target.value })}
                  placeholder="Nama & Gelar Penandatangan"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <input
                  type="text"
                  value={s.niy}
                  onChange={(e) => updateItem(s.id, { niy: e.target.value })}
                  placeholder="NIY / NIP (opsional)"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none"
                />

                {/* Posisi Kiri / Tengah / Kanan */}
                <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden text-[11px] font-semibold">
                  {(['left', 'center', 'right'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateItem(s.id, { position: pos })}
                      className={`flex-1 py-1.5 text-center cursor-pointer transition-colors ${
                        s.position === pos
                          ? 'bg-[#4E6BB0] text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {pos === 'left' ? 'Kiri' : pos === 'center' ? 'Tengah' : 'Kanan'}
                    </button>
                  ))}
                </div>

                {/* Baris 1 / Baris 2 */}
                <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden text-[11px] font-semibold">
                  {([1, 2] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateItem(s.id, { row: r })}
                      className={`flex-1 py-1.5 text-center cursor-pointer transition-colors ${
                        (s.row || 1) === r
                          ? 'bg-slate-800 text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Baris {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={s.use_stamp}
                    onChange={(e) => updateItem(s.id, { use_stamp: e.target.checked })}
                    className="rounded border-slate-300 text-[#4E6BB0]"
                  />
                  Tampilkan Cap Sekolah
                </label>

                <div className="flex items-center gap-2">
                  {s.signature_url && (
                    <img
                      src={s.signature_url}
                      alt="TTD"
                      className="h-6 w-12 object-contain border border-slate-200 rounded bg-slate-50 mix-blend-multiply"
                    />
                  )}
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    {s.signature_url ? 'Ganti TTD' : 'Upload TTD'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadSig(s.id, e)}
                      className="hidden"
                    />
                  </label>
                  {s.signature_url && (
                    <button
                      type="button"
                      onClick={() => updateItem(s.id, { signature_url: '' })}
                      className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Hapus TTD
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LettersView({ token, schoolSettings, onDataChanged }: LettersViewProps) {
  const [letters, setLetters] = useState<Letter[]>([]);
  const [templates, setTemplates] = useState<LetterTemplate[]>(FALLBACK_TEMPLATES);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeLetter, setActiveLetter] = useState<Letter | null>(null);
  const [savedNotice, setSavedNotice] = useState('');
  const [printNotice, setPrintNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingHtml, setDownloadingHtml] = useState(false);

  const [jenisSurat, setJenisSurat] = useState(FALLBACK_TEMPLATES[0].name);
  const [nomorSurat, setNomorSurat] = useState('');
  const [tempatSurat, setTempatSurat] = useState('Sri Agung');
  const [tanggalSurat, setTanggalSurat] = useState(new Date().toISOString().slice(0, 10));
  const [tujuan, setTujuan] = useState(FALLBACK_TEMPLATES[0].default_tujuan);
  const [perihal, setPerihal] = useState(FALLBACK_TEMPLATES[0].default_perihal);
  const [lampiran, setLampiran] = useState(FALLBACK_TEMPLATES[0].default_lampiran);
  const [isiSurat, setIsiSurat] = useState(FALLBACK_TEMPLATES[0].default_isi);
  const [signers, setSigners] = useState<LetterSigner[]>(() => [
    createDefaultHeadmasterSigner(schoolSettings),
  ]);

  // Modal Tambah Konsep (Jenis / Template Surat)
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplPerihal, setTplPerihal] = useState('');
  const [tplTujuan, setTplTujuan] = useState('');
  const [tplTempat, setTplTempat] = useState('Sri Agung');
  const [tplLampiran, setTplLampiran] = useState('-');
  const [tplIsi, setTplIsi] = useState('');
  const [tplSigners, setTplSigners] = useState<LetterSigner[]>([]);
  const [tplSaving, setTplSaving] = useState(false);
  const [tplError, setTplError] = useState('');

  function suggestLetterNumber(count: number) {
    const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const now = new Date();
    const seq = String(count + 1).padStart(3, '0');
    return `${seq}/SMK-YABOS/${romanMonths[now.getMonth()]}/${now.getFullYear()}`;
  }

  async function fetchLettersAndTemplates() {
    setLoading(true);
    try {
      const [letterRows, tplRows, teacherRows] = await Promise.all([
        apiRequest<Letter[]>('/api/letters', { token }),
        apiRequest<LetterTemplate[]>('/api/letter-templates', { token }),
        apiRequest<Teacher[]>('/api/teachers', { token }).catch(() => []),
      ]);
      setLetters(letterRows);
      setTeachers(teacherRows);
      if (tplRows.length > 0) {
        setTemplates(tplRows);
      }
      if (!nomorSurat) {
        setNomorSurat(suggestLetterNumber(letterRows.length));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data surat.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLettersAndTemplates();
  }, [token]);

  useEffect(() => {
    if (schoolSettings && signers.length === 1 && signers[0].id.startsWith('sig-hm-')) {
      setSigners([createDefaultHeadmasterSigner(schoolSettings)]);
    }
  }, [schoolSettings]);

  function handleTemplateChange(templateName: string) {
    setJenisSurat(templateName);
    setActiveLetter(null);
    const tpl = templates.find((t) => t.name === templateName);
    if (tpl) {
      setPerihal(tpl.default_perihal);
      setTujuan(tpl.default_tujuan);
      setTempatSurat(tpl.default_tempat || 'Sri Agung');
      setLampiran(tpl.default_lampiran || '-');
      setIsiSurat(tpl.default_isi);
      if (tpl.default_signers && tpl.default_signers.length > 0) {
        setSigners(tpl.default_signers.map((s) => ({ ...s })));
      } else {
        setSigners([createDefaultHeadmasterSigner(schoolSettings)]);
      }
    }
  }

  function handleOpenAddConceptModal() {
    setTplName('');
    setTplPerihal('');
    setTplTujuan('');
    setTplTempat('Sri Agung');
    setTplLampiran('-');
    setTplIsi(
      'Dengan hormat,\n\n\n\nDemikian surat ini disampaikan, atas perhatian dan kerja samanya kami ucapkan terima kasih.'
    );
    setTplSigners([createDefaultHeadmasterSigner(schoolSettings)]);
    setTplError('');
    setShowTemplateModal(true);
  }

  async function handleSaveNewConcept(e: React.FormEvent) {
    e.preventDefault();
    setTplError('');
    setTplSaving(true);
    try {
      const created = await apiRequest<LetterTemplate>('/api/letter-templates', {
        method: 'POST',
        body: {
          name: tplName,
          default_perihal: tplPerihal,
          default_tujuan: tplTujuan,
          default_tempat: tplTempat || 'Sri Agung',
          default_lampiran: tplLampiran,
          default_isi: tplIsi,
          default_signers: tplSigners,
        },
        token,
      });
      setTemplates((prev) => [...prev, created]);
      setJenisSurat(created.name);
      setPerihal(created.default_perihal);
      setTujuan(created.default_tujuan);
      setTempatSurat(created.default_tempat || 'Sri Agung');
      setLampiran(created.default_lampiran || '-');
      setIsiSurat(created.default_isi);
      setSigners(
        created.default_signers && created.default_signers.length > 0
          ? created.default_signers.map((s) => ({ ...s }))
          : [createDefaultHeadmasterSigner(schoolSettings)]
      );
      setActiveLetter(null);
      setShowTemplateModal(false);
      setSavedNotice(`Konsep / jenis surat "${created.name}" berhasil ditambahkan ke daftar template.`);
    } catch (err) {
      setTplError(err instanceof Error ? err.message : 'Gagal menyimpan konsep surat baru.');
    } finally {
      setTplSaving(false);
    }
  }

  async function handleDeleteTemplate(tplId: number) {
    if (templates.length <= 1) return;
    try {
      await apiRequest(`/api/letter-templates/${tplId}`, { method: 'DELETE', token });
      const nextList = templates.filter((t) => t.id !== tplId);
      setTemplates(nextList);
      if (nextList[0] && !nextList.some((t) => t.name === jenisSurat)) {
        handleTemplateChange(nextList[0].name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus konsep surat.');
    }
  }

  function handleLoadSavedLetter(letter: Letter) {
    setActiveLetter(letter);
    setJenisSurat(letter.jenis_surat);
    setNomorSurat(letter.nomor_surat);
    setTempatSurat(letter.tempat_surat || 'Sri Agung');
    setTanggalSurat(letter.tanggal_surat);
    setPerihal(letter.perihal);
    setTujuan(letter.tujuan);
    setLampiran(letter.lampiran);
    setIsiSurat(letter.isi_surat);
    if (letter.signers && letter.signers.length > 0) {
      setSigners(letter.signers);
    } else {
      setSigners([
        {
          id: `sig-saved-${letter.id}`,
          jabatan: letter.jabatan_penandatangan || 'Kepala SMK YABOS',
          nama: letter.penandatangan || schoolSettings?.headmaster_name || '',
          niy: letter.niy_penandatangan || '',
          signature_url: schoolSettings?.headmaster_signature_url || '',
          use_stamp: true,
          position: 'right',
          row: 1,
        },
      ]);
    }
    setSavedNotice(`Menampilkan surat tersimpan: ${letter.nomor_surat}`);
    setError('');
  }

  const resolvedPreviewSigners: LetterSigner[] =
    activeLetter && activeLetter.signers && activeLetter.signers.length > 0
      ? activeLetter.signers
      : activeLetter
        ? [
            {
              id: `sig-legacy-${activeLetter.id}`,
              jabatan: activeLetter.jabatan_penandatangan || 'Kepala SMK YABOS',
              nama: activeLetter.penandatangan,
              niy: activeLetter.niy_penandatangan,
              signature_url: schoolSettings?.headmaster_signature_url || '',
              use_stamp: true,
              position: 'right',
              row: 1,
            },
          ]
        : signers;

  const previewData = {
    nomor_surat: activeLetter ? activeLetter.nomor_surat : nomorSurat,
    jenis_surat: activeLetter ? activeLetter.jenis_surat : jenisSurat,
    perihal: activeLetter ? activeLetter.perihal : perihal,
    tujuan: activeLetter ? activeLetter.tujuan : tujuan,
    tempat_surat: activeLetter ? activeLetter.tempat_surat || 'Sri Agung' : tempatSurat || 'Sri Agung',
    tanggal_surat: activeLetter ? activeLetter.tanggal_surat : tanggalSurat,
    lampiran: activeLetter ? activeLetter.lampiran : lampiran,
    isi_surat: activeLetter ? activeLetter.isi_surat : isiSurat,
    signers: resolvedPreviewSigners,
  };

  function buildLetterHtml(logoSrc: string, stampSrc: string, resolvedSigners: LetterSigner[]): string {
    const kopHtml = buildKopSuratHtml(schoolSettings, logoSrc, false);
    const signersHtml = buildSignersHtml(resolvedSigners, stampSrc);

    return `
      <div style="min-height:262mm;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          ${kopHtml}
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:14px;font-size:14px;gap:16px;">
            <table style="border-collapse:collapse;font-size:14px;">
              <tr><td style="width:85px;vertical-align:top;">Nomor</td><td>: <strong style="font-family:monospace;">${escapeHtml(previewData.nomor_surat || '-')}</strong></td></tr>
              <tr><td style="vertical-align:top;">Lampiran</td><td>: ${escapeHtml(previewData.lampiran || '-')}</td></tr>
              <tr><td style="vertical-align:top;">Perihal</td><td>: <strong>${escapeHtml(previewData.perihal || '-')}</strong></td></tr>
            </table>
            <div style="text-align:right;white-space:nowrap;">${escapeHtml(previewData.tempat_surat)}, ${escapeHtml(formatTanggalID(previewData.tanggal_surat))}</div>
          </div>

          <div style="margin-top:22px;font-size:14px;">
            <div>Kepada Yth.</div>
            <div><strong>${escapeHtml(previewData.tujuan || '-')}</strong></div>
            <div>di Tempat</div>
          </div>

          <div style="margin-top:24px;white-space:pre-wrap;font-size:14px;line-height:1.65;min-height:200px;">${escapeHtml(previewData.isi_surat)}</div>

          ${signersHtml}
        </div>

        <div style="margin-top:28px;padding-top:8px;border-top:1px solid #cbd5e1;font-size:11px;font-weight:700;color:#334155;text-align:left;letter-spacing:0.3px;">
          Arsip SMK YABOS
        </div>
      </div>
    `;
  }

  function handlePrintLetter() {
    setPrintNotice('');
    const logoSrc = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
    const stampSrc = schoolSettings?.stamp_url || '';
    const body = buildLetterHtml(logoSrc, stampSrc, previewData.signers);
    const { printed } = printDocumentSync(`${previewData.nomor_surat} - ${previewData.perihal}`, body);
    if (!printed) {
      setPrintNotice(
        'Dialog cetak langsung dibatasi oleh frame preview browser. File surat A4 siap-cetak otomatis diunduh — buka file tersebut untuk mencetak.'
      );
      void handleDownloadLetterHtml();
    }
  }

  async function handleDownloadLetterHtml() {
    setDownloadingHtml(true);
    try {
      const [logoSrc, stampSrc, resolvedSigners] = await Promise.all([
        resolveImageAsDataUrl(schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png'),
        schoolSettings?.stamp_url ? resolveImageAsDataUrl(schoolSettings.stamp_url) : Promise.resolve(''),
        Promise.all(
          previewData.signers.map(async (s) => ({
            ...s,
            signature_url: s.signature_url ? await resolveImageAsDataUrl(s.signature_url) : '',
          }))
        ),
      ]);
      const body = buildLetterHtml(logoSrc, stampSrc, resolvedSigners);
      const safeName = String(previewData.nomor_surat || 'Surat').replace(/[/\\?%*:|"<>]/g, '-');
      downloadHtmlDocument(
        `Surat_${safeName}.html`,
        `${previewData.nomor_surat} - ${previewData.perihal}`,
        body
      );
    } finally {
      setDownloadingHtml(false);
    }
  }

  async function handleSaveLetter(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    setSaving(true);
    const primarySigner = signers[0];
    try {
      const created = await apiRequest<Letter>('/api/letters', {
        method: 'POST',
        body: {
          nomor_surat: nomorSurat,
          jenis_surat: jenisSurat,
          perihal,
          tujuan,
          tempat_surat: tempatSurat || 'Sri Agung',
          tanggal_surat: tanggalSurat,
          lampiran,
          isi_surat: isiSurat,
          penandatangan: primarySigner?.nama || schoolSettings?.headmaster_name || '',
          jabatan_penandatangan: primarySigner?.jabatan || 'Kepala SMK YABOS',
          niy_penandatangan: primarySigner?.niy || schoolSettings?.headmaster_niy || '',
          signers,
        },
        token,
      });
      setActiveLetter(created);
      setSavedNotice('Surat berhasil diterbitkan & tercatat otomatis di Buku Agenda Surat Keluar.');
      await fetchLettersAndTemplates();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan surat.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/letters/${id}`, { method: 'DELETE', token });
      if (activeLetter?.id === id) setActiveLetter(null);
      await fetchLettersAndTemplates();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus surat.');
    }
  }

  const activeTemplateObj = templates.find((t) => t.name === jenisSurat);

  return (
    <div className="space-y-5">
      <datalist id="tempat-surat-list">
        {TEMPAT_SUGGESTIONS.map((city) => (
          <option key={city} value={city} />
        ))}
      </datalist>

      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] space-y-3 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Surat Menyurat Resmi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Buat surat dengan Kop Surat otomatis, multi tanda tangan & posisi, dan tempat surat yang dapat disesuaikan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenAddConceptModal}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Konsep
            </button>
            <button
              type="button"
              disabled={downloadingHtml}
              onClick={handleDownloadLetterHtml}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              Unduh Dokumen Cetak
            </button>
            <button
              type="button"
              onClick={handlePrintLetter}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak Surat (A4)
            </button>
          </div>
        </div>

        {printNotice && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            {printNotice}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Composer Form */}
        <div className="xl:col-span-5 space-y-5 no-print">
          <form
            onSubmit={handleSaveLetter}
            className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900">Editor Surat Keluar</h3>

            {savedNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{savedNotice}</span>
              </div>
            )}
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Jenis / Template Konsep Surat</label>
                {activeTemplateObj && templates.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(activeTemplateObj.id)}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Hapus Konsep Ini
                  </button>
                )}
              </div>
              <select
                value={jenisSurat}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.name}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Surat *</label>
                <input
                  type="text"
                  required
                  value={nomorSurat}
                  onChange={(e) => {
                    setActiveLetter(null);
                    setNomorSurat(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Surat *</label>
                <input
                  type="text"
                  list="tempat-surat-list"
                  required
                  value={tempatSurat}
                  onChange={(e) => {
                    setActiveLetter(null);
                    setTempatSurat(e.target.value);
                  }}
                  placeholder="Sri Agung / Palembang..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Surat *</label>
                <input
                  type="date"
                  required
                  value={tanggalSurat}
                  onChange={(e) => {
                    setActiveLetter(null);
                    setTanggalSurat(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal *</label>
              <input
                type="text"
                required
                value={perihal}
                onChange={(e) => {
                  setActiveLetter(null);
                  setPerihal(e.target.value);
                }}
                placeholder="Isi perihal surat..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kepada / Tujuan *</label>
                <input
                  type="text"
                  required
                  value={tujuan}
                  onChange={(e) => {
                    setActiveLetter(null);
                    setTujuan(e.target.value);
                  }}
                  placeholder="Nama/instansi tujuan..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lampiran</label>
                <input
                  type="text"
                  value={lampiran}
                  onChange={(e) => {
                    setActiveLetter(null);
                    setLampiran(e.target.value);
                  }}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Surat *</label>
              <textarea
                rows={7}
                required
                value={isiSurat}
                onChange={(e) => {
                  setActiveLetter(null);
                  setIsiSurat(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm leading-relaxed focus:outline-none"
              />
            </div>

            {/* Multi-Signer & Position Editor */}
            <SignersBuilder
              signers={signers}
              onChange={(next) => {
                setActiveLetter(null);
                setSigners(next);
              }}
              schoolSettings={schoolSettings}
              teachers={teachers}
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Surat & Catat Otomatis ke Surat Keluar'}
            </button>
          </form>

          {/* Recent Saved Letters */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Riwayat Surat Diterbitkan</h3>
            {loading ? (
              <p className="text-xs text-slate-400">Memuat riwayat surat...</p>
            ) : letters.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada surat yang disimpan.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {letters.map((l) => (
                  <div key={l.id} className="py-2.5 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleLoadSavedLetter(l)}
                      className="text-left flex-1 min-w-0 cursor-pointer group"
                    >
                      <p className="text-xs font-bold text-[#4E6BB0] font-mono group-hover:underline">
                        {l.nomor_surat}
                      </p>
                      <p className="text-xs font-medium text-slate-800 truncate">{l.perihal}</p>
                      <p className="text-[11px] text-slate-400">
                        Kepada: {l.tujuan} · {l.tempat_surat || 'Sri Agung'}, {formatTanggalID(l.tanggal_surat)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(l.id)}
                      aria-label="Hapus surat"
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Official A4 Print Preview */}
        <div className="xl:col-span-7">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 print-sheet text-black flex flex-col justify-between min-h-[820px]">
            <div>
              <div className="flex items-center justify-between mb-4 text-xs text-slate-400 no-print">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                  <FileText className="w-4 h-4 text-[#4E6BB0]" />
                  Pratinjau Dokumen Resmi A4
                </span>
                {activeLetter && (
                  <span className="text-emerald-700 font-semibold">Tersimpan & Tercatat di Surat Keluar</span>
                )}
              </div>

              <KopSuratView settings={schoolSettings} />

              <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-sm mt-4">
                <div className="space-y-1">
                  <div className="flex gap-2">
                    <span className="w-20">Nomor</span>
                    <span>
                      : <strong className="font-mono">{previewData.nomor_surat || '-'}</strong>
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-20">Lampiran</span>
                    <span>: {previewData.lampiran || '-'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-20">Perihal</span>
                    <span>
                      : <strong>{previewData.perihal || '-'}</strong>
                    </span>
                  </div>
                </div>
                <div className="text-sm sm:text-right whitespace-nowrap">
                  {previewData.tempat_surat}, {formatTanggalID(previewData.tanggal_surat)}
                </div>
              </div>

              <div className="mt-6 text-sm">
                <p>Kepada Yth.</p>
                <p className="font-semibold">{previewData.tujuan || '-'}</p>
                <p>di Tempat</p>
              </div>

              <div className="mt-6 text-sm leading-relaxed whitespace-pre-wrap min-h-[200px]">
                {previewData.isi_surat}
              </div>

              {/* Multi-Signer Row 1 & Row 2 Layout */}
              {([1, 2] as const).map((rowNum) => {
                const rowSigners = previewData.signers.filter((s) => (s.row || 1) === rowNum);
                if (rowSigners.length === 0) return null;

                const renderPreviewCard = (s: LetterSigner) => (
                  <div key={s.id} className="text-center inline-block min-w-[165px] max-w-[215px] mx-auto mb-3 text-xs sm:text-sm">
                    <p className="font-semibold whitespace-pre-line leading-snug">{s.jabatan}</p>
                    <div className="h-16 relative flex items-center justify-center my-1">
                      {s.use_stamp && schoolSettings?.stamp_url && (
                        <img
                          src={schoolSettings.stamp_url}
                          alt="Cap Sekolah"
                          className="absolute left-2 top-0 w-14 h-14 object-contain opacity-85 mix-blend-multiply pointer-events-none"
                        />
                      )}
                      {s.signature_url && (
                        <img
                          src={s.signature_url}
                          alt={`TTD ${s.nama}`}
                          className="max-h-14 max-w-[135px] object-contain mix-blend-multiply relative z-10 pointer-events-none"
                        />
                      )}
                    </div>
                    <p className="font-bold underline">{s.nama}</p>
                    {s.niy && <p className="text-[11px] font-mono mt-0.5">NIY. {s.niy}</p>}
                  </div>
                );

                return (
                  <div
                    key={rowNum}
                    className={`${rowNum === 1 ? 'mt-8' : 'mt-4'} grid grid-cols-1 sm:grid-cols-3 gap-4 items-start`}
                  >
                    <div className="text-center">
                      {rowSigners.filter((s) => s.position === 'left').map(renderPreviewCard)}
                    </div>
                    <div className="text-center">
                      {rowSigners.filter((s) => s.position === 'center').map(renderPreviewCard)}
                    </div>
                    <div className="text-center">
                      {rowSigners.filter((s) => s.position === 'right').map(renderPreviewCard)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom-Left Footer Archive Stamp */}
            <div className="mt-8 pt-2.5 border-t border-slate-200 text-left text-[11px] font-bold text-slate-600 tracking-wide">
              Arsip SMK YABOS
            </div>
          </div>
        </div>
      </div>

      {/* Modal Tambah Konsep (Jenis / Template Surat Baru) */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-print">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">Tambah Konsep / Jenis Surat Baru</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur template isi, tempat surat, serta susunan multi tanda tangan beserta posisinya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewConcept} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {tplError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{tplError}</div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Jenis / Konsep Surat *
                </label>
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Contoh: Surat Rekomendasi Beasiswa / Undangan Rapat Wali"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal Default</label>
                  <input
                    type="text"
                    value={tplPerihal}
                    onChange={(e) => setTplPerihal(e.target.value)}
                    placeholder="Contoh: Undangan Rapat"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Surat Default</label>
                  <input
                    type="text"
                    list="tempat-surat-list"
                    value={tplTempat}
                    onChange={(e) => setTplTempat(e.target.value)}
                    placeholder="Sri Agung / Palembang..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lampiran Default</label>
                  <input
                    type="text"
                    value={tplLampiran}
                    onChange={(e) => setTplLampiran(e.target.value)}
                    placeholder="-"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tujuan Default</label>
                <input
                  type="text"
                  value={tplTujuan}
                  onChange={(e) => setTplTujuan(e.target.value)}
                  placeholder="Contoh: Panitia Seleksi / Orang Tua Siswa"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Konsep / Template Surat *</label>
                <textarea
                  rows={6}
                  required
                  value={tplIsi}
                  onChange={(e) => setTplIsi(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm leading-relaxed focus:outline-none"
                />
              </div>

              {/* Multi-Signer & Position Builder in Concept Modal */}
              <SignersBuilder
                signers={tplSigners}
                onChange={setTplSigners}
                schoolSettings={schoolSettings}
                teachers={teachers}
                title="Konfigurasi Tanda Tangan Default Konsep (Multi & Posisi)"
              />

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={tplSaving}
                  className="px-5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {tplSaving ? 'Menyimpan...' : 'Simpan Konsep Surat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
