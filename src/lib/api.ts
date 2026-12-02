export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatTanggalID(dateStr: string): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

function terbilangCore(n: number): string {
  const angka = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  if (n < 12) return angka[n];
  if (n < 20) return `${terbilangCore(n - 10)} Belas`;
  if (n < 100) return `${terbilangCore(Math.floor(n / 10))} Puluh ${terbilangCore(n % 10)}`.trim();
  if (n < 200) return `Seratus ${terbilangCore(n - 100)}`.trim();
  if (n < 1000) return `${terbilangCore(Math.floor(n / 100))} Ratus ${terbilangCore(n % 100)}`.trim();
  if (n < 2000) return `Seribu ${terbilangCore(n - 1000)}`.trim();
  if (n < 1_000_000) {
    return `${terbilangCore(Math.floor(n / 1000))} Ribu ${terbilangCore(n % 1000)}`.trim();
  }
  if (n < 1_000_000_000) {
    return `${terbilangCore(Math.floor(n / 1_000_000))} Juta ${terbilangCore(n % 1_000_000)}`.trim();
  }
  return `${terbilangCore(Math.floor(n / 1_000_000_000))} Miliar ${terbilangCore(n % 1_000_000_000)}`.trim();
}

export function terbilangRupiah(n: number): string {
  const num = Math.floor(Math.abs(n || 0));
  if (num === 0) return 'Nol Rupiah';
  return `${terbilangCore(num)} Rupiah`;
}

export async function resizeImageFile(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const isPng = file.type === 'image/png';
        resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface GasScriptRunner {
  withSuccessHandler: (cb: (res: string) => void) => GasScriptRunner;
  withFailureHandler: (cb: (err: Error) => void) => GasScriptRunner;
  gasApiDispatch: (method: string, path: string, bodyJson: string | null, token: string | null) => void;
}

function getGasRunner(): GasScriptRunner | null {
  if (typeof window === 'undefined') return null;
  const g = (window as unknown as { google?: { script?: { run?: GasScriptRunner } } }).google;
  return g?.script?.run ?? null;
}

export function isAppsScriptRuntime(): boolean {
  return Boolean(getGasRunner());
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {}
): Promise<T> {
  const method = options.method || 'GET';
  const gasRunner = getGasRunner();

  if (gasRunner) {
    return new Promise<T>((resolve, reject) => {
      gasRunner
        .withSuccessHandler((rawRes: string) => {
          try {
            const parsed = (typeof rawRes === 'string' ? JSON.parse(rawRes) : rawRes) as {
              status?: number;
              data?: T;
              error?: string;
            };
            const status = Number(parsed?.status || 200);
            if (status === 401 && options.token && unauthorizedHandler) {
              unauthorizedHandler();
            }
            if (status >= 400) {
              reject(new Error(parsed?.error || `Permintaan gagal (${status})`));
              return;
            }
            resolve((parsed?.data !== undefined ? parsed.data : parsed) as T);
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Respon server Apps Script tidak valid.'));
          }
        })
        .withFailureHandler((err: Error) => {
          reject(new Error(err?.message || 'Gagal menghubungi Google Apps Script.'));
        })
        .gasApiDispatch(
          method,
          path,
          options.body !== undefined ? JSON.stringify(options.body) : null,
          options.token ?? null
        );
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(path, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && options.token && unauthorizedHandler) {
    unauthorizedHandler();
  }
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
