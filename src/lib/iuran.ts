import type { PaymentRecord } from '../types';

export type IuranPackageYears = 1 | 3;
export type IuranPeriodMode = 'academic' | 'calendar';

export interface IuranMonthSlot {
  key: string;
  yearGroup: number;
  yearLabel: string;
  monthName: string;
  shortMonth: string;
  year: number;
  label: string;
}

export interface EvaluatedIuranSlot extends IuranMonthSlot {
  payment: PaymentRecord | null;
  status: 'LUNAS' | 'TAGIHAN' | 'BELUM_ADA';
}

const ACADEMIC_MONTHS: { full: string; short: string; aliases: string[]; nextYear: boolean }[] = [
  { full: 'Juli', short: 'Jul', aliases: ['juli', 'jul'], nextYear: false },
  { full: 'Agustus', short: 'Agu', aliases: ['agustus', 'agu', 'ags'], nextYear: false },
  { full: 'September', short: 'Sep', aliases: ['september', 'sep'], nextYear: false },
  { full: 'Oktober', short: 'Okt', aliases: ['oktober', 'okt'], nextYear: false },
  { full: 'November', short: 'Nov', aliases: ['november', 'nov'], nextYear: false },
  { full: 'Desember', short: 'Des', aliases: ['desember', 'des'], nextYear: false },
  { full: 'Januari', short: 'Jan', aliases: ['januari', 'jan'], nextYear: true },
  { full: 'Februari', short: 'Feb', aliases: ['februari', 'feb'], nextYear: true },
  { full: 'Maret', short: 'Mar', aliases: ['maret', 'mar'], nextYear: true },
  { full: 'April', short: 'Apr', aliases: ['april', 'apr'], nextYear: true },
  { full: 'Mei', short: 'Mei', aliases: ['mei'], nextYear: true },
  { full: 'Juni', short: 'Jun', aliases: ['juni', 'jun'], nextYear: true },
];

const CALENDAR_MONTHS: { full: string; short: string; aliases: string[]; nextYear: boolean }[] = [
  { full: 'Januari', short: 'Jan', aliases: ['januari', 'jan'], nextYear: false },
  { full: 'Februari', short: 'Feb', aliases: ['februari', 'feb'], nextYear: false },
  { full: 'Maret', short: 'Mar', aliases: ['maret', 'mar'], nextYear: false },
  { full: 'April', short: 'Apr', aliases: ['april', 'apr'], nextYear: false },
  { full: 'Mei', short: 'Mei', aliases: ['mei'], nextYear: false },
  { full: 'Juni', short: 'Jun', aliases: ['juni', 'jun'], nextYear: false },
  { full: 'Juli', short: 'Jul', aliases: ['juli', 'jul'], nextYear: false },
  { full: 'Agustus', short: 'Agu', aliases: ['agustus', 'agu', 'ags'], nextYear: false },
  { full: 'September', short: 'Sep', aliases: ['september', 'sep'], nextYear: false },
  { full: 'Oktober', short: 'Okt', aliases: ['oktober', 'okt'], nextYear: false },
  { full: 'November', short: 'Nov', aliases: ['november', 'nov'], nextYear: false },
  { full: 'Desember', short: 'Des', aliases: ['desember', 'des'], nextYear: false },
];

export function buildIuranSchedule(
  startYear: number,
  yearsCount: IuranPackageYears,
  mode: IuranPeriodMode = 'academic'
): IuranMonthSlot[] {
  const safeStart = Number.isFinite(startYear) && startYear >= 2000 ? Math.floor(startYear) : new Date().getFullYear();
  const monthsDef = mode === 'academic' ? ACADEMIC_MONTHS : CALENDAR_MONTHS;
  const result: IuranMonthSlot[] = [];

  for (let yIdx = 0; yIdx < yearsCount; yIdx++) {
    const baseY = safeStart + yIdx;
    const yearLabel =
      mode === 'academic'
        ? `Tahun ke-${yIdx + 1} (${baseY}/${baseY + 1})`
        : `Tahun ke-${yIdx + 1} (${baseY})`;

    for (const m of monthsDef) {
      const actualYear = m.nextYear ? baseY + 1 : baseY;
      const label = `${m.full} ${actualYear}`;
      result.push({
        key: `${yIdx + 1}-${actualYear}-${m.full}`,
        yearGroup: yIdx + 1,
        yearLabel,
        monthName: m.full,
        shortMonth: m.short,
        year: actualYear,
        label,
      });
    }
  }

  return result;
}

function doesPeriodMatchSlot(periodLabel: string, slot: IuranMonthSlot): boolean {
  const normalized = periodLabel.toLowerCase().trim();
  if (!normalized) return false;
  const yearStr = String(slot.year);
  if (!normalized.includes(yearStr)) return false;

  const def = ACADEMIC_MONTHS.find((m) => m.full === slot.monthName);
  const aliases = def ? def.aliases : [slot.monthName.toLowerCase()];
  return aliases.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(normalized));
}

export function evaluateIuranSchedule(
  schedule: IuranMonthSlot[],
  studentPayments: PaymentRecord[]
) {
  const iuranPayments = studentPayments.filter((p) => p.category === 'Iuran Bulanan');

  const evaluated: EvaluatedIuranSlot[] = schedule.map((slot) => {
    const matches = iuranPayments.filter((p) => doesPeriodMatchSlot(p.period_label, slot));
    const paidMatch = matches.find((p) => p.status === 'LUNAS');
    const unpaidMatch = matches.find((p) => p.status === 'BELUM BAYAR');
    const chosen = paidMatch || unpaidMatch || null;

    const status: EvaluatedIuranSlot['status'] = chosen
      ? chosen.status === 'LUNAS'
        ? 'LUNAS'
        : 'TAGIHAN'
      : 'BELUM_ADA';

    return {
      ...slot,
      payment: chosen,
      status,
    };
  });

  const paidSlots = evaluated.filter((s) => s.status === 'LUNAS');
  const unpaidSlots = evaluated.filter((s) => s.status !== 'LUNAS');

  return {
    slots: evaluated,
    totalMonths: evaluated.length,
    paidCount: paidSlots.length,
    unpaidCount: unpaidSlots.length,
    billedUnpaidCount: evaluated.filter((s) => s.status === 'TAGIHAN').length,
    unbilledCount: evaluated.filter((s) => s.status === 'BELUM_ADA').length,
    unpaidSlots,
    totalAmountPaid: paidSlots.reduce((sum, s) => sum + (s.payment?.paid_amount || s.payment?.amount || 0), 0),
  };
}
