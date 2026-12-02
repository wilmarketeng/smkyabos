import React, { useEffect, useState } from 'react';
import {
  Archive,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Home,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { AccountsView } from './components/AccountsView';
import { DashboardView, type ActiveTab } from './components/DashboardView';
import { KopSuratSettingsView } from './components/KopSuratSettingsView';
import { LettersView } from './components/LettersView';
import { LoginPortal } from './components/LoginPortal';
import { MailLogsView } from './components/MailLogsView';
import { PaymentsView } from './components/PaymentsView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsView } from './components/ReportsView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { apiRequest, setUnauthorizedHandler } from './lib/api';
import type { PaymentRecord, Reminder, SchoolSettings, UserAccount } from './types';

interface DashboardPayload {
  stats: {
    totalStudents: number;
    atphCount: number;
    tsmCount: number;
    activeTeachers: number;
    totalPaid: number;
    totalUnpaid: number;
    unpaidCount: number;
    mailInCount: number;
    mailOutCount: number;
  };
  recentPayments: PaymentRecord[];
  reminders: Reminder[];
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
  { id: 'dashboard', label: 'Beranda', icon: Home },
  { id: 'students', label: 'Data Induk Siswa', icon: GraduationCap },
  { id: 'payments', label: 'Pembayaran & Kuitansi', icon: CreditCard },
  { id: 'teachers', label: 'Data Guru', icon: Users },
  { id: 'letters', label: 'Surat Menyurat', icon: FileText },
  { id: 'mail-logs', label: 'Surat Masuk & Keluar', icon: Mail },
  { id: 'reports', label: 'Laporan & Arsip', icon: Archive },
  { id: 'kop-surat', label: 'Kop Surat & Logo', icon: Settings },
  { id: 'accounts', label: 'Manajemen Akun', icon: UserCog, adminOnly: true },
];

export default function App() {
  const [bootLoading, setBootLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [tabFilter, setTabFilter] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const [dashboardData, setDashboardData] = useState<DashboardPayload | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PaymentRecord | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
      setDashboardData(null);
      setActiveReceipt(null);
      setSessionNotice('Sesi berakhir atau server baru dimulai ulang. Silakan login kembali.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    async function init() {
      try {
        const [authStatus, settings] = await Promise.all([
          apiRequest<{ needsBootstrap: boolean }>('/api/auth/status'),
          apiRequest<SchoolSettings>('/api/school-settings'),
        ]);
        setNeedsBootstrap(authStatus.needsBootstrap);
        setSchoolSettings(settings);
      } catch {
        // ignore transient boot error
      } finally {
        setBootLoading(false);
      }
    }
    init();
  }, []);

  async function fetchDashboard(authToken: string) {
    setDashboardLoading(true);
    try {
      const data = await apiRequest<DashboardPayload>('/api/dashboard', { token: authToken });
      setDashboardData(data);
    } catch {
      // 401 handled globally by unauthorizedHandler
    } finally {
      setDashboardLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      fetchDashboard(token);
    }
  }, [token]);

  function handleLoginSuccess(newToken: string, loggedUser: UserAccount) {
    setSessionNotice('');
    setToken(newToken);
    setUser(loggedUser);
    setNeedsBootstrap(false);
    setActiveTab('dashboard');
  }

  function handleLogout() {
    setSessionNotice('');
    setToken(null);
    setUser(null);
    setDashboardData(null);
    setActiveReceipt(null);
  }

  function handleNavigate(tab: ActiveTab, filter = '') {
    if (tab === 'accounts' && user?.role !== 'Administrator') {
      setActiveTab('dashboard');
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    setTabFilter(filter);
    setMobileMenuOpen(false);
  }

  async function handleDashboardPayNow(payment: PaymentRecord) {
    if (!token) return;
    try {
      const paid = await apiRequest<PaymentRecord>(`/api/payments/${payment.id}/pay`, {
        method: 'POST',
        body: { payment_method: 'Tunai', paid_at: new Date().toISOString().slice(0, 10) },
        token,
      });
      setActiveReceipt(paid);
      await fetchDashboard(token);
    } catch {
      // 401 handled globally by unauthorizedHandler
    }
  }

  async function handleAddReminder(title: string, dateStr: string, category: string) {
    if (!token) return;
    try {
      await apiRequest('/api/reminders', {
        method: 'POST',
        body: { title, date_str: dateStr, category },
        token,
      });
      await fetchDashboard(token);
    } catch {
      // 401 handled globally by unauthorizedHandler
    }
  }

  async function handleToggleReminder(id: number) {
    if (!token) return;
    try {
      await apiRequest(`/api/reminders/${id}`, { method: 'PATCH', body: {}, token });
      await fetchDashboard(token);
    } catch {
      // 401 handled globally by unauthorizedHandler
    }
  }

  async function handleDeleteReminder(id: number) {
    if (!token) return;
    try {
      await apiRequest(`/api/reminders/${id}`, { method: 'DELETE', token });
      await fetchDashboard(token);
    } catch {
      // 401 handled globally by unauthorizedHandler
    }
  }

  function handleGlobalSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    setActiveTab('students');
  }

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-[#EEF1F7] flex items-center justify-center p-6">
        <div className="bg-white px-6 py-4 rounded-2xl border border-slate-200 text-sm font-medium text-slate-600 shadow-sm">
          Memuat Portal Administrasi SMK YABOS...
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <LoginPortal
        needsBootstrap={needsBootstrap}
        schoolSettings={schoolSettings}
        notice={sessionNotice}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  const logoUrl = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'Administrator');

  return (
    <div className="min-h-screen w-full bg-[#F3F5F9]">
      <div className={`w-full min-h-screen bg-[#F3F5F9] flex flex-col lg:flex-row ${activeReceipt ? 'no-print' : ''}`}>
        {/* Mobile Top Bar (Compact < 15% height) */}
        <header className="lg:hidden bg-white border-b border-slate-200/80 px-4 py-3 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={logoUrl}
              alt="Logo SMK YABOS"
              referrerPolicy="no-referrer"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="text-sm font-bold text-slate-900 truncate">
              {schoolSettings?.school_name || 'SMK YABOS'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex no-print">
            <div
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col justify-between p-5 shadow-xl z-10 overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-5 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={logoUrl}
                      alt="Logo SMK YABOS"
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 object-contain"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 leading-tight">
                        {schoolSettings?.school_name || 'SMK YABOS'}
                      </p>
                      <p className="text-[11px] text-slate-400">Tata Usaha Sekolah</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="mt-4 space-y-1">
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#EEF2FA] text-[#4566AD] font-semibold'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4566AD]' : 'text-slate-400'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-4 border-t border-slate-100 mt-4">
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="w-9 h-9 rounded-full bg-[#EEF2FA] flex items-center justify-center text-xs font-bold text-[#4566AD]">
                    {user.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{user.full_name}</p>
                    <p className="text-[11px] text-slate-500">{user.role}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2 px-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar dari Sistem
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Desktop Left Sidebar matching reference */}
        <aside className="hidden lg:flex w-64 bg-white border-r border-slate-200/70 flex-col justify-between p-5 shrink-0 no-print">
          <div>
            {/* School Brand Header */}
            <div className="flex items-center gap-3 px-2 pb-6">
              <div className="w-10 h-10 rounded-xl bg-[#F4F6FB] border border-slate-200/70 p-1 flex items-center justify-center shrink-0">
                <img
                  src={logoUrl}
                  alt="Logo SMK YABOS"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900 tracking-tight truncate">
                  {schoolSettings?.school_name || 'SMK YABOS'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">Al-Farizi Boarding School</p>
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#EEF2FA] text-[#3E5C9E] font-bold'
                        : 'text-slate-500 font-medium hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4566AD]' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Info Card matching "Need help?" card in reference */}
          <div className="mt-6 rounded-2xl bg-[#F6F8FC] border border-slate-200/70 p-4 text-center">
            <div className="w-10 h-10 rounded-xl bg-[#E8EEF9] text-[#4E6BB0] mx-auto flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-900 mt-2.5">Pusat Cetak & Kop</p>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              Sesuaikan kop surat resmi & logo sekolah sebelum mencetak dokumen.
            </p>
            <button
              type="button"
              onClick={() => handleNavigate('kop-surat')}
              className="mt-3 w-full py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#4E6BB0] hover:bg-slate-50 cursor-pointer"
            >
              Atur Kop Surat
            </button>
          </div>
        </aside>

        {/* Main Workspace Stage */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 flex flex-col gap-6">
          {/* Top Search & Date Bar matching reference */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
            <form onSubmit={handleGlobalSearchSubmit} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari cepat siswa, NISN, atau menu..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200/80 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/25"
              />
            </form>

            <div className="hidden lg:flex items-center gap-4 shrink-0">
              <span className="text-xs font-medium text-slate-500">{todayFormatted}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
                Keluar
              </button>
            </div>
          </div>

          {/* Active Route Viewport */}
          <div className="flex-1 min-w-0">
            {activeTab === 'dashboard' && (
              <DashboardView
                user={user}
                stats={dashboardData?.stats || null}
                recentPayments={dashboardData?.recentPayments || []}
                reminders={dashboardData?.reminders || []}
                loading={dashboardLoading}
                onNavigate={handleNavigate}
                onViewReceipt={(p) => setActiveReceipt(p)}
                onPayNow={handleDashboardPayNow}
                onAddReminder={handleAddReminder}
                onToggleReminder={handleToggleReminder}
                onDeleteReminder={handleDeleteReminder}
              />
            )}

            {activeTab === 'students' && (
              <StudentsView
                token={token}
                schoolSettings={schoolSettings}
                initialFilter={tabFilter}
                initialSearch={globalSearch}
                onPaymentCompleted={(receipt) => setActiveReceipt(receipt)}
                onSettingsUpdated={(next) => setSchoolSettings(next)}
                onDataChanged={() => fetchDashboard(token)}
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsView
                token={token}
                onViewReceipt={(receipt) => setActiveReceipt(receipt)}
                onDataChanged={() => fetchDashboard(token)}
              />
            )}

            {activeTab === 'teachers' && (
              <TeachersView token={token} onDataChanged={() => fetchDashboard(token)} />
            )}

            {activeTab === 'letters' && (
              <LettersView
                token={token}
                schoolSettings={schoolSettings}
                onDataChanged={() => fetchDashboard(token)}
              />
            )}

            {activeTab === 'mail-logs' && (
              <MailLogsView token={token} onDataChanged={() => fetchDashboard(token)} />
            )}

            {activeTab === 'reports' && (
              <ReportsView token={token} schoolSettings={schoolSettings} />
            )}

            {activeTab === 'kop-surat' && (
              <KopSuratSettingsView
                token={token}
                settings={schoolSettings}
                onUpdated={(next) => setSchoolSettings(next)}
              />
            )}

            {activeTab === 'accounts' && user.role === 'Administrator' && (
              <AccountsView
                token={token}
                currentUser={user}
                onProfileUpdated={(updated) => setUser(updated)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Global Kuitansi Modal */}
      <ReceiptModal
        payment={activeReceipt}
        schoolSettings={schoolSettings}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
