import type { LetterSigner, SchoolSettings } from '../types';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function resolveImageAsDataUrl(src: string): Promise<string> {
  if (!src) return '';
  if (src.startsWith('data:')) return src;
  try {
    const resp = await fetch(src);
    if (!resp.ok) return src;
    const blob = await resp.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || src));
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

export function buildKopSuratHtml(
  settings: SchoolSettings | null,
  logoDataUrl: string,
  compact = false
): string {
  const yayasan = settings?.yayasan_name || 'YAYASAN AL-FARIZI BOARDING SCHOOL (YABOS)';
  const school = settings?.school_name || 'SMK YABOS';
  const address =
    settings?.address ||
    'Jl. Srikandi RT. 002 RW. 003 Desa Sri Agung Primer 3 Kec. Karang Agung Ilir Kab. Banyuasin Sumatera Selatan 30971';
  const email = settings?.email || 'smkyaboskai@gmail.com';
  const npsn = settings?.npsn || '70005494';
  const website = settings?.website || 'http://smkyaboskai.sch.id/';

  return `
    <div style="display:flex;align-items:center;gap:${compact ? '12px' : '16px'};border-bottom:3px solid #000;padding-bottom:${compact ? '8px' : '12px'};margin-bottom:${compact ? '14px' : '20px'};">
      ${
        logoDataUrl
          ? `<img src="${escapeHtml(logoDataUrl)}" alt="Logo" style="width:${compact ? '58px' : '78px'};height:${compact ? '58px' : '78px'};object-fit:contain;flex-shrink:0;" />`
          : ''
      }
      <div style="flex:1;text-align:center;color:#000;">
        <div style="font-size:${compact ? '13px' : '15px'};font-weight:700;text-transform:uppercase;letter-spacing:0.3px;">${escapeHtml(yayasan)}</div>
        <div style="font-size:${compact ? '18px' : '22px'};font-weight:800;text-transform:uppercase;letter-spacing:0.5px;margin:2px 0;">${escapeHtml(school)}</div>
        <div style="font-size:${compact ? '10px' : '11px'};line-height:1.35;">${escapeHtml(address)}</div>
        <div style="font-size:${compact ? '10px' : '11px'};line-height:1.35;margin-top:2px;">
          Email: <span style="color:#1d4ed8;text-decoration:underline;">${escapeHtml(email)}</span>
          &nbsp; NPSN: ${escapeHtml(npsn)}
          &nbsp; Website: ${escapeHtml(website)}
        </div>
      </div>
    </div>
  `;
}

export function buildSignersHtml(signers: LetterSigner[], stampSrc: string): string {
  if (!signers || signers.length === 0) return '';

  const renderSignerBlock = (s: LetterSigner) => `
    <div style="text-align:center;display:inline-block;min-width:190px;max-width:230px;margin:0 auto 14px auto;position:relative;vertical-align:top;">
      <div style="font-size:13px;"><strong>${escapeHtml(s.jabatan || '')}</strong></div>
      <div style="height:66px;position:relative;display:flex;align-items:center;justify-content:center;margin:4px 0;">
        ${
          s.use_stamp && stampSrc
            ? `<img src="${escapeHtml(stampSrc)}" alt="Cap" style="position:absolute;left:12px;top:0;width:64px;height:64px;object-fit:contain;opacity:0.85;mix-blend-mode:multiply;" />`
            : ''
        }
        ${
          s.signature_url
            ? `<img src="${escapeHtml(s.signature_url)}" alt="TTD" style="max-height:58px;max-width:145px;object-fit:contain;mix-blend-mode:multiply;position:relative;z-index:1;" />`
            : ''
        }
      </div>
      <div style="font-weight:bold;text-decoration:underline;font-size:13.5px;">${escapeHtml(s.nama || '')}</div>
      ${s.niy ? `<div style="font-family:monospace;font-size:11.5px;margin-top:2px;">NIY. ${escapeHtml(s.niy)}</div>` : ''}
    </div>
  `;

  const rows: (1 | 2)[] = [1, 2];
  return rows
    .map((rowNum) => {
      const rowSigners = signers.filter((s) => (s.row || 1) === rowNum);
      if (rowSigners.length === 0) return '';

      const leftList = rowSigners.filter((s) => s.position === 'left');
      const centerList = rowSigners.filter((s) => s.position === 'center');
      const rightList = rowSigners.filter((s) => s.position === 'right');

      return `
        <div style="margin-top:${rowNum === 1 ? '32px' : '18px'};display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start;">
          <div style="text-align:center;">${leftList.map(renderSignerBlock).join('')}</div>
          <div style="text-align:center;">${centerList.map(renderSignerBlock).join('')}</div>
          <div style="text-align:center;">${rightList.map(renderSignerBlock).join('')}</div>
        </div>
      `;
    })
    .join('');
}

function buildDocumentHtml(title: string, bodyHtml: string, extraCss = '', autoPrintScript = false): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @page { size: A4; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Times New Roman", Georgia, serif;
      color: #000;
      background: #fff;
      line-height: 1.5;
    }
    .doc-container {
      width: 100%;
      max-width: 210mm;
      margin: 0 auto;
      padding: 14mm 18mm;
    }
    ${extraCss}
  </style>
</head>
<body>
  <div class="doc-container">
    ${bodyHtml}
  </div>
  ${autoPrintScript ? '<script>window.addEventListener("load", function(){ setTimeout(function(){ window.print(); }, 180); });</script>' : ''}
</body>
</html>`;
}

export function printDocumentSync(
  title: string,
  bodyHtml: string,
  extraCss = ''
): { printed: boolean } {
  let portal = document.getElementById('yabos-print-portal');
  if (!portal) {
    portal = document.createElement('div');
    portal.id = 'yabos-print-portal';
    document.body.appendChild(portal);
  }

  let styleEl = document.getElementById('yabos-print-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'yabos-print-style';
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = extraCss
    ? `@media print { ${extraCss} }`
    : '';

  portal.innerHTML = `<div style="max-width:780px;margin:0 auto;">${bodyHtml}</div>`;

  const prevTitle = document.title;
  document.title = title;
  document.body.classList.add('yabos-printing');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('yabos-printing');
    document.title = prevTitle;
    if (portal) portal.innerHTML = '';
    if (styleEl) styleEl.textContent = '';
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('beforeprint', onBeforePrint);
  };

  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', cleanup);

  const startedAt = performance.now();
  try {
    window.focus();
    window.print();
  } catch {
    cleanup();
    return { printed: false };
  }
  const elapsed = performance.now() - startedAt;

  // If browser completely suppressed window.print() (e.g. sandboxed preview iframe),
  // beforeprint never fires and call returns in <40ms.
  const likelyBlocked = !beforePrintFired && elapsed < 40;

  // Cleanup after print or shortly after if blocked
  setTimeout(cleanup, likelyBlocked ? 300 : 5000);
  return { printed: !likelyBlocked };
}

export function downloadHtmlDocument(filename: string, title: string, bodyHtml: string, extraCss = ''): void {
  const html = buildDocumentHtml(title, bodyHtml, extraCss, true);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
