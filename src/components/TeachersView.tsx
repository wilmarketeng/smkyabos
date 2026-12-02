import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { apiRequest, formatTanggalID, resizeImageFile } from '../lib/api';
import type { Teacher } from '../types';

interface TeachersViewProps {
  token: string;
  onDataChanged: () => void;
}

const JABATAN_SUGGESTIONS = [
  'Kepala Sekolah',
  'Wakil Kepala Kurikulum',
  'Wakil Kepala Kesiswaan',
  'Ketua Jurusan ATPH',
  'Ketua Jurusan TSM',
  'Wali Kelas',
  'Bendahara Sekolah',
  'Kepala Tata Usaha',
  'Pembina OSIS / Ekstrakurikuler',
  'Guru Mata Pelajaran',
];

const EMPTY_TEACHER = {
  niy: '',
  kode_guru: '',
  nik: '',
  nama: '',
  tempat_lahir: '',
  tanggal_lahir: '',
  jabatan: ['Guru Mata Pelajaran'],
  riwayat_pendidikan: [''],
  bidang_keahlian: '',
  no_telepon: '',
  status_guru: 'Aktif' as 'Aktif' | 'Keluar',
  foto: '',
};

export function TeachersView({ token, onDataChanged }: TeachersViewProps) {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_TEACHER });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [loadError, setLoadError] = useState('');

  async function fetchTeachers() {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      const data = await apiRequest<Teacher[]>(`/api/teachers?${params.toString()}`, { token });
      setTeachers(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data guru.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(fetchTeachers, 150);
    return () => clearTimeout(t);
  }, [search, statusFilter, token]);

  function openAdd() {
    setEditingId(null);
    setForm({
      ...EMPTY_TEACHER,
      jabatan: ['Guru Mata Pelajaran'],
      riwayat_pendidikan: [''],
    });
    setError('');
    setShowModal(true);
  }

  function openEdit(t: Teacher) {
    setEditingId(t.id);
    setForm({
      niy: t.niy,
      kode_guru: t.kode_guru,
      nik: t.nik,
      nama: t.nama,
      tempat_lahir: t.tempat_lahir,
      tanggal_lahir: t.tanggal_lahir,
      jabatan: t.jabatan && t.jabatan.length > 0 ? [...t.jabatan] : [''],
      riwayat_pendidikan:
        t.riwayat_pendidikan && t.riwayat_pendidikan.length > 0 ? [...t.riwayat_pendidikan] : [''],
      bidang_keahlian: t.bidang_keahlian,
      no_telepon: t.no_telepon,
      status_guru: t.status_guru,
      foto: t.foto || '',
    });
    setError('');
    setShowModal(true);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 400);
      setForm((prev) => ({ ...prev, foto: dataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto guru.');
    }
  }

  function updateArrayItem(field: 'jabatan' | 'riwayat_pendidikan', idx: number, value: string) {
    setForm((prev) => {
      const next = [...prev[field]];
      next[idx] = value;
      return { ...prev, [field]: next };
    });
  }

  function addArrayItem(field: 'jabatan' | 'riwayat_pendidikan', defaultVal = '') {
    setForm((prev) => ({
      ...prev,
      [field]: [...prev[field], defaultVal],
    }));
  }

  function removeArrayItem(field: 'jabatan' | 'riwayat_pendidikan', idx: number) {
    setForm((prev) => {
      const next = prev[field].filter((_, i) => i !== idx);
      return { ...prev, [field]: next.length > 0 ? next : [''] };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    const payload = {
      ...form,
      jabatan: form.jabatan.map((s) => s.trim()).filter(Boolean),
      riwayat_pendidikan: form.riwayat_pendidikan.map((s) => s.trim()).filter(Boolean),
    };
    try {
      if (editingId) {
        await apiRequest(`/api/teachers/${editingId}`, { method: 'PUT', body: payload, token });
      } else {
        await apiRequest('/api/teachers', { method: 'POST', body: payload, token });
      }
      setShowModal(false);
      await fetchTeachers();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/teachers/${id}`, { method: 'DELETE', token });
      await fetchTeachers();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghapus data guru.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Data Pendidik & Tenaga Kependidikan</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola NIY, Kode Guru, NIK, multi-jabatan, multi-riwayat pendidikan, bidang keahlian, dan status guru.
            </p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Data Guru
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Nama, NIY, Kode Guru, Jabatan, Pendidikan, atau Keahlian..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none"
            >
              <option value="">Semua Status Guru</option>
              <option value="Aktif">Aktif</option>
              <option value="Keluar">Keluar</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data guru...</div>
        ) : loadError ? (
          <div className="p-6 text-center text-sm text-rose-600">{loadError}</div>
        ) : teachers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada data guru yang cocok.</div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/60">
                    <th className="py-3.5 px-5">Kode / NIY / NIK</th>
                    <th className="py-3.5 px-4">Nama & TTL</th>
                    <th className="py-3.5 px-4">Jabatan</th>
                    <th className="py-3.5 px-4">Riwayat Pendidikan & Keahlian</th>
                    <th className="py-3.5 px-4">No. Telepon</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition-colors align-top">
                      <td className="py-3.5 px-5 font-mono text-xs whitespace-nowrap">
                        <p className="font-bold text-[#4E6BB0]">{t.kode_guru || '-'}</p>
                        <p className="text-slate-700">NIY: {t.niy}</p>
                        <p className="text-slate-400">NIK: {t.nik || '-'}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#EEF2FA] overflow-hidden flex items-center justify-center shrink-0 border border-slate-200/80">
                            {t.foto ? (
                              <img src={t.foto} alt={t.nama} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-xs font-bold text-[#4E6BB0]">
                                {t.nama.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{t.nama}</p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {t.tempat_lahir || '-'}, {formatTanggalID(t.tanggal_lahir)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {t.jabatan && t.jabatan.length > 0 ? (
                          <ul className="space-y-0.5 text-xs text-slate-800 font-medium">
                            {t.jabatan.map((jab, idx) => (
                              <li key={idx}>• {jab}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-800 text-xs">{t.bidang_keahlian || '-'}</p>
                        {t.riwayat_pendidikan && t.riwayat_pendidikan.length > 0 && (
                          <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                            {t.riwayat_pendidikan.map((edu, idx) => (
                              <li key={idx}>• {edu}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {t.no_telepon || '-'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <span
                            className={`w-2 h-2 rounded-[2px] ${
                              t.status_guru === 'Aktif' ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {t.status_guru}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            aria-label="Edit guru"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(t.id)}
                            aria-label="Hapus guru"
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-slate-100">
              {teachers.map((t) => (
                <div key={t.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#EEF2FA] overflow-hidden flex items-center justify-center shrink-0 border border-slate-200/80">
                        {t.foto ? (
                          <img src={t.foto} alt={t.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold text-[#4E6BB0]">
                            {t.nama.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm truncate">{t.nama}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {t.kode_guru} · NIY: {t.niy}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-slate-700 shrink-0">{t.status_guru}</span>
                  </div>
                  {t.jabatan && t.jabatan.length > 0 && (
                    <p className="text-xs font-medium text-[#4E6BB0]">
                      Jabatan: {t.jabatan.join(' · ')}
                    </p>
                  )}
                  <p className="text-xs text-slate-600">
                    Keahlian: {t.bidang_keahlian || '-'}
                  </p>
                  {t.riwayat_pendidikan && t.riwayat_pendidikan.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Pendidikan: {t.riwayat_pendidikan.join(' · ')}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="font-mono text-slate-500">{t.no_telepon || '-'}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t.id)}
                        className="px-2.5 py-1 rounded-lg text-rose-600 cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Data Guru' : 'Tambah Data Guru Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
              )}

              {/* Upload Foto Profil Guru */}
              <div className="flex items-center gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  {form.foto ? (
                    <img src={form.foto} alt="Foto Profil Guru" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs text-slate-400">Foto</span>
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">Foto Profil Guru</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Format JPG/PNG, otomatis disesuaikan ukurannya.</p>
                  <div className="mt-2 flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Foto
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    {form.foto && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, foto: '' }))}
                        className="text-xs text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Induk Yayasan (NIY) *</label>
                  <input
                    type="text"
                    required
                    value={form.niy}
                    onChange={(e) => setForm({ ...form, niy: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Guru</label>
                  <input
                    type="text"
                    value={form.kode_guru}
                    onChange={(e) => setForm({ ...form, kode_guru: e.target.value })}
                    placeholder="Contoh: G-05"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIK</label>
                  <input
                    type="text"
                    value={form.nik}
                    onChange={(e) => setForm({ ...form, nik: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap & Gelar *</label>
                  <input
                    type="text"
                    required
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    value={form.tempat_lahir}
                    onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={form.tanggal_lahir}
                    onChange={(e) => setForm({ ...form, tanggal_lahir: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon</label>
                  <input
                    type="text"
                    value={form.no_telepon}
                    onChange={(e) => setForm({ ...form, no_telepon: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Multi Jabatan Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">Jabatan (Bisa lebih dari satu)</label>
                    <p className="text-[11px] text-slate-500">Tambahkan jabatan struktural atau tugas tambahan guru.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addArrayItem('jabatan', '')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#4E6BB0] hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Jabatan
                  </button>
                </div>

                <datalist id="jabatan-list">
                  {JABATAN_SUGGESTIONS.map((j) => (
                    <option key={j} value={j} />
                  ))}
                </datalist>

                <div className="space-y-2">
                  {form.jabatan.map((jab, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        list="jabatan-list"
                        value={jab}
                        onChange={(e) => updateArrayItem('jabatan', idx, e.target.value)}
                        placeholder={`Jabatan ${idx + 1} (contoh: Wali Kelas XII ATPH)`}
                        className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeArrayItem('jabatan', idx)}
                        aria-label="Hapus jabatan"
                        className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Multi Riwayat Pendidikan Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Riwayat Pendidikan (Bisa lebih dari satu)
                    </label>
                    <p className="text-[11px] text-slate-500">Masukkan jenjang S1, S2, profesi, atau sertifikasi.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addArrayItem('riwayat_pendidikan', '')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#4E6BB0] hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Pendidikan
                  </button>
                </div>

                <div className="space-y-2">
                  {form.riwayat_pendidikan.map((edu, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={edu}
                        onChange={(e) => updateArrayItem('riwayat_pendidikan', idx, e.target.value)}
                        placeholder={`Pendidikan ${idx + 1} (contoh: S1 Pendidikan Teknik Mesin UNSRI)`}
                        className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeArrayItem('riwayat_pendidikan', idx)}
                        aria-label="Hapus pendidikan"
                        className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bidang Keahlian</label>
                  <input
                    type="text"
                    value={form.bidang_keahlian}
                    onChange={(e) => setForm({ ...form, bidang_keahlian: e.target.value })}
                    placeholder="Contoh: Teknik Sepeda Motor (TSM)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Guru</label>
                  <select
                    value={form.status_guru}
                    onChange={(e) => setForm({ ...form, status_guru: e.target.value as 'Aktif' | 'Keluar' })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Keluar">Keluar</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Data Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
