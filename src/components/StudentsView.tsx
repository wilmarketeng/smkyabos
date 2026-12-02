import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  CreditCard,
  Edit2,
  Eye,
  Plus,
  Receipt,
  Search,
  Square,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest, formatRupiah, formatTanggalID, resizeImageFile } from '../lib/api';
import {
  DEFAULT_DOKUMEN,
  DOKUMEN_LABELS,
  JURUSAN_KELAS_MAP,
  type DokumenPendaftaran,
  type JurusanOption,
  type PaymentRecord,
  type SchoolSettings,
  type StatusSiswa,
  type Student,
} from '../types';
import { StudentIdCardModal } from './StudentIdCardModal';
import { IuranTrackerPanel } from './IuranTrackerPanel';

interface StudentsViewProps {
  token: string;
  schoolSettings: SchoolSettings | null;
  initialFilter?: string;
  initialSearch?: string;
  onPaymentCompleted: (receipt: PaymentRecord) => void;
  onSettingsUpdated?: (next: SchoolSettings) => void;
  onDataChanged: () => void;
}

const JURUSAN_OPTIONS: JurusanOption[] = [
  'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)',
  'Teknik Sepeda Motor (TSM)',
];

const STATUS_OPTIONS: StatusSiswa[] = ['AKTIF', 'LULUS/ALUMNI', 'MUTASI', 'KELUAR'];

const EMPTY_FORM = {
  nisn: '',
  nipd: '',
  nama: '',
  jurusan: 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)' as JurusanOption,
  kelas: 'X ATPH',
  tempat_lahir: '',
  tanggal_lahir: '',
  alamat: '',
  nama_ayah: '',
  nama_ibu: '',
  no_telepon: '',
  asal_sekolah: '',
  tahun_masuk: String(new Date().getFullYear()),
  tahun_lulus: '',
  status_siswa: 'AKTIF' as StatusSiswa,
  foto: '',
  dokumen_pendaftaran: { ...DEFAULT_DOKUMEN },
};

function countCompletedDocs(docs?: DokumenPendaftaran): number {
  if (!docs) return 0;
  return DOKUMEN_LABELS.filter((item) => Boolean(docs[item.key])).length;
}

