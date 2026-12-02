import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Edit2, FileSpreadsheet, Plus, Trash2, Upload, X } from 'lucide-react';
import { apiRequest, formatTanggalID, isAppsScriptRuntime, resizeImageFile } from '../lib/api';
import type { UserAccount, UserRole } from '../types';

interface AccountsViewProps {
  token: string;
  currentUser: UserAccount;
  onProfileUpdated: (user: UserAccount) => void;
}

const ROLES: UserRole[] = ['Administrator', 'Kepala Sekolah', 'Tata Usaha', 'Bendahara'];

export function AccountsView({ token, currentUser, onProfileUpdated }: AccountsViewProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('Tata Usaha');
  const [status, setStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');
  const [password, setPassword] = useState('');
  const [photo, setPhoto] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = currentUser.role === 'Administrator';
  const showGasExporter = isAdmin && !isAppsScriptRuntime();

  const [loadError, setLoadError] = useState('');
  const [gasLoading, setGasLoading] = useState(false);
  const [gasError, setGasError] = useState('');
  const [gasFiles, setGasFiles] = useState<{ name: string; content: string }[] | null>(null);
  const [copiedFile, setCopiedFile] = useState<string>('');

  async function fetchUsers() {
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiRequest<UserAccount[]>('/api/users', { token });
      setUsers(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat daftar akun.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchUsers();
  }, [token]);

  function openAdd() {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setRole('Tata Usaha');
    setStatus('Aktif');
    setPassword('');
    setPhoto('');
    setError('');
    setShowModal(true);
  }

  function openEdit(u: UserAccount) {
    setEditingUser(u);
    setUsername(u.username);
    setFullName(u.full_name);
    setRole(u.role);
    setStatus(u.status);
    setPassword('');
    setPhoto(u.photo);
    setError('');
    setShowModal(true);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 360);
      setPhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca foto.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingUser) {
        const updated = await apiRequest<UserAccount>(`/api/users/${editingUser.id}`, {
          method: 'PUT',
          body: {
            full_name: fullName,
            role,
            status,
            photo,
            password: password.trim() ? password : '',
          },
          token,
        });
        if (updated.id === currentUser.id) {
          onProfileUpdated(updated);
        }
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          body: {
            username,
            full_name: fullName,
            role,
            status,
            password,
            photo,
          },
          token,
        });
      }
      setShowModal(false);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/users/${id}`, { method: 'DELETE', token });
      await fetchUsers();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghapus akun.');
    }
  }

  async function loadGasBundle() {
    setGasLoading(true);
    setGasError('');
    try {
      const res = await apiRequest<{ files: { name: string; content: string }[] }>('/api/export/gas-files', {
        token,
      });
      setGasFiles(res.files);
    } catch (err) {
      setGasError(err instanceof Error ? err.message : 'Gagal memuat paket Apps Script.');
    } finally {
      setGasLoading(false);
    }
  }

  function downloadTextFile(name: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function copyFileContent(name: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedFile(name);
      setTimeout(() => setCopiedFile(''), 2000);
    } catch {
      downloadTextFile(name, content);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Manajemen Akun Pengguna</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola ID login, kata sandi terenkripsi di database, peran staf sekolah, dan foto profil.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Akun Baru
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar akun...</div>
        ) : loadError ? (
          <div className="p-6 text-center text-sm text-rose-600">{loadError}</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => {
              const canEdit = isAdmin || u.id === currentUser.id;
              return (
                <div
                  key={u.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-[#EEF2FA] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {u.photo ? (
                        <img src={u.photo} alt={u.full_name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold text-[#4E6BB0]">
                          {u.full_name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {u.full_name}{' '}
                        {u.id === currentUser.id && (
                          <span className="text-xs font-semibold text-[#4E6BB0]">(Anda)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        ID: {u.username} · {u.role} · Dibuat {formatTanggalID(u.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <span
                        className={`w-2 h-2 rounded-[2px] ${
                          u.status === 'Aktif' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                      />
                      {u.status}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    )}
                    {isAdmin && u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleDelete(u.id)}
                        aria-label="Hapus akun"
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showGasExporter && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Paket Google Apps Script + Database Google Sheets
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Siap deploy di akun Google/email mana saja (Ekstensi → Apps Script pada Google Sheets).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadGasBundle}
              disabled={gasLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {gasLoading ? 'Menyiapkan...' : gasFiles ? 'Muat Ulang Paket' : 'Siapkan File Apps Script'}
            </button>
          </div>

          {gasError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{gasError}</div>
          )}

          {gasFiles && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {gasFiles.map((file) => (
                  <div
                    key={file.name}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold font-mono text-slate-900 truncate">{file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {(file.content.length / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyFileContent(file.name, file.content)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {copiedFile === file.name ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Disalin
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadTextFile(file.name, file.content)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Langkah singkat: Buat Google Sheets baru → menu <b>Ekstensi → Apps Script</b> → salin isi{' '}
                <code className="font-mono text-slate-700">Code.gs</code>, buat file HTML bernama{' '}
                <code className="font-mono text-slate-700">index</code> dan salin isi{' '}
                <code className="font-mono text-slate-700">index.html</code> → klik{' '}
                <b>Terapkan → Deployment Baru → Aplikasi Web</b> (Akses: <i>Siapa saja</i>).
              </p>
            </div>
          )}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'Edit Akun Pengguna' : 'Tambah Akun Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
              )}

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-[#EEF2FA] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                  {photo ? (
                    <img src={photo} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-base font-bold text-[#4E6BB0]">
                      {(fullName || 'U').slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Foto Profil
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ID Pengguna (Login) *</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingUser)}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: tu_yabos"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono disabled:bg-slate-100 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              {isAdmin && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Peran / Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Nonaktif">Nonaktif</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingUser ? 'Kata Sandi Baru (kosongkan jika tidak diubah)' : 'Kata Sandi *'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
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
                  {saving ? 'Menyimpan...' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
