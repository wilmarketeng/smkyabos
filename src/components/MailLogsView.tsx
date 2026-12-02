import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { apiRequest, formatTanggalID, resizeImageFile } from '../lib/api';
import type { MailLog } from '../types';

interface MailLogsViewProps {
  token: string;
  onDataChanged: () => void;
}

export function MailLogsView({ token, onDataChanged }: MailLogsViewProps) {
  const [logs, setLogs] = useState<MailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'MASUK' | 'KELUAR'>('ALL');
  const [search, setSearch] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [type, setType] = useState<'MASUK' | 'KELUAR'>('MASUK');
  const [nomorSurat, setNomorSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState(new Date().toISOString().slice(0, 10));
  const [tanggalCatat, setTanggalCatat] = useState(new Date().toISOString().slice(0, 10));
  const [pengirimTujuan, setPengirimTujuan] = useState('');
  const [perihal, setPerihal] = useState('');
  const [sifat, setSifat] = useState<'Biasa' | 'Penting' | 'Segera'>('Biasa');
  const [keterangan, setKeterangan] = useState('');
  const [lampiranFile, setLampiranFile] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const [loadError, setLoadError] = useState('');

  async function fetchLogs() {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'ALL') params.set('type', typeFilter);
      if (search.trim()) params.set('q', search.trim());
      const rows = await apiRequest<MailLog[]>(`/api/mail-logs?${params.toString()}`, { token });
      setLogs(rows);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat buku agenda surat.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(fetchLogs, 150);
    return () => clearTimeout(t);
  }, [typeFilter, search, token]);

  async function handleAttachmentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 900);
      setLampiranFile(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file lampiran.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiRequest('/api/mail-logs', {
        method: 'POST',
        body: {
          type,
          nomor_surat: nomorSurat,
          tanggal_surat: tanggalSurat,
          tanggal_catat: tanggalCatat,
          pengirim_atau_tujuan: pengirimTujuan,
          perihal,
          sifat,
          keterangan,
          lampiran_file: lampiranFile,
        },
        token,
      });
      setShowModal(false);
      setNomorSurat('');
      setPengirimTujuan('');
      setPerihal('');
      setKeterangan('');
      setLampiranFile('');
      await fetchLogs();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat agenda surat.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/mail-logs/${id}`, { method: 'DELETE', token });
      await fetchLogs();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghapus catatan surat.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl p-5 border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Pencatatan Surat Masuk & Keluar</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Buku agenda surat masuk dan keluar. Surat yang dibuat di menu Surat Menyurat otomatis tercatat pada Surat Keluar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setType('MASUK');
              setError('');
              setShowModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Catat Surat Masuk
          </button>
        </div>

        <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
            {(['ALL', 'MASUK', 'KELUAR'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'Semua Agenda' : tab === 'MASUK' ? 'Surat Masuk' : 'Surat Keluar'}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor agenda, nomor surat, pengirim/tujuan..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat buku agenda surat...</div>
        ) : loadError ? (
          <div className="p-6 text-center text-sm text-rose-600">{loadError}</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada catatan surat masuk atau keluar.</div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/60">
                    <th className="py-3.5 px-5">Jenis & Agenda</th>
                    <th className="py-3.5 px-4">Nomor & Tgl Surat</th>
                    <th className="py-3.5 px-4">Pengirim / Tujuan</th>
                    <th className="py-3.5 px-4">Perihal & Keterangan</th>
                    <th className="py-3.5 px-4">Sifat</th>
                    <th className="py-3.5 px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {logs.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          {m.type === 'MASUK' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#4E6BB0]" />
                          )}
                          {m.type === 'MASUK' ? 'Surat Masuk' : 'Surat Keluar'}
                        </span>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">{m.no_agenda}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-900">{m.nomor_surat}</p>
                        <p className="text-[11px] text-slate-400">{formatTanggalID(m.tanggal_surat)}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-800 font-medium">{m.pengirim_atau_tujuan}</td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{m.perihal}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {m.source_letter_id ? (
                            <span className="text-[#4E6BB0] font-semibold">Otomatis dari Surat Menyurat</span>
                          ) : (
                            m.keterangan || '-'
                          )}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-semibold text-slate-700">
                        {m.sifat}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {m.lampiran_file && (
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(m.lampiran_file)}
                              className="text-xs font-semibold text-[#4E6BB0] hover:underline cursor-pointer"
                            >
                              Lihat Scan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(m.id)}
                            aria-label="Hapus catatan"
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

            <div className="lg:hidden divide-y divide-slate-100">
              {logs.map((m) => (
                <div key={m.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {m.type === 'MASUK' ? 'Surat Masuk' : 'Surat Keluar'} · {m.no_agenda}
                    </span>
                    <span className="text-slate-500">{m.sifat}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{m.perihal}</p>
                  <p className="text-xs font-mono text-slate-500">{m.nomor_surat}</p>
                  <p className="text-xs text-slate-600">{m.pengirim_atau_tujuan}</p>
                  {m.source_letter_id && (
                    <p className="text-[11px] font-semibold text-[#4E6BB0]">Otomatis dari Surat Menyurat</p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">Catat Agenda Surat</h3>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Agenda</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'MASUK' | 'KELUAR')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="MASUK">Surat Masuk</option>
                    <option value="KELUAR">Surat Keluar (Manual)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sifat Surat</label>
                  <select
                    value={sifat}
                    onChange={(e) => setSifat(e.target.value as 'Biasa' | 'Penting' | 'Segera')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none"
                  >
                    <option value="Biasa">Biasa</option>
                    <option value="Penting">Penting</option>
                    <option value="Segera">Segera</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Surat *</label>
                <input
                  type="text"
                  required
                  value={nomorSurat}
                  onChange={(e) => setNomorSurat(e.target.value)}
                  placeholder="Contoh: 421.5/204/DISDIK/2026"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Surat</label>
                  <input
                    type="date"
                    value={tanggalSurat}
                    onChange={(e) => setTanggalSurat(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Diterima / Catat</label>
                  <input
                    type="date"
                    value={tanggalCatat}
                    onChange={(e) => setTanggalCatat(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {type === 'MASUK' ? 'Instansi Pengirim *' : 'Tujuan Surat *'}
                </label>
                <input
                  type="text"
                  required
                  value={pengirimTujuan}
                  onChange={(e) => setPengirimTujuan(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal *</label>
                <input
                  type="text"
                  required
                  value={perihal}
                  onChange={(e) => setPerihal(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Disposisi / Keterangan</label>
                <input
                  type="text"
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unggah Scan Surat (Opsional)</label>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {lampiranFile ? 'Scan Surat Terlampir' : 'Pilih Gambar Scan Surat'}
                  <input type="file" accept="image/*" onChange={handleAttachmentUpload} className="hidden" />
                </label>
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
                  {saving ? 'Menyimpan...' : 'Simpan Agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-4 space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-sm font-bold text-slate-900">Lampiran Scan Surat</p>
              <button type="button" onClick={() => setPreviewAttachment(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={previewAttachment} alt="Scan Surat" className="w-full max-h-[75vh] object-contain rounded-xl border" />
          </div>
        </div>
      )}
    </div>
  );
}
