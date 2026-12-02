import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { apiRequest, resizeImageFile } from '../lib/api';
import type { ExtraSigner, SchoolSettings, Teacher } from '../types';
import { KopSuratView } from './KopSuratView';

interface KopSuratSettingsViewProps {
  token: string;
  settings: SchoolSettings | null;
  onUpdated: (next: SchoolSettings) => void;
}

const DEFAULT_SETTINGS: SchoolSettings = {
  id: 1,
  yayasan_name: 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)',
  school_name: 'SMK YABOS',
  address:
    'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin Sumatera Selatan 30971',
  email: 'smkyaboskai@gmail.com',
  npsn: '70005494',
  website: 'http://smkyaboskai.sch.id/',
  phone: '0812-7340-8890',
  headmaster_name: 'H. Ahmad Alfarizi, S.Pd., M.Pd.',
  headmaster_niy: '198405122010011004',
  treasurer_name: 'Siti Rahmawati, S.E.',
  treasurer_niy: '199411022019032007',
  logo_url: '/assets/aistudio/Logo_bf6150a9.png',
  headmaster_signature_url: '',
  treasurer_signature_url: '',
  stamp_url: '',
  extra_signers: [],
  updated_at: '',
};

export function KopSuratSettingsView({ token, settings, onUpdated }: KopSuratSettingsViewProps) {
  const [form, setForm] = useState<SchoolSettings>({ ...DEFAULT_SETTINGS });
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (settings) {
      setForm({
        ...DEFAULT_SETTINGS,
        ...settings,
        extra_signers: Array.isArray(settings.extra_signers) ? settings.extra_signers : [],
      });
    }
  }, [settings]);

  useEffect(() => {
    apiRequest<Teacher[]>('/api/teachers', { token })
      .then(setTeachers)
      .catch(() => {
        // optional helper list
      });
  }, [token]);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 600);
      setForm((prev) => ({ ...prev, logo_url: dataUrl }));
      setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file logo.');
    }
  }

  async function handleSignatureOrStampUpload(
    field: 'headmaster_signature_url' | 'treasurer_signature_url' | 'stamp_url',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 500);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
      setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file gambar.');
    }
  }

  function handleAddExtraSigner(teacher?: Teacher) {
    const newSigner: ExtraSigner = {
      id: `signer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: teacher ? teacher.nama : '',
      jabatan: teacher ? teacher.jabatan?.[0] || 'Guru Mata Pelajaran' : '',
      niy: teacher ? teacher.niy : '',
      signature_url: '',
    };
    setForm((prev) => ({
      ...prev,
      extra_signers: [...(prev.extra_signers || []), newSigner],
    }));
    setSaved(false);
  }

  function updateExtraSigner(id: string, patch: Partial<ExtraSigner>) {
    setForm((prev) => ({
      ...prev,
      extra_signers: (prev.extra_signers || []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    setSaved(false);
  }

  function removeExtraSigner(id: string) {
    setForm((prev) => ({
      ...prev,
      extra_signers: (prev.extra_signers || []).filter((s) => s.id !== id),
    }));
    setSaved(false);
  }

  async function handleExtraSignerUpload(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 450);
      updateExtraSigner(id, { signature_url: dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file tanda tangan.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const updated = await apiRequest<SchoolSettings>('/api/school-settings', {
        method: 'PUT',
        body: form,
        token,
      });
      onUpdated(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan kop surat.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        <h2 className="text-lg font-bold text-slate-900 mb-1">Pratinjau Kop Surat Resmi</h2>
        <p className="text-xs text-slate-500 mb-4">
          Tampilan kop surat ini otomatis digunakan pada Kuitansi Pembayaran, Surat Menyurat, dan Laporan Cetak.
        </p>
        <div className="p-5 sm:p-8 rounded-xl border border-slate-200 bg-white">
          <KopSuratView settings={form} />
        </div>
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-6 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Setup Kop Surat, Logo & Penandatangan</h3>
            <p className="text-xs text-slate-500">
              Perbarui identitas sekolah, Kepala Sekolah, Bendahara, stempel, serta tanda tangan guru/pejabat lainnya.
            </p>
          </div>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              Perubahan Tersimpan
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
        )}

        {/* Logo Upload */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 p-2 flex items-center justify-center shrink-0">
            <img
              src={form.logo_url || '/assets/aistudio/Logo_bf6150a9.png'}
              alt="Logo Sekolah"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-900">Logo Sekolah / Yayasan</p>
            <p className="text-xs text-slate-500 mt-0.5">Unggah file logo PNG/JPG untuk ditampilkan pada kop surat dan portal login.</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Logo Baru
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, logo_url: '/assets/aistudio/Logo_bf6150a9.png' }))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Gunakan Logo Default
              </button>
            </div>
          </div>
        </div>

        {/* Identitas & Pejabat Utama */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Yayasan</label>
            <input
              type="text"
              required
              value={form.yayasan_name}
              onChange={(e) => setForm({ ...form, yayasan_name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Sekolah</label>
            <input
              type="text"
              required
              value={form.school_name}
              onChange={(e) => setForm({ ...form, school_name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap Sekolah</label>
            <textarea
              rows={2}
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Sekolah</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
            <input
              type="text"
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
            <input
              type="text"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon Sekolah</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
            <input
              type="text"
              value={form.headmaster_name}
              onChange={(e) => setForm({ ...form, headmaster_name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NIY Kepala Sekolah</label>
            <input
              type="text"
              value={form.headmaster_niy}
              onChange={(e) => setForm({ ...form, headmaster_niy: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Bendahara (Penandatangan Kuitansi)
            </label>
            <input
              type="text"
              value={form.treasurer_name}
              onChange={(e) => setForm({ ...form, treasurer_name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NIY Bendahara</label>
            <input
              type="text"
              value={form.treasurer_niy}
              onChange={(e) => setForm({ ...form, treasurer_niy: e.target.value })}
              placeholder="Contoh: 199411022019032007"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
            />
          </div>
        </div>

        {/* Tanda Tangan Kepala Sekolah, Bendahara & Cap Sekolah */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
              {form.headmaster_signature_url ? (
                <img
                  src={form.headmaster_signature_url}
                  alt="Tanda Tangan Kepala Sekolah"
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              ) : (
                <span className="text-[10px] text-slate-400 text-center">Belum Ada</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900">TTD Kepala Sekolah</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Kartu Pelajar, Surat & Laporan.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3 h-3" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSignatureOrStampUpload('headmaster_signature_url', e)}
                    className="hidden"
                  />
                </label>
                {form.headmaster_signature_url && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, headmaster_signature_url: '' }))}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
              {form.treasurer_signature_url ? (
                <img
                  src={form.treasurer_signature_url}
                  alt="Tanda Tangan Bendahara"
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              ) : (
                <span className="text-[10px] text-slate-400 text-center">Belum Ada</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900">TTD Bendahara</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Kuitansi & Surat Keuangan.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3 h-3" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSignatureOrStampUpload('treasurer_signature_url', e)}
                    className="hidden"
                  />
                </label>
                {form.treasurer_signature_url && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, treasurer_signature_url: '' }))}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
              {form.stamp_url ? (
                <img
                  src={form.stamp_url}
                  alt="Cap / Stempel Sekolah"
                  className="w-full h-full object-contain mix-blend-multiply"
                />
              ) : (
                <span className="text-[10px] text-slate-400 text-center">Belum Ada</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900">Cap / Stempel Sekolah</p>
              <p className="text-[11px] text-slate-500 mt-0.5">PNG transparan / stempel resmi.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3 h-3" />
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSignatureOrStampUpload('stamp_url', e)}
                    className="hidden"
                  />
                </label>
                {form.stamp_url && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, stamp_url: '' }))}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Extra Signers (Guru / Jabatan Lain) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Daftar Tanda Tangan Guru / Nama Lainnya
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Simpan tanda tangan Wakasek, Kaprog, Wali Kelas, Tata Usaha, atau Guru lainnya untuk dipilih cepat di Surat Menyurat.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {teachers.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const tId = Number(e.target.value);
                    const found = teachers.find((t) => t.id === tId);
                    if (found) {
                      handleAddExtraSigner(found);
                      e.target.value = '';
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none"
                >
                  <option value="">+ Ambil dari Data Guru...</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama} ({t.jabatan?.[0] || 'Guru'})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => handleAddExtraSigner()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#4E6BB0] hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Nama Lain
              </button>
            </div>
          </div>

          {(!form.extra_signers || form.extra_signers.length === 0) ? (
            <div className="text-xs text-slate-500 bg-white rounded-xl border border-dashed border-slate-200 p-4 text-center">
              Belum ada penandatangan tambahan. Klik "Tambah Nama Lain" atau pilih dari Data Guru di atas.
            </div>
          ) : (
            <div className="space-y-3">
              {form.extra_signers.map((signer, idx) => (
                <div
                  key={signer.id}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                >
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Nama & Gelar ({idx + 1})
                    </label>
                    <input
                      type="text"
                      value={signer.name}
                      onChange={(e) => updateExtraSigner(signer.id, { name: e.target.value })}
                      placeholder="Nama Penandatangan"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jabatan</label>
                    <input
                      type="text"
                      value={signer.jabatan}
                      onChange={(e) => updateExtraSigner(signer.id, { jabatan: e.target.value })}
                      placeholder="Contoh: Ketua Jurusan TSM"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">NIY / NIP</label>
                    <input
                      type="text"
                      value={signer.niy}
                      onChange={(e) => updateExtraSigner(signer.id, { niy: e.target.value })}
                      placeholder="NIY"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3 flex items-center gap-2.5">
                    <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                      {signer.signature_url ? (
                        <img
                          src={signer.signature_url}
                          alt={signer.name}
                          className="w-full h-full object-contain mix-blend-multiply"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">TTD</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        Upload TTD
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleExtraSignerUpload(signer.id, e)}
                          className="hidden"
                        />
                      </label>
                      {signer.signature_url && (
                        <button
                          type="button"
                          onClick={() => updateExtraSigner(signer.id, { signature_url: '' })}
                          className="text-left text-[10px] text-rose-600 hover:underline cursor-pointer"
                        >
                          Hapus TTD
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeExtraSigner(signer.id)}
                      aria-label="Hapus penandatangan"
                      className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Kop Surat'}
          </button>
        </div>
      </form>
    </div>
  );
}