export function StudentsView({
  token,
  schoolSettings,
  initialFilter = '',
  initialSearch = '',
  onPaymentCompleted,
  onSettingsUpdated,
  onDataChanged,
}: StudentsViewProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [jurusanFilter, setJurusanFilter] = useState(
    initialFilter === 'ATPH'
      ? 'Agribisnis Tanaman Pangan dan Hortikultura (ATPH)'
      : initialFilter === 'TSM'
        ? 'Teknik Sepeda Motor (TSM)'
        : ''
  );
  const [statusFilter, setStatusFilter] = useState('');

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, dokumen_pendaftaran: { ...DEFAULT_DOKUMEN } });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [studentBills, setStudentBills] = useState<PaymentRecord[]>([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [savingDocs, setSavingDocs] = useState(false);

  const [idCardStudent, setIdCardStudent] = useState<Student | null>(null);

  const [loadError, setLoadError] = useState('');

  async function fetchStudents() {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (jurusanFilter) params.set('jurusan', jurusanFilter);
      if (statusFilter) params.set('status', statusFilter);
      const data = await apiRequest<Student[]>(`/api/students?${params.toString()}`, { token });
      setStudents(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data siswa.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStudents();
    }, 150);
    return () => clearTimeout(timer);
  }, [search, jurusanFilter, statusFilter, token]);

  function openAddModal() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, dokumen_pendaftaran: { ...DEFAULT_DOKUMEN } });
    setFormError('');
    setShowFormModal(true);
  }

  function openEditModal(student: Student) {
    setEditingId(student.id);
    setForm({
      nisn: student.nisn,
      nipd: student.nipd,
      nama: student.nama,
      jurusan: student.jurusan,
      kelas: student.kelas,
      tempat_lahir: student.tempat_lahir,
      tanggal_lahir: student.tanggal_lahir,
      alamat: student.alamat,
      nama_ayah: student.nama_ayah,
      nama_ibu: student.nama_ibu,
      no_telepon: student.no_telepon,
      asal_sekolah: student.asal_sekolah,
      tahun_masuk: student.tahun_masuk,
      tahun_lulus: student.tahun_lulus,
      status_siswa: student.status_siswa,
      foto: student.foto,
      dokumen_pendaftaran: { ...(student.dokumen_pendaftaran || DEFAULT_DOKUMEN) },
    });
    setFormError('');
    setShowFormModal(true);
  }

  function handleJurusanChange(nextJurusan: JurusanOption) {
    const allowedKelas = JURUSAN_KELAS_MAP[nextJurusan];
    setForm((prev) => ({
      ...prev,
      jurusan: nextJurusan,
      kelas: allowedKelas.includes(prev.kelas) ? prev.kelas : allowedKelas[0],
    }));
  }

  function toggleFormDoc(key: keyof DokumenPendaftaran) {
    setForm((prev) => ({
      ...prev,
      dokumen_pendaftaran: {
        ...prev.dokumen_pendaftaran,
        [key]: !prev.dokumen_pendaftaran[key],
      },
    }));
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 400);
      setForm((prev) => ({ ...prev, foto: dataUrl }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/api/students/${editingId}`, { method: 'PUT', body: form, token });
      } else {
        await apiRequest('/api/students', { method: 'POST', body: form, token });
      }
      setShowFormModal(false);
      await fetchStudents();
      onDataChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(student: Student) {
    try {
      await apiRequest(`/api/students/${student.id}`, { method: 'DELETE', token });
      await fetchStudents();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
    }
  }

  async function openStudentDetail(student: Student) {
    setDetailStudent(student);
    setLoadingBills(true);
    try {
      const res = await apiRequest<{ student: Student; bills: PaymentRecord[] }>(
        `/api/students/${student.id}/bills`,
        { token }
      );
      setDetailStudent(res.student);
      setStudentBills(res.bills);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat detail siswa.');
    } finally {
      setLoadingBills(false);
    }
  }

  async function handleToggleDetailDoc(key: keyof DokumenPendaftaran) {
    if (!detailStudent || savingDocs) return;
    const prevDocs = detailStudent.dokumen_pendaftaran;
    const nextDocs: DokumenPendaftaran = {
      ...(detailStudent.dokumen_pendaftaran || DEFAULT_DOKUMEN),
      [key]: !detailStudent.dokumen_pendaftaran?.[key],
    };
    setDetailStudent({ ...detailStudent, dokumen_pendaftaran: nextDocs });
    setSavingDocs(true);
    try {
      const updated = await apiRequest<Student>(`/api/students/${detailStudent.id}/documents`, {
        method: 'PATCH',
        body: { dokumen_pendaftaran: nextDocs },
        token,
      });
      setDetailStudent(updated);
      setStudents((prev) =>
        prev.map((s) => (s.id === updated.id ? { ...s, dokumen_pendaftaran: updated.dokumen_pendaftaran } : s))
      );
    } catch {
      setDetailStudent((curr) => (curr ? { ...curr, dokumen_pendaftaran: prevDocs } : curr));
    } finally {
      setSavingDocs(false);
    }
  }

  async function handlePayBill(bill: PaymentRecord) {
    setPayingId(bill.id);
    try {
      const paid = await apiRequest<PaymentRecord>(`/api/payments/${bill.id}/pay`, {
        method: 'POST',
        body: { payment_method: 'Tunai', paid_at: new Date().toISOString().slice(0, 10) },
        token,
      });
      await openStudentDetail(detailStudent!);
      await fetchStudents();
      onDataChanged();
      onPaymentCompleted(paid);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setPayingId(null);
    }
  }

  const availableKelas = JURUSAN_KELAS_MAP[form.jurusan] || [];
  const unpaidBills = studentBills.filter((b) => b.status === 'BELUM BAYAR');
  const paidBills = studentBills.filter((b) => b.status === 'LUNAS');

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Data Induk Siswa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cari nama/NISN untuk cek tagihan, verifikasi kelengkapan dokumen pendaftaran, serta cetak atau unduh Kartu Pelajar.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa Baru
          </button>
        </div>

        {/* Search & Filters */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Nama Siswa, NISN, NIPD, atau Kelas untuk cek tagihan..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={jurusanFilter}
              onChange={(e) => setJurusanFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none"
            >
              <option value="">Semua Jurusan</option>
              {JURUSAN_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j.includes('ATPH') ? 'ATPH' : 'TSM'}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none"
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Students Table / Mobile Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data siswa...</div>
        ) : loadError ? (
          <div className="p-6 text-center text-sm text-rose-600">{loadError}</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Tidak ada data siswa yang cocok.</p>
            <p className="text-xs text-slate-400 mt-1">Ubah kata kunci pencarian atau tambahkan siswa baru.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/60">
                    <th className="py-3.5 px-5">Siswa</th>
                    <th className="py-3.5 px-4">NISN / NIPD</th>
                    <th className="py-3.5 px-4">Kelas & Jurusan</th>
                    <th className="py-3.5 px-4">Dokumen Daftar</th>
                    <th className="py-3.5 px-4">Tagihan</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {students.map((st) => {
                    const hasUnpaid = (st.unpaid_count || 0) > 0;
                    const docDone = countCompletedDocs(st.dokumen_pendaftaran);
                    const totalDocs = DOKUMEN_LABELS.length;
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#EEF2FA] overflow-hidden flex items-center justify-center shrink-0 border border-slate-200">
                              {st.foto ? (
                                <img src={st.foto} alt={st.nama} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xs font-bold text-[#4E6BB0]">
                                  {st.nama.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{st.nama}</p>
                              <p className="text-xs text-slate-400 truncate">
                                {st.status_siswa} · Ortu: {st.nama_ayah || '-'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{st.nisn}</p>
                          <p className="text-slate-400">NIPD: {st.nipd || '-'}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-800">{st.kelas}</p>
                          <p className="text-xs text-slate-500 max-w-[190px] truncate">{st.jurusan}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openStudentDetail(st)}
                            className={`text-left text-xs font-semibold cursor-pointer hover:underline ${
                              docDone === totalDocs ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {docDone}/{totalDocs} {docDone === totalDocs ? 'Lengkap' : 'Belum Lengkap'}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {hasUnpaid ? (
                            <button
                              type="button"
                              onClick={() => openStudentDetail(st)}
                              className="text-left group cursor-pointer"
                            >
                              <p className="text-xs font-bold text-rose-600 font-mono tabular-nums group-hover:underline">
                                {formatRupiah(st.unpaid_total || 0)}
                              </p>
                              <p className="text-[11px] text-slate-500">{st.unpaid_count} tagihan</p>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openStudentDetail(st)}
                              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                            >
                              Lunas
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setIdCardStudent(st)}
                              title="Lihat, Download, atau Cetak Kartu Pelajar"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Kartu Pelajar
                            </button>
                            <button
                              type="button"
                              onClick={() => openStudentDetail(st)}
                              title="Detail, Dokumen & Tagihan"
                              className="px-2.5 py-1.5 rounded-lg bg-[#EEF2FA] hover:bg-[#DCE4F5] text-[#4E6BB0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(st)}
                              aria-label="Edit siswa"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(st)}
                              aria-label="Hapus siswa"
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-slate-100">
              {students.map((st) => {
                const hasUnpaid = (st.unpaid_count || 0) > 0;
                const docDone = countCompletedDocs(st.dokumen_pendaftaran);
                return (
                  <div key={st.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-full bg-[#EEF2FA] overflow-hidden flex items-center justify-center shrink-0 border border-slate-200">
                        {st.foto ? (
                          <img src={st.foto} alt={st.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-bold text-[#4E6BB0]">{st.nama.slice(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-slate-900 text-sm">{st.nama}</p>
                          <span className="text-[11px] font-semibold text-slate-600 shrink-0">{st.status_siswa}</span>
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          NISN: {st.nisn} · {st.kelas}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Dokumen: {docDone}/{DOKUMEN_LABELS.length} ·{' '}
                          {hasUnpaid ? `Tunggakan ${formatRupiah(st.unpaid_total || 0)}` : 'Tagihan Lunas'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setIdCardStudent(st)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Kartu Pelajar
                      </button>
                      <button
                        type="button"
                        onClick={() => openStudentDetail(st)}
                        className="px-3 py-1.5 rounded-lg bg-[#EEF2FA] text-[#4E6BB0] text-xs font-semibold cursor-pointer"
                      >
                        Dokumen & Tagihan
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(st)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Student Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? 'Edit Data Induk Siswa' : 'Tambah Data Induk Siswa'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              {/* Foto Siswa Upload */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  {form.foto ? (
                    <img src={form.foto} alt="Preview Foto Siswa" className="w-full h-full object-cover" />
                  ) : (
                    <UserCheck className="w-8 h-8 text-slate-300" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-slate-900">Foto Siswa (Digunakan juga pada Kartu Pelajar)</p>
                  <p className="text-xs text-slate-500 mt-0.5">Unggah pas foto resmi siswa (JPG/PNG).</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Pilih Foto
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    {form.foto && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, foto: '' }))}
                        className="text-xs text-rose-600 hover:underline cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NISN *</label>
                  <input
                    type="text"
                    required
                    value={form.nisn}
                    onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                    placeholder="Contoh: 0084512901"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIPD</label>
                  <input
                    type="text"
                    value={form.nipd}
                    onChange={(e) => setForm({ ...form, nipd: e.target.value })}
                    placeholder="Contoh: 2425001"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap Siswa *</label>
                  <input
                    type="text"
                    required
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    placeholder="Nama lengkap sesuai ijazah"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jurusan *</label>
                  <select
                    value={form.jurusan}
                    onChange={(e) => handleJurusanChange(e.target.value as JurusanOption)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  >
                    {JURUSAN_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas *</label>
                  <select
                    value={form.kelas}
                    onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  >
                    {availableKelas.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input
                    type="text"
                    value={form.tempat_lahir}
                    onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input
                    type="date"
                    value={form.tanggal_lahir}
                    onChange={(e) => setForm({ ...form, tanggal_lahir: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
                  <textarea
                    rows={2}
                    value={form.alamat}
                    onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Orang Tua (Ayah)</label>
                  <input
                    type="text"
                    value={form.nama_ayah}
                    onChange={(e) => setForm({ ...form, nama_ayah: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Orang Tua (Ibu)</label>
                  <input
                    type="text"
                    value={form.nama_ibu}
                    onChange={(e) => setForm({ ...form, nama_ibu: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon / WhatsApp</label>
                  <input
                    type="text"
                    value={form.no_telepon}
                    onChange={(e) => setForm({ ...form, no_telepon: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Asal Sekolah (SMP/MTs)</label>
                  <input
                    type="text"
                    value={form.asal_sekolah}
                    onChange={(e) => setForm({ ...form, asal_sekolah: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Masuk</label>
                  <input
                    type="text"
                    value={form.tahun_masuk}
                    onChange={(e) => setForm({ ...form, tahun_masuk: e.target.value })}
                    placeholder="2026"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Lulus</label>
                  <input
                    type="text"
                    value={form.tahun_lulus}
                    onChange={(e) => setForm({ ...form, tahun_lulus: e.target.value })}
                    placeholder="Kosongkan jika belum lulus"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Siswa *</label>
                  <select
                    value={form.status_siswa}
                    onChange={(e) => setForm({ ...form, status_siswa: e.target.value as StatusSiswa })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Kelengkapan Dokumen Administrasi Pendaftaran Checklist */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">
                    Kelengkapan Dokumen Administrasi Pendaftaran
                  </p>
                  <span className="text-xs font-semibold text-[#4E6BB0] tabular-nums">
                    {countCompletedDocs(form.dokumen_pendaftaran)}/{DOKUMEN_LABELS.length} Terpenuhi
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DOKUMEN_LABELS.map((doc) => {
                    const checked = Boolean(form.dokumen_pendaftaran[doc.key]);
                    return (
                      <button
                        key={doc.key}
                        type="button"
                        onClick={() => toggleFormDoc(doc.key)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span>{doc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Data Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail, Dokumen Pendaftaran & Tagihan Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">Detail Lengkap Data Induk Siswa</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailStudent;
                    setDetailStudent(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Data
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailStudent;
                    setDetailStudent(null);
                    setIdCardStudent(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Kartu Pelajar
                </button>
                <button
                  type="button"
                  onClick={() => setDetailStudent(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              {/* Complete Student Profile Summary */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-24 h-28 rounded-2xl bg-[#EEF2FA] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                    {detailStudent.foto ? (
                      <img src={detailStudent.foto} alt={detailStudent.nama} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xl font-bold text-[#4E6BB0]">
                        {detailStudent.nama.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-lg font-bold text-slate-900">{detailStudent.nama}</h4>
                      <span className="text-xs font-bold text-[#4E6BB0]">{detailStudent.status_siswa}</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1 font-medium">
                      {detailStudent.kelas} — {detailStudent.jurusan}
                    </p>
                    <p className="text-xs font-mono text-slate-500 mt-1">
                      NISN: {detailStudent.nisn} · NIPD: {detailStudent.nipd || '-'}
                    </p>
                  </div>
                </div>

                {/* All Student Master Fields */}
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                  <div>
                    <p className="text-slate-400 font-medium">Tempat, Tanggal Lahir</p>
                    <p className="text-slate-900 font-semibold mt-0.5">
                      {detailStudent.tempat_lahir || '-'}, {formatTanggalID(detailStudent.tanggal_lahir)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">No. Telepon / WhatsApp</p>
                    <p className="text-slate-900 font-mono font-semibold mt-0.5">
                      {detailStudent.no_telepon || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">Nama Orang Tua (Ayah)</p>
                    <p className="text-slate-900 font-semibold mt-0.5">{detailStudent.nama_ayah || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">Nama Orang Tua (Ibu)</p>
                    <p className="text-slate-900 font-semibold mt-0.5">{detailStudent.nama_ibu || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">Asal Sekolah (SMP / MTs)</p>
                    <p className="text-slate-900 font-semibold mt-0.5">{detailStudent.asal_sekolah || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400 font-medium">Tahun Masuk / Tahun Lulus</p>
                    <p className="text-slate-900 font-mono font-semibold mt-0.5">
                      {detailStudent.tahun_masuk || '-'} / {detailStudent.tahun_lulus || 'Belum Lulus'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-slate-400 font-medium">Alamat Lengkap</p>
                    <p className="text-slate-900 font-medium mt-0.5 leading-relaxed">
                      {detailStudent.alamat || '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Interactive Checklist Kelengkapan Dokumen */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-slate-900">
                    Ceklis Kelengkapan Dokumen Administrasi Pendaftaran
                  </h5>
                  <span className="text-xs font-semibold text-[#4E6BB0] tabular-nums">
                    {countCompletedDocs(detailStudent.dokumen_pendaftaran)}/{DOKUMEN_LABELS.length} Lengkap
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DOKUMEN_LABELS.map((doc) => {
                    const checked = Boolean(detailStudent.dokumen_pendaftaran?.[doc.key]);
                    return (
                      <button
                        key={doc.key}
                        type="button"
                        disabled={savingDocs}
                        onClick={() => handleToggleDetailDoc(doc.key)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span>{doc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 12 / 36 Bulan Kontrol Iuran */}
              {!loadingBills && (
                <IuranTrackerPanel
                  token={token}
                  student={detailStudent}
                  payments={studentBills}
                  compact
                  onViewReceipt={(bill) => onPaymentCompleted(bill)}
                  onCompleted={async (receipt) => {
                    await openStudentDetail(detailStudent);
                    await fetchStudents();
                    onDataChanged();
                    if (receipt) onPaymentCompleted(receipt);
                  }}
                />
              )}

              {/* Unpaid Bills */}
              <div>
                <h5 className="text-sm font-bold text-slate-900 mb-3">
                  Tagihan Belum Dibayarkan ({unpaidBills.length})
                </h5>
                {loadingBills ? (
                  <p className="text-xs text-slate-500">Memuat daftar tagihan...</p>
                ) : unpaidBills.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800">
                    Seluruh tagihan siswa ini sudah lunas. Tidak ada tunggakan.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {unpaidBills.map((bill) => (
                      <div
                        key={bill.id}
                        className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{bill.category}</p>
                          <p className="text-xs text-slate-500">
                            {bill.period_label || 'Tagihan Sekolah'} {bill.notes ? `· ${bill.notes}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <span className="font-mono font-bold text-rose-700 tabular-nums">
                            {formatRupiah(bill.amount)}
                          </span>
                          <button
                            type="button"
                            disabled={payingId === bill.id}
                            onClick={() => handlePayBill(bill)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            {payingId === bill.id ? 'Memproses...' : 'Bayar & Kuitansi'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Paid History */}
              {paidBills.length > 0 && (
                <div>
                  <h5 className="text-sm font-bold text-slate-900 mb-3">
                    Riwayat Sudah Dibayar ({paidBills.length})
                  </h5>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {paidBills.map((bill) => (
                      <div key={bill.id} className="p-3.5 flex items-center justify-between gap-3 bg-white">
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {bill.category} {bill.period_label ? `(${bill.period_label})` : ''}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400">
                            {bill.receipt_no} · {formatTanggalID(bill.paid_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                            {formatRupiah(bill.paid_amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onPaymentCompleted(bill)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4E6BB0] hover:underline cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            Kuitansi
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Student ID Card Modal */}
      <StudentIdCardModal
        token={token}
        student={idCardStudent}
        schoolSettings={schoolSettings}
        onSettingsUpdated={onSettingsUpdated}
        onClose={() => setIdCardStudent(null)}
      />
    </div>
  );
}
