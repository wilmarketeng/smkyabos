import type { SchoolSettings } from '../types';

interface KopSuratViewProps {
  settings: SchoolSettings | null;
  compact?: boolean;
}

export function KopSuratView({ settings, compact = false }: KopSuratViewProps) {
  const yayasan = settings?.yayasan_name || 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)';
  const school = settings?.school_name || 'SMK YABOS';
  const address =
    settings?.address ||
    'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin Sumatera Selatan 30971';
  const email = settings?.email || 'smkyaboskai@gmail.com';
  const npsn = settings?.npsn || '70005494';
  const website = settings?.website || 'http://smkyaboskai.sch.id/';
  const logoUrl = settings?.logo_url || '/assets/aistudio/Logo_bf6150a9.png';

  return (
    <div className={`w-full text-black ${compact ? 'pb-2 mb-3' : 'pb-3 mb-5'} border-b-[3px] border-black`}>
      <div className="flex items-center gap-3 sm:gap-5 border-b border-black pb-2.5">
        <div className={`${compact ? 'w-14 h-14' : 'w-16 h-16 sm:w-20 sm:h-20'} shrink-0 flex items-center justify-center`}>
          <img
            src={logoUrl}
            alt="Logo SMK YABOS"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="flex-1 text-center min-w-0">
          <p className={`${compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-bold tracking-wide uppercase leading-tight`}>
            {yayasan}
          </p>
          <p className={`${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-bold tracking-wide uppercase leading-tight mt-0.5`}>
            {school}
          </p>
          <p className={`${compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'} leading-snug mt-1 text-slate-800`}>
            {address}
          </p>
          <p className={`${compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'} leading-snug text-slate-800`}>
            Email: <span className="underline text-blue-800">{email}</span> NPSN: {npsn} Website: {website}
          </p>
        </div>
      </div>
    </div>
  );
}
