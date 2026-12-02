import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FilePlus2,
  Receipt,
  Square,
} from 'lucide-react';
import { apiRequest, formatRupiah } from '../lib/api';
import {
  buildIuranSchedule,
  evaluateIuranSchedule,
  type EvaluatedIuranSlot,
  type IuranPackageYears,
  type IuranPeriodMode,
} from '../lib/iuran';
import { DEFAULT_PAYMENT_AMOUNTS, type PaymentRecord, type Student } from '../types';

interface IuranTrackerPanelProps {
  token: string;
  student: Student;
  payments: PaymentRecord[];
  onCompleted: (receipt: PaymentRecord | null) => void;
  onViewReceipt: (payment: PaymentRecord) => void;
  compact?: boolean;
}

interface BatchIuranResponse {
  count: number;
  months: string[];
  total_amount: number;
  receipt_payment: PaymentRecord | null;
}

function parseEntryYear(tahunMasuk?: string): number {
  const parsed = Number.parseInt(String(tahunMasuk || '').trim(), 10);
  if (Number.isFinite(parsed) && parsed >= 2015 && parsed <= 2050) {
    return parsed;
  }
  return new Date().getFullYear();
}

export function IuranTrackerPanel({
  token,
  student,
  payments,
  onCompleted,
  onViewReceipt,
  compact = false,
}: IuranTrackerPanelProps) {
  const [yearsCount, setYearsCount] = useState<IuranPackageYears>(3);
  const [periodMode, setPeriodMode] = useState<IuranPeriodMode>('academic');
  const [startYear, setStartYear] = useState<number>(() => parseEntryYear(student.tahun_masuk));
  const [monthlyAmount, setMonthlyAmount] = useState<number>(DEFAULT_PAYMENT_AMOUNTS['Iuran Bulanan']);

  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  useEffect(() => {
    setStartYear(parseEntryYear(student.tahun_masuk));
    setSelectedMonths([]);
    setActionError('');
    setActionNotice('');
  }, [student.id, student.tahun_masuk]);

  const schedule = useMemo(
    () => buildIuranSchedule(startYear, yearsCount, periodMode),
    [startYear, yearsCount, periodMode]
  );

  const evaluation = useMemo(
    () => evaluateIuranSchedule(schedule, payments),
    [schedule, payments]
  );

  // Drop any selected months that became LUNAS or outside current schedule
  useEffect(() => {
    const validUnpaidLabels = new Set(evaluation.unpaidSlots.map((s) => s.label));
    setSelectedMonths((prev) => {
      const next = prev.filter((label) => validUnpaidLabels.has(label));
      return next.length === prev.length ? prev : next;
    });
  }, [evaluation.unpaidSlots]);

  const groupedYears = useMemo(() => {
    const groups: { yearGroup: number; yearLabel: string; slots: EvaluatedIuranSlot[] }[] = [];
    for (const slot of evaluation.slots) {
      let existing = groups.find((g) => g.yearGroup === slot.yearGroup);
      if (!existing) {
        existing = { yearGroup: slot.yearGroup, yearLabel: slot.yearLabel, slots: [] };
        groups.push(existing);
      }
      existing.slots.push(slot);
    }
    return groups;
  }, [evaluation.slots]);

  const unpaidGroupedByYear = useMemo(() => {
    return groupedYears
      .map((g) => ({
        yearLabel: g.yearLabel,
        unpaid: g.slots.filter((s) => s.status !== 'LUNAS'),
      }))
      .filter((g) => g.unpaid.length > 0);
  }, [groupedYears]);

  const selectedSlotSet = useMemo(() => new Set(selectedMonths), [selectedMonths]);

  const selectedTotalEstimate = useMemo(() => {
    return evaluation.slots
      .filter((s) => selectedSlotSet.has(s.label))
      .reduce((sum, s) => sum + (s.payment?.amount || monthlyAmount || 0), 0);
  }, [evaluation.slots, selectedSlotSet, monthlyAmount]);

  const totalUnpaidEstimate = useMemo(() => {
    return evaluation.unpaidSlots.reduce(
      (sum, s) => sum + (s.payment?.amount || monthlyAmount || 0),
      0
    );
  }, [evaluation.unpaidSlots, monthlyAmount]);

  function toggleMonthSelection(label: string) {
    setActionError('');
    setActionNotice('');
    setSelectedMonths((prev) =>
      prev.includes(label) ? prev.filter((m) => m !== label) : [...prev, label]
    );
  }

  function selectAllUnpaid() {
    setActionError('');
    setActionNotice('');
    setSelectedMonths(evaluation.unpaidSlots.map((s) => s.label));
  }

  function selectYearUnpaid(slots: EvaluatedIuranSlot[]) {
    setActionError('');
    setActionNotice('');
    const labels = slots.filter((s) => s.status !== 'LUNAS').map((s) => s.label);
    setSelectedMonths((prev) => {
      const set = new Set(prev);
      for (const l of labels) set.add(l);
      return Array.from(set);
    });
  }

  async function submitBatch(payNow: boolean) {
    if (selectedMonths.length === 0 || submitting) return;
    if (!Number.isFinite(monthlyAmount) || monthlyAmount < 1000) {
      setActionError('Nominal iuran per bulan minimal Rp 1.000.');
      return;
    }

    setSubmitting(true);
    setActionError('');
    setActionNotice('');
    try {
      const res = await apiRequest<BatchIuranResponse>('/api/payments/iuran-batch', {
        method: 'POST',
        body: {
          student_id: student.id,
          months: selectedMonths,
          monthly_amount: Number(monthlyAmount),
          pay_now: payNow,
          payment_method: paymentMethod,
          paid_at: paidAt,
          notes,
        },
        token,
      });

      setSelectedMonths([]);
      if (payNow) {
        setActionNotice(
          `Pembayaran ${res.count} bulan iuran (${formatRupiah(res.total_amount)}) berhasil dilunasi.`
        );
        onCompleted(res.receipt_payment);
      } else {
        setActionNotice(
          res.count > 0
            ? `${res.count} tagihan bulan iuran berhasil dicatat.`
            : 'Semua bulan yang dipilih sudah memiliki tagihan atau lunas.'
        );
        onCompleted(null);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memproses data iuran.');
    } finally {
      setSubmitting(false);
    }
  }

  const yearChoices = useMemo(() => {
    const base = new Date().getFullYear();
    const entry = parseEntryYear(student.tahun_masuk);
    const minY = Math.min(entry, base) - 3;
    const maxY = Math.max(entry, base) + 2;
    const arr: number[] = [];
    for (let y = minY; y <= maxY; y++) arr.push(y);
    return arr;
  }, [student.tahun_masuk]);

  return (
    <div className="space-y-4">
      {/* Configuration Header */}
      <div
        className={`rounded-2xl border border-slate-200/80 bg-slate-50/70 ${
          compact ? 'p-4' : 'p-5 bg-white shadow-[0_4px_20px_-8px_rgba(15,23,42,0.06)]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm sm:text-base font-bold text-slate-900">
              Kartu Kontrol Iuran Bulanan ({yearsCount === 1 ? '1 Tahun / 12 Bulan' : '3 Tahun / 36 Bulan'})
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Siswa: <span className="font-semibold text-slate-700">{student.nama}</span> ({student.kelas} · Masuk{' '}
              {student.tahun_masuk || '-'})
            </p>
          </div>

          {/* 1 Tahun vs 3 Tahun Switcher */}
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setYearsCount(1)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                yearsCount === 1
                  ? 'bg-[#4E6BB0] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              1 Tahun (12 Bulan)
            </button>
            <button
              type="button"
              onClick={() => setYearsCount(3)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                yearsCount === 3
                  ? 'bg-[#4E6BB0] text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              3 Tahun (36 Bulan)
            </button>
          </div>
        </div>

        {/* Parameters row */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tahun Mulai</label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
              >
                {yearChoices.map((y) => (
                  <option key={y} value={y}>
                    {periodMode === 'academic' ? `${y}/${y + 1}` : String(y)}
                    {String(y) === student.tahun_masuk ? ' (Tahun Masuk)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Format Periode</label>
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as IuranPeriodMode)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
            >
              <option value="academic">Tahun Ajaran (Jul – Jun)</option>
              <option value="calendar">Tahun Kalender (Jan – Des)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nominal Iuran / Bulan (Rp)</label>
            <input
              type="number"
              min={1000}
              step={5000}
              value={monthlyAmount}
              onChange={(e) => setMonthlyAmount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6A81BE]/30"
            />
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-white border border-slate-200">
            <p className="text-[11px] font-medium text-slate-500">Total Kewajiban Paket</p>
            <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
              {evaluation.totalMonths} Bulan ({yearsCount} Tahun)
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <p className="text-[11px] font-medium text-emerald-700">Sudah Dibayar (Lunas)</p>
            <p className="text-base font-bold text-emerald-800 mt-0.5 tabular-nums">
              {evaluation.paidCount} Bulan ·{' '}
              <span className="font-mono text-sm">{formatRupiah(evaluation.totalAmountPaid)}</span>
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
            <p className="text-[11px] font-medium text-rose-700">Belum Dibayar</p>
            <p className="text-base font-bold text-rose-700 mt-0.5 tabular-nums">
              {evaluation.unpaidCount} Bulan ·{' '}
              <span className="font-mono text-sm">{formatRupiah(totalUnpaidEstimate)}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Explicit Unpaid Months Summary Box */}
      {evaluation.unpaidCount === 0 ? (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-xs sm:text-sm text-emerald-900">
            <span className="font-bold">Semua Lunas!</span> Seluruh {evaluation.totalMonths} bulan iuran pada rentang{' '}
            {yearsCount === 1 ? '1 tahun' : '3 tahun'} ini telah dibayar.
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-bold text-rose-900">
                  Informasi Bulan yang Belum Dibayar ({evaluation.unpaidCount} dari {evaluation.totalMonths} Bulan)
                </p>
                <p className="text-[11px] text-rose-700">
                  {evaluation.billedUnpaidCount > 0
                    ? `${evaluation.billedUnpaidCount} bulan berstatus Tagihan Aktif, ${evaluation.unbilledCount} bulan belum dicatat/dibayar.`
                    : `Semua ${evaluation.unpaidCount} bulan di bawah ini belum dibayar.`}{' '}
                  Klik nama bulan untuk memilih dan melakukan pembayaran.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={selectAllUnpaid}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Pilih Semua ({evaluation.unpaidCount})
              </button>
              {selectedMonths.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedMonths([])}
                  className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {unpaidGroupedByYear.map((grp) => (
              <div key={grp.yearLabel} className="bg-white/90 rounded-xl p-3 border border-rose-100 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>
                    {grp.yearLabel} ({grp.unpaid.length} bulan belum bayar)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {grp.unpaid.map((slot) => {
                    const isSelected = selectedSlotSet.has(slot.label);
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => toggleMonthSelection(slot.label)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#4E6BB0] border-[#4E6BB0] text-white'
                            : slot.status === 'TAGIHAN'
                              ? 'bg-rose-100/80 border-rose-300 text-rose-800 hover:bg-rose-200/70'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {slot.label}
                        {slot.status === 'TAGIHAN' ? ' · Tagihan' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {actionError}
        </div>
      )}
      {actionNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
          {actionNotice}
        </div>
      )}

      {/* Batch Payment Bar */}
      {selectedMonths.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#EEF2FA] border border-[#C6D2EC] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {selectedMonths.length} Bulan Dipilih untuk Diproses
              </p>
              <p className="text-[11px] text-slate-600 line-clamp-2">{selectedMonths.join(', ')}</p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-[11px] text-slate-500">Total Nominal</p>
              <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#354E8C]">
                {formatRupiah(selectedTotalEstimate)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Metode Bayar</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none"
              >
                <option value="Tunai">Tunai</option>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tanggal Bayar</label>
              <input
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Catatan (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Pembayaran semester"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitBatch(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Catat Tagihan Saja
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitBatch(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4E6BB0] hover:bg-[#3F5A9B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Receipt className="w-3.5 h-3.5" />
              {submitting ? 'Memproses...' : `Bayar ${selectedMonths.length} Bulan & Cetak Kuitansi`}
            </button>
          </div>
        </div>
      )}

      {/* 12 / 36 Month Grid Grouped by Year */}
      <div className="space-y-4">
        {groupedYears.map((group) => {
          const paidInYear = group.slots.filter((s) => s.status === 'LUNAS').length;
          const unpaidInYear = group.slots.length - paidInYear;
          return (
            <div
              key={group.yearGroup}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div>
                  <h5 className="text-xs sm:text-sm font-bold text-slate-900">{group.yearLabel}</h5>
                  <p className="text-[11px] text-slate-500">
                    {paidInYear}/12 Bulan Lunas ·{' '}
                    <span className={unpaidInYear > 0 ? 'text-rose-600 font-semibold' : 'text-emerald-700 font-semibold'}>
                      {unpaidInYear} Belum Bayar
                    </span>
                  </p>
                </div>
                {unpaidInYear > 0 && (
                  <button
                    type="button"
                    onClick={() => selectYearUnpaid(group.slots)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    Pilih Tahun Ini ({unpaidInYear})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {group.slots.map((slot) => {
                  const isPaid = slot.status === 'LUNAS';
                  const isBilled = slot.status === 'TAGIHAN';
                  const isSelected = selectedSlotSet.has(slot.label);
                  const displayAmount = slot.payment
                    ? slot.payment.paid_amount || slot.payment.amount
                    : monthlyAmount;

                  if (isPaid && slot.payment) {
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => onViewReceipt(slot.payment!)}
                        className="text-left p-3 rounded-xl border border-emerald-200 bg-emerald-50/75 hover:bg-emerald-100/70 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900">{slot.monthName}</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>
                        <p className="text-[11px] font-mono text-slate-500">{slot.year}</p>
                        <div className="pt-1 flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-emerald-700">LUNAS</span>
                          <span className="text-[10px] font-mono font-semibold text-emerald-800 tabular-nums">
                            {formatRupiah(displayAmount)}
                          </span>
                        </div>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => toggleMonthSelection(slot.label)}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'border-[#4E6BB0] bg-[#EEF2FA] ring-1 ring-[#4E6BB0]'
                          : isBilled
                            ? 'border-rose-300 bg-rose-50/70 hover:bg-rose-100/70'
                            : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900">{slot.monthName}</span>
                        {isSelected ? (
                          <CheckSquare className="w-3.5 h-3.5 text-[#4E6BB0] shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500">{slot.year}</p>
                      <div className="pt-1 flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-bold ${
                            isSelected ? 'text-[#354E8C]' : isBilled ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {isSelected ? 'DIPILIH' : isBilled ? 'TAGIHAN' : 'BLM BAYAR'}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-slate-700 tabular-nums">
                          {formatRupiah(displayAmount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
