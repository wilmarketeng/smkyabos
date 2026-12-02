import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Layers, ListFilter, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import { apiRequest, formatRupiah, formatTanggalID } from '../lib/api';
import {
  DEFAULT_PAYMENT_AMOUNTS,
  JURUSAN_KELAS_MAP,
  PAYMENT_CATEGORIES,
  type JurusanOption,
  type PaymentCategory,
  type PaymentRecord,
  type Student,
} from '../types';
import { IuranTrackerPanel } from './IuranTrackerPanel';

interface PaymentsViewProps {
  token: string;
  onViewReceipt: (payment: PaymentRecord) => void;
  onDataChanged: () => void;
}

export function PaymentsView({ token, onViewReceipt, onDataChanged }: PaymentsViewProps) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'iuran'>('list');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Iuran 12/36 month tracker state
  const [iuranStudentQuery, setIuranStudentQuery] = useState('');
  const [iuranStudentId, setIuranStudentId] = useState<number>(0);
  const [iuranStudentBills, setIuranStudentBills] = useState<PaymentRecord[]>([]);
  const [loadingIuranBills, setLoadingIuranBills] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [category, setCategory] = useState<PaymentCategory>('Iuran Bulanan');
  const [periodLabel, setPeriodLabel] = useState('Desember 2026');
  const [amount, setAmount] = useState<number>(DEFAULT_PAYMENT_AMOUNTS['Iuran Bulanan']);
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [payNow, setPayNow] = useState(true);
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Bulk bill state
  const [bulkJurusan, setBulkJurusan] = useState<string>('');
  const [bulkKelas, setBulkKelas] = useState<string>('');
  const [bulkCategory, setBulkCategory] = useState<PaymentCategory>('Ujian Kompetensi Keahlian (UKK)');
  const [bulkPeriod, setBulkPeriod] = useState('Tahun Ajaran 2026/2027');
  const [bulkAmount, setBulkAmount] = useState<number>(
    DEFAULT_PAYMENT_AMOUNTS['Ujian Kompetensi Keahlian (UKK)']
  );
  const [bulkNotes, setBulkNotes] = useState('');

  const [loadError, setLoadError] = useState('');

  async function fetchPayments() {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);
      const [payRows, studentRows] = await Promise.all([
        apiRequest<PaymentRecord[]>(`/api/payments?${params.toString()}`, { token }),
        apiRequest<Student[]>('/api/students', { token }),
      ]);
      setPayments(payRows);
      setStudents(studentRows);
      setIuranStudentId((prev) => {
        if (prev && studentRows.some((s) => s.id === prev)) return prev;
        return studentRows[0]?.id || 0;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data pembayaran.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchIuranStudentBills(targetStudentId: number) {
    if (!targetStudentId) {
      setIuranStudentBills([]);
      return;
    }
    setLoadingIuranBills(true);
    try {
      const res = await apiRequest<{ student: Student; bills: PaymentRecord[] }>(
        `/api/students/${targetStudentId}/bills`,
        { token }
      );
      setIuranStudentBills(res.bills);
    } catch {
      setIuranStudentBills([]);
    } finally {
      setLoadingIuranBills(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(fetchPayments, 150);
    return () => clearTimeout(t);
  }, [search, categoryFilter, statusFilter, token]);

  function handleCategorySelect(nextCat: PaymentCategory) {
    setCategory(nextCat);
    setAmount(DEFAULT_PAYMENT_AMOUNTS[nextCat]);
  }

  function handleBulkCategorySelect(nextCat: PaymentCategory) {
    setBulkCategory(nextCat);
    setBulkAmount(DEFAULT_PAYMENT_AMOUNTS[nextCat]);
  }

  async function handleSaveSinglePayment(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!selectedStudentId) {
      setError('Pilih siswa terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiRequest<PaymentRecord>('/api/payments', {
        method: 'POST',
        body: {
          student_id: selectedStudentId,
          category,
          period_label: periodLabel,
          amount: Number(amount),
          pay_now: payNow,
          payment_method: paymentMethod,
          paid_at: paidAt,
          notes,
        },
        token,
      });
      setShowAddModal(false);
      await fetchPayments();
      onDataChanged();
      if (created.status === 'LUNAS') {
        onViewReceipt(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pembayaran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiRequest('/api/payments/bulk-bill', {
        method: 'POST',
        body: {
          jurusan: bulkJurusan,
          kelas: bulkKelas,
          category: bulkCategory,
          period_label: bulkPeriod,
          amount: Number(bulkAmount),
          notes: bulkNotes,
        },
        token,
      });
      setShowBulkModal(false);
      await fetchPayments();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tagihan massal.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSettleBill(payment: PaymentRecord) {
    try {
      const paid = await apiRequest<PaymentRecord>(`/api/payments/${payment.id}/pay`, {
        method: 'POST',
        body: { payment_method: 'Tunai', paid_at: new Date().toISOString().slice(0, 10) },
        token,
      });
      await fetchPayments();
      onDataChanged();
      onViewReceipt(paid);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memproses pelunasan.');
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/payments/${id}`, { method: 'DELETE', token });
      await fetchPayments();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghapus data pembayaran.');
    }
  }

  const totalLunas = payments
    .filter((p) => p.status === 'LUNAS')
    .reduce((acc, p) => acc + (p.paid_amount || p.amount), 0);
  const totalTunggakan = payments
    .filter((p) => p.status === 'BELUM BAYAR')
    .reduce((acc, p) => acc + p.amount, 0);

  const filteredModalStudents = students.filter((s) => {
    if (!studentQuery.trim()) return true;
    const q = studentQuery.toLowerCase();
    return s.nama.toLowerCase().includes(q) || s.nisn.includes(q) || s.kelas.toLowerCase().includes(q);
  });

  const filteredIuranStudents = useMemo(() => {
    const q = iuranStudentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q)
    );
  }, [students, iuranStudentQuery]);

  const selectedIuranStudent = useMemo(() => {
    return (
      filteredIuranStudents.find((s) => s.id === iuranStudentId) ||
      filteredIuranStudents[0] ||
      null
    );
  }, [filteredIuranStudents, iuranStudentId]);

  useEffect(() => {
    if (viewMode === 'iuran' && selectedIuranStudent?.id) {
      fetchIuranStudentBills(selectedIuranStudent.id);
    }
  }, [viewMode, selectedIuranStudent?.id, token]);

  const bulkKelasOptions = bulkJurusan
    ? JURUSAN_KELAS_MAP[bulkJurusan as JurusanOption] || []
    : ['X ATPH', 'XI ATPH', 'XII ATPH', 'X TSM', 'XI TSM', 'XII TSM'];

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Pembayaran Sekolah & Kuitansi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Iuran Bulanan, UKK, ANBK/TKA, PKL, UAS, dan Perpisahan dengan cetak kuitansi otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowBulkModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4" />
              Buat Tagihan Massal
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setSelectedStudentId(students[0]?.id || 0);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Input Pembayaran / Tagihan
            </button>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              Daftar Transaksi & Tagihan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('iuran')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'iuran'
                  ? 'bg-[#4E6BB0] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              Cek & Bayar Iuran (12 / 36 Bulan)
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Total Pembayaran Masuk (Lunas)</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {formatRupiah(totalLunas)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Tagihan Belum Dibayar</p>
            <p className="text-lg font-bold font-mono tabular-nums text-rose-600 mt-0.5">
              {formatRupiah(totalTunggakan)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Jumlah Transaksi Ditampilkan</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {payments.length} Data
            </p>
          </div>
        </div>

        {/* Search & Filters (List mode) */}
        {viewMode === 'list' && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Nama Siswa, NISN, atau No. Kuitansi..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
              />
            </div>
            <div className="md:col-span-4">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none"
              >
                <option value="">Semua Jenis Pembayaran</option>
                {PAYMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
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
                <option value="LUNAS">Lunas</option>
                <option value="BELUM BAYAR">Belum Bayar</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Mode Content */}
      {viewMode === 'iuran' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cari Siswa (Nama / NISN / Kelas)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={iuranStudentQuery}
                    onChange={(e) => setIuranStudentQuery(e.target.value)}
                    placeholder="Ketik nama, NISN, atau kelas..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                  />
                </div>
              </div>
              <div className="md:col-span-7">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilih Siswa untuk Cek Iuran 12 / 36 Bulan
                </label>
                <select
                  value={selectedIuranStudent?.id || 0}
                  onChange={(e) => setIuranStudentId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
                >
                  {filteredIuranStudents.length === 0 ? (
                    <option value={0}>Tidak ada siswa yang cocok</option>
                  ) : (
                    filteredIuranStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} — {s.kelas} (NISN: {s.nisn}, Masuk: {s.tahun_masuk || '-'})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          {!selectedIuranStudent ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200/70">
              Pilih siswa terlebih dahulu untuk melihat daftar bulan iuran 12 / 36 bulan.
            </div>
          ) : loadingIuranBills ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200/70">
              Memuat riwayat iuran {selectedIuranStudent.nama}...
            </div>
          ) : (
            <IuranTrackerPanel
              token={token}
              student={selectedIuranStudent}
              payments={iuranStudentBills}
              onViewReceipt={onViewReceipt}
              onCompleted={async (receipt) => {
                await Promise.all([
                  fetchIuranStudentBills(selectedIuranStudent.id),
                  fetchPayments(),
                ]);
                onDataChanged();
                if (receipt) onViewReceipt(receipt);
              }}
            />
          )}
        </div>
      ) : (
      /* Table / Cards */
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data pembayaran...</div>
        ) : loadError ? (
          <div className="p-6 text-center text-sm text-rose-600">{loadError}</div>
        ) : payments.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada data pembayaran yang sesuai.</div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/60">
                    <th className="py-3.5 px-5">No. Kuitansi / Tgl</th>
                    <th className="py-3.5 px-4">Siswa</th>
                    <th className="py-3.5 px-4">Jenis Pembayaran</th>
                    <th className="py-3.5 px-4 text-right">Nominal</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {payments.map((p) => {
                    const isPaid = p.status === 'LUNAS';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-slate-900">
                            {p.receipt_no || 'Belum Terbit'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {isPaid ? formatTanggalID(p.paid_at) : 'Menunggu Pelunasan'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900">{p.student_name}</p>
                          <p className="text-xs font-mono text-slate-400">
                            {p.student_nisn} · {p.student_kelas}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-800">{p.category}</p>
                          <p className="text-xs text-slate-400">{p.period_label || p.notes || '-'}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatRupiah(p.amount)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <span
                              className={`w-2 h-2 rounded-[2px] ${isPaid ? 'bg-emerald-500' : 'bg-rose-500'}`}
                            />
                            {isPaid ? 'LUNAS' : 'BELUM BAYAR'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {isPaid ? (
                              <button
                                type="button"
                                onClick={() => onViewReceipt(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF2FA] hover:bg-[#DCE4F5] text-[#4E6BB0] text-xs font-semibold cursor-pointer"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                Kuitansi
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSettleBill(p)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                Bayar & Cetak
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
                              aria-label="Hapus data pembayaran"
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

            <div className="lg:hidden divide-y divide-slate-100">
              {payments.map((p) => {
                const isPaid = p.status === 'LUNAS';
                return (
                  <div key={p.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{p.student_name}</p>
                        <p className="text-xs text-slate-500">
                          {p.student_kelas} · {p.category}
                        </p>
                        {p.period_label && <p className="text-[11px] text-slate-400">{p.period_label}</p>}
                      </div>
                      <span className="text-xs font-semibold text-slate-700 shrink-0">
                        {isPaid ? 'LUNAS' : 'BELUM BAYAR'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                        {formatRupiah(p.amount)}
                      </span>
                      {isPaid ? (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(p)}
                          className="px-3 py-1.5 rounded-lg bg-[#EEF2FA] text-[#4E6BB0] text-xs font-semibold cursor-pointer"
                        >
                          Cetak Kuitansi
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSettleBill(p)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Bayar Sekarang
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      )}

      {/* Add Single Payment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">Input Pembayaran / Tagihan Siswa</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSinglePayment} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cari & Pilih Siswa *</label>
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Ketik nama atau NISN siswa..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm mb-2 focus:outline-none"
                />
                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                >
                  <option value={0}>-- Pilih Siswa --</option>
                  {filteredModalStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama} ({s.nisn} - {s.kelas})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Pembayaran *</label>
                  <select
                    value={category}
                    onChange={(e) => handleCategorySelect(e.target.value as PaymentCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    {PAYMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Periode / Keterangan</label>
                  <input
                    type="text"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    placeholder="Contoh: Desember 2026"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Transaksi</label>
                  <select
                    value={payNow ? 'LUNAS' : 'BELUM'}
                    onChange={(e) => setPayNow(e.target.value === 'LUNAS')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="LUNAS">Bayar Sekarang (Terbit Kuitansi)</option>
                    <option value="BELUM">Catat sebagai Tagihan Belum Bayar</option>
                  </select>
                </div>
              </div>

              {payNow && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                    >
                      <option value="Tunai">Tunai</option>
                      <option value="Transfer Bank">Transfer Bank</option>
                      <option value="QRIS">QRIS</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Bayar</label>
                    <input
                      type="date"
                      value={paidAt}
                      onChange={(e) => setPaidAt(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Tambahan</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Opsional"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : payNow ? 'Simpan & Cetak Kuitansi' : 'Simpan Tagihan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Bill Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">Buat Tagihan Massal Siswa Aktif</h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBulkSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Jurusan</label>
                  <select
                    value={bulkJurusan}
                    onChange={(e) => {
                      setBulkJurusan(e.target.value);
                      setBulkKelas('');
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="">Semua Jurusan</option>
                    <option value="Agribisnis Tanaman Pangan dan Hortikultura (ATPH)">ATPH</option>
                    <option value="Teknik Sepeda Motor (TSM)">TSM</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Target Kelas</label>
                  <select
                    value={bulkKelas}
                    onChange={(e) => setBulkKelas(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="">Semua Kelas</option>
                    {bulkKelasOptions.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Tagihan *</label>
                <select
                  value={bulkCategory}
                  onChange={(e) => handleBulkCategorySelect(e.target.value as PaymentCategory)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                >
                  {PAYMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Periode / Keterangan</label>
                  <input
                    type="text"
                    value={bulkPeriod}
                    onChange={(e) => setBulkPeriod(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={bulkAmount}
                    onChange={(e) => setBulkAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={bulkNotes}
                  onChange={(e) => setBulkNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Memproses...' : 'Terbitkan Tagihan Massal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
