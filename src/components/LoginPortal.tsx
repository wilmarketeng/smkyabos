import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SchoolSettings, UserAccount } from '../types';

interface LoginPortalProps {
  needsBootstrap: boolean;
  schoolSettings: SchoolSettings | null;
  notice?: string;
  onSuccess: (token: string, user: UserAccount) => void;
}

export function LoginPortal({ needsBootstrap, schoolSettings, notice = '', onSuccess }: LoginPortalProps) {
  const [username, setUsername] = useState(needsBootstrap ? 'admin' : '');
  const [fullName, setFullName] = useState(needsBootstrap ? 'Administrator SMK YABOS' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(notice);

  useEffect(() => {
    if (notice) {
      setError(notice);
    }
  }, [notice]);

  const logoUrl = schoolSettings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';
  const schoolName = schoolSettings?.school_name || 'SMK YABOS';
  const yayasanName = schoolSettings?.yayasan_name || 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (needsBootstrap) {
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      if (password.length < 6) {
        setError('Kata sandi minimal 6 karakter.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = needsBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
      const payload = needsBootstrap
        ? { username, full_name: fullName, password }
        : { username, password };
      const data = await apiRequest<{ token: string; user: UserAccount }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      onSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EEF1F7] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-[0_24px_60px_-20px_rgba(30,41,59,0.14)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-slate-200/70">
        {/* Left Brand Panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#4566AD] via-[#5A78BE] to-[#7B8EC9] text-white p-7 sm:p-9 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white/95 p-1.5 flex items-center justify-center shadow-sm shrink-0">
                <img
                  src={logoUrl}
                  alt="Logo SMK YABOS"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight leading-snug">{schoolName}</h1>
                <p className="text-xs text-blue-100 leading-snug">{yayasanName}</p>
              </div>
            </div>

            <div className="mt-8 sm:mt-12">
              <p className="text-xs font-medium text-blue-100/90">Portal Resmi Tata Usaha</p>
              <h2 className="text-2xl sm:text-3xl font-bold mt-2 leading-tight [text-wrap:balance]">
                Sistem Administrasi Sekolah Terpadu
              </h2>
              <p className="text-sm text-blue-100/90 mt-3 leading-relaxed">
                Kelola data induk siswa ATPH & TSM, pembayaran dan kuitansi resmi, data guru, surat menyurat otomatis, hingga laporan arsip sekolah dalam satu portal.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 text-xs text-blue-100 space-y-1">
            <p className="font-medium text-white">NPSN: {schoolSettings?.npsn || '70005494'}</p>
            <p className="opacity-90 leading-relaxed">
              {schoolSettings?.address || 'Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin'}
            </p>
          </div>
        </div>

        {/* Right Login / Bootstrap Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto">
            {needsBootstrap ? (
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4566AD] mb-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Aktivasi Sistem Pertama Kali</span>
                </div>
                <h3 className="text-2xl font-bold text-slate-900">Buat Akun Administrator</h3>
                <p className="text-sm text-slate-500 mt-1">
                  Belum ada akun terdaftar di database. Daftarkan ID & kata sandi administrator utama untuk mulai menggunakan sistem.
                </p>
              </div>
            ) : (
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-slate-900">Masuk Portal Administrasi</h3>
                <p className="text-sm text-slate-500 mt-1">
                  Silakan masuk menggunakan ID Pengguna dan Kata Sandi yang terdaftar di database sekolah.
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="login-username">
                  ID Pengguna
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: admin atau tu_yabos"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A78BE]/30 focus:border-[#5A78BE]"
                  />
                </div>
              </div>

              {needsBootstrap && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="login-fullname">
                    Nama Lengkap
                  </label>
                  <input
                    id="login-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama Administrator / Kepala TU"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A78BE]/30 focus:border-[#5A78BE]"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="login-password">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A78BE]/30 focus:border-[#5A78BE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsBootstrap && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="login-confirm">
                    Ulangi Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5A78BE]/30 focus:border-[#5A78BE]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3 px-5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? 'Memproses...'
                  : needsBootstrap
                    ? 'Simpan Akun & Masuk Sistem'
                    : 'Masuk ke Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
