import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Check,
  FileText,
  FolderKanban,
  Plus,
  Receipt,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { formatRupiah, formatTanggalID } from '../lib/api';
import type { PaymentRecord, Reminder, UserAccount } from '../types';

export type ActiveTab =
  | 'dashboard'
  | 'students'
  | 'payments'
  | 'teachers'
  | 'letters'
  | 'mail-logs'
  | 'reports'
  | 'kop-surat'
  | 'accounts';

interface DashboardStats {
  totalStudents: number;
  atphCount: number;
  tsmCount: number;
  activeTeachers: number;
  totalPaid: number;
  totalUnpaid: number;
  unpaidCount: number;
  mailInCount: number;
  mailOutCount: number;
}

interface DashboardViewProps {
  user: UserAccount;
  stats: DashboardStats | null;
  recentPayments: PaymentRecord[];
  reminders: Reminder[];
  loading: boolean;
  onNavigate: (tab: ActiveTab, filter?: string) => void;
  onViewReceipt: (payment: PaymentRecord) => void;
  onPayNow: (payment: PaymentRecord) => void;
  onAddReminder: (title: string, dateStr: string, category: string) => Promise<void>;
  onToggleReminder: (id: number) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function DashboardView({
  user,
  stats,
  recentPayments,
  reminders,
  loading,
  onNavigate,
  onViewReceipt,
  onPayNow,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}: DashboardViewProps) {
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [showReminderForm, setShowReminderForm] = useState(false);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(calYear, calMonth, 1);
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const prevMonthDays = new Date(calYear, calMonth, 0).getDate();

    const cells: { day: number; currentMonth: boolean; dateKey: string }[] = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      cells.push({ day: d, currentMonth: false, dateKey: `prev-${d}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(calMonth + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      cells.push({ day: d, currentMonth: true, dateKey: `${calYear}-${m}-${dayStr}` });
    }
    while (cells.length % 7 !== 0) {
      const d = cells.length - (startOffset + daysInMonth) + 1;
      cells.push({ day: d, currentMonth: false, dateKey: `next-${d}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const reminderDateSet = useMemo(() => {
    return new Set(reminders.filter((r) => !r.is_done).map((r) => r.date_str));
  }, [reminders]);

  function prevMonth() {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!newReminderTitle.trim()) return;
    const m = String(calMonth + 1).padStart(2, '0');
    const d = String(selectedDay).padStart(2, '0');
    await onAddReminder(newReminderTitle.trim(), `${calYear}-${m}-${d}`, 'Administrasi');
    setNewReminderTitle('');
    setShowReminderForm(false);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Center Content Area */}
      <div className="xl:col-span-8 space-y-6 min-w-0">
        {/* Welcome Banner matching reference mockup */}
        <section className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug [text-wrap:balance]">
              Selamat datang kembali, {user.full_name}!
            </h2>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed max-w-lg">
              Kelola administrasi SMK YABOS — Yayasan Alfarizi Boarding School. Pantau data induk siswa, tagihan pembayaran, surat menyurat, dan arsip sekolah secara terpadu.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="px-5 py-2.5 rounded-full bg-[#6A81BE] hover:bg-[#576EAE] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Catat Pembayaran
              </button>
              <button
                type="button"
                onClick={() => onNavigate('letters')}
                className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Buat Surat Keluar
              </button>
            </div>
          </div>

          {/* Clean custom isometric SVG illustration */}
          <div className="w-40 sm:w-48 shrink-0 hidden sm:block" aria-hidden="true">
            <svg viewBox="0 0 220 170" fill="none" className="w-full h-auto">
              <ellipse cx="110" cy="148" rx="82" ry="14" fill="#EEF2FA" />
              {/* Bottom Blue Book */}
              <path d="M35 110 L118 72 L185 104 L102 142 Z" fill="#3F51B5" />
              <path d="M35 110 L102 142 L102 155 L35 123 Z" fill="#2D3B8E" />
              <path d="M102 142 L185 104 L185 117 L102 155 Z" fill="#E2E8F0" />
              {/* Middle Coral Ledger */}
              <path d="M46 86 L124 50 L184 78 L106 114 Z" fill="#F27D84" />
              <path d="M46 86 L106 114 L106 125 L46 97 Z" fill="#D45F67" />
              <path d="M106 114 L184 78 L184 89 L106 125 Z" fill="#F8FAFC" />
              {/* Top Document Card */}
              <path d="M72 48 L142 16 L192 40 L122 72 Z" fill="#CBD5F5" />
              <path d="M78 48 L140 20 L184 41 L122 69 Z" fill="#FFFFFF" />
              <circle cx="105" cy="44" r="3" fill="#6A81BE" />
              <rect x="114" y="38" width="28" height="3" rx="1.5" transform="rotate(-24 114 38)" fill="#94A3B8" />
              <circle cx="118" cy="51" r="3" fill="#F27D84" />
              <rect x="127" y="45" width="28" height="3" rx="1.5" transform="rotate(-24 127 45)" fill="#94A3B8" />
            </svg>
          </div>
        </section>

        {/* 3 Gradient Cards matching "Classes" row in reference */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-base font-bold text-slate-900">Ringkasan Unit & Program</h3>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Lihat Semua <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1: ATPH */}
            <button
              type="button"
              onClick={() => onNavigate('students', 'ATPH')}
              className="text-left rounded-2xl p-5 text-white bg-gradient-to-br from-[#476BB3] to-[#6886C4] shadow-[0_10px_24px_-10px_rgba(71,107,179,0.55)] hover:translate-y-[-2px] transition-transform cursor-pointer"
            >
              <p className="text-sm font-bold leading-snug">Jurusan ATPH</p>
              <p className="text-xs text-blue-100/90 mt-0.5 truncate">Agribisnis Tanaman Pangan</p>

              <div className="mt-4 flex items-center gap-2">
                <div className="flex -space-x-2">
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">X</span>
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">XI</span>
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">XII</span>
                </div>
                <span className="text-xs font-semibold bg-white/20 px-2 py-0.5 rounded-full tabular-nums">
                  {loading ? '...' : `${stats?.atphCount ?? 0} Siswa`}
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-white/15 space-y-1 text-xs text-blue-50">
                <p className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 opacity-85" />
                  <span>Kelas X, XI, XII ATPH</span>
                </p>
                <p className="flex items-center gap-1.5 truncate">
                  <FolderKanban className="w-3.5 h-3.5 opacity-85" />
                  <span>Guru Aktif: {stats?.activeTeachers ?? 0} Pendidik</span>
                </p>
              </div>
            </button>

            {/* Card 2: TSM */}
            <button
              type="button"
              onClick={() => onNavigate('students', 'TSM')}
              className="text-left rounded-2xl p-5 text-white bg-gradient-to-br from-[#6278BD] to-[#9090CB] shadow-[0_10px_24px_-10px_rgba(98,120,189,0.5)] hover:translate-y-[-2px] transition-transform cursor-pointer"
            >
              <p className="text-sm font-bold leading-snug">Jurusan TSM</p>
              <p className="text-xs text-indigo-100/90 mt-0.5 truncate">Teknik Sepeda Motor</p>

              <div className="mt-4 flex items-center gap-2">
                <div className="flex -space-x-2">
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">X</span>
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">XI</span>
                  <span className="w-7 h-7 rounded-full bg-white/25 border border-white/60 flex items-center justify-center text-[11px] font-bold">XII</span>
                </div>
                <span className="text-xs font-semibold bg-white/20 px-2 py-0.5 rounded-full tabular-nums">
                  {loading ? '...' : `${stats?.tsmCount ?? 0} Siswa`}
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-white/15 space-y-1 text-xs text-indigo-50">
                <p className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 opacity-85" />
                  <span>Kelas X, XI, XII TSM</span>
                </p>
                <p className="flex items-center gap-1.5 truncate">
                  <FileText className="w-3.5 h-3.5 opacity-85" />
                  <span>Surat: {stats?.mailInCount ?? 0} Masuk / {stats?.mailOutCount ?? 0} Keluar</span>
                </p>
              </div>
            </button>

            {/* Card 3: Keuangan & Tagihan */}
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-left rounded-2xl p-5 text-white bg-gradient-to-br from-[#A680B5] to-[#ED8889] shadow-[0_10px_24px_-10px_rgba(237,136,137,0.55)] hover:translate-y-[-2px] transition-transform cursor-pointer"
            >
              <p className="text-sm font-bold leading-snug">Keuangan & Tagihan</p>
              <p className="text-xs text-rose-50/90 mt-0.5 truncate">SPP, UKK, ANBK, PKL, UAS</p>

              <div className="mt-4 flex items-center gap-2">
                <span className="text-base font-bold font-mono tabular-nums">
                  {loading ? '...' : formatRupiah(stats?.totalPaid ?? 0)}
                </span>
              </div>

              <div className="mt-4 pt-3 border-t border-white/15 space-y-1 text-xs text-rose-50">
                <p className="flex items-center gap-1.5 tabular-nums">
                  <Wallet className="w-3.5 h-3.5 opacity-85" />
                  <span>Tunggakan: {stats?.unpaidCount ?? 0} Tagihan</span>
                </p>
                <p className="flex items-center gap-1.5 font-mono tabular-nums truncate">
                  <Receipt className="w-3.5 h-3.5 opacity-85" />
                  <span>{formatRupiah(stats?.totalUnpaid ?? 0)}</span>
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Recent Payments & Bills Table matching "Lessons" table in reference */}
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-base font-bold text-slate-900">Transaksi & Tagihan Terbaru</h3>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Lihat Semua <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
            {recentPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada transaksi pembayaran atau tagihan siswa.
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                        <th className="py-3.5 px-5">Kelas</th>
                        <th className="py-3.5 px-4">Nama Siswa</th>
                        <th className="py-3.5 px-4">Pembayaran</th>
                        <th className="py-3.5 px-4 text-right">Nominal</th>
                        <th className="py-3.5 px-4">Kuitansi</th>
                        <th className="py-3.5 px-5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {recentPayments.map((p) => {
                        const isPaid = p.status === 'LUNAS';
                        return (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-5 font-semibold text-slate-800 whitespace-nowrap">
                              {p.student_kelas}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-medium text-slate-900">{p.student_name}</p>
                              <p className="text-xs font-mono text-slate-400">{p.student_nisn}</p>
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              <p className="font-medium">{p.category}</p>
                              {p.period_label && <p className="text-xs text-slate-400">{p.period_label}</p>}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {formatRupiah(p.amount)}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {isPaid ? (
                                <button
                                  type="button"
                                  onClick={() => onViewReceipt(p)}
                                  className="text-xs font-semibold text-[#4E6BB0] hover:underline cursor-pointer"
                                >
                                  Lihat Kuitansi
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onPayNow(p)}
                                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                                >
                                  Bayar Sekarang
                                </button>
                              )}
                            </td>
                            <td className="py-3.5 px-5 whitespace-nowrap">
                              <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                                <span
                                  className={`w-2 h-2 rounded-[2px] ${
                                    isPaid ? 'bg-[#6A81BE]' : 'bg-[#EE8688]'
                                  }`}
                                />
                                {isPaid ? 'Lunas' : 'Menunggu'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card list */}
                <div className="md:hidden divide-y divide-slate-100">
                  {recentPayments.map((p) => {
                    const isPaid = p.status === 'LUNAS';
                    return (
                      <div key={p.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900 text-sm">{p.student_name}</p>
                            <p className="text-xs text-slate-500">
                              {p.student_kelas} · {p.category}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 shrink-0">
                            <span className={`w-2 h-2 rounded-[2px] ${isPaid ? 'bg-[#6A81BE]' : 'bg-[#EE8688]'}`} />
                            {isPaid ? 'Lunas' : 'Menunggu'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatRupiah(p.amount)}
                          </span>
                          {isPaid ? (
                            <button
                              type="button"
                              onClick={() => onViewReceipt(p)}
                              className="text-xs font-semibold text-[#4E6BB0] cursor-pointer"
                            >
                              Lihat Kuitansi
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onPayNow(p)}
                              className="text-xs font-semibold text-rose-600 cursor-pointer"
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
        </section>
      </div>

      {/* Right Profile, Calendar & Reminders Column matching reference */}
      <aside className="xl:col-span-4 bg-white rounded-2xl p-6 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] space-y-6">
        {/* User Profile Card */}
        <div className="text-center pb-5 border-b border-slate-100">
          <div className="w-20 h-20 rounded-full mx-auto overflow-hidden bg-[#EEF2FA] border-2 border-[#D6E0F5] flex items-center justify-center">
            {user.photo ? (
              <img src={user.photo} alt={user.full_name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-2xl font-bold text-[#4E6BB0]">
                {user.full_name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900">{user.full_name}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{user.role}</p>
          {user.role === 'Administrator' && (
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="mt-3.5 px-5 py-1.5 rounded-full bg-[#6A81BE] hover:bg-[#576EAE] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Kelola Profil
            </button>
          )}
        </div>

        {/* Monthly Calendar */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Bulan sebelumnya"
              className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <p className="text-sm font-bold text-slate-900">
              {MONTH_NAMES[calMonth]} {calYear}
            </p>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Bulan berikutnya"
              className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1.5">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {calendarCells.map((cell) => {
              const isSelected = cell.currentMonth && cell.day === selectedDay;
              const isToday =
                cell.currentMonth &&
                calYear === now.getFullYear() &&
                calMonth === now.getMonth() &&
                cell.day === now.getDate();
              const hasEvent = cell.currentMonth && reminderDateSet.has(cell.dateKey);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  disabled={!cell.currentMonth}
                  onClick={() => cell.currentMonth && setSelectedDay(cell.day)}
                  className={`relative w-8 h-8 mx-auto rounded-lg flex items-center justify-center font-medium tabular-nums transition-colors ${
                    !cell.currentMonth
                      ? 'text-slate-300 cursor-default'
                      : isSelected
                        ? 'bg-[#6A81BE] text-white font-semibold cursor-pointer'
                        : isToday
                          ? 'bg-[#EE8688] text-white font-semibold cursor-pointer'
                          : hasEvent
                            ? 'bg-[#EEF2FA] text-[#4E6BB0] font-semibold cursor-pointer'
                            : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reminders & School Agenda */}
        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-bold text-slate-900">Agenda & Pengingat</h4>
            <button
              type="button"
              onClick={() => setShowReminderForm((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4E6BB0] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>

          {showReminderForm && (
            <form onSubmit={handleSaveReminder} className="mb-3 space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <input
                type="text"
                required
                value={newReminderTitle}
                onChange={(e) => setNewReminderTitle(e.target.value)}
                placeholder={`Agenda tgl ${selectedDay} ${MONTH_NAMES[calMonth]}...`}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReminderForm(false)}
                  className="px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg bg-[#6A81BE] text-white text-xs font-semibold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {reminders.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada pengingat agenda.</p>
            ) : (
              reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() => onToggleReminder(rem.id)}
                    aria-label="Tandai agenda selesai"
                    className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      rem.is_done
                        ? 'bg-[#6A81BE] border-[#6A81BE] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-[#6A81BE]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs font-semibold leading-snug ${
                        rem.is_done ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {rem.title}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{formatTanggalID(rem.date_str)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(rem.id)}
                    aria-label="Hapus agenda"
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
