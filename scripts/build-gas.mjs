import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'apps-script');
const distHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(distHtmlPath)) {
  throw new Error('dist/index.html not found. Run "vite build" first.');
}

let html = fs.readFileSync(distHtmlPath, 'utf8');

// Inline Logo PNG once as window.__YABOS_DEFAULT_LOGO__ so HtmlService does not request /assets/aistudio/...
let logoDataUri = '';
const logoPath = path.join(rootDir, 'public/assets/aistudio/Logo_bf6150a9.png');
if (fs.existsSync(logoPath)) {
  const b64 = fs.readFileSync(logoPath).toString('base64');
  logoDataUri = `data:image/png;base64,${b64}`;
}

// Remove modulepreload / icon links that cannot be fetched inside HtmlService
html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

// Inline all <link rel="stylesheet" href="/assets/...">
html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi, (tag, href) => {
  const relPath = href.replace(/^\//, '');
  const cssFile = path.join(distDir, relPath);
  if (!fs.existsSync(cssFile)) return tag;
  const css = fs
    .readFileSync(cssFile, 'utf8')
    .replace(/<\/style/gi, '<\\/style')
    .replace(/<\?/g, '\\3C ?');
  return `<style>\n${css}\n</style>`;
});

const collectedScripts = [];

// Extract and inline all <script ... src="/assets/..."></script>
html = html.replace(/<script\b[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi, (tag, src) => {
  const relPath = src.replace(/^\//, '');
  const jsFile = path.join(distDir, relPath);
  if (!fs.existsSync(jsFile)) return tag;
  let js = fs.readFileSync(jsFile, 'utf8');
  if (logoDataUri) {
    js = js.replace(/([`"'])\/assets\/aistudio\/Logo_bf6150a9\.png\1/g, 'window.__YABOS_DEFAULT_LOGO__');
  }
  // Critical for Google Apps Script HtmlService:
  // Escape ANY HTML document/script/style tags & comments inside JS strings so
  // Apps Script's server-side HTML parser never splits or truncates <script>.
  js = js
    .replace(/<\\\/(script|style|head|body|html)/gi, '\\x3C/$1')
    .replace(/<(\/?(?:!doctype|html|head|body|script|style))/gi, '\\x3C$1')
    .replace(/<!--/g, '\\x3C!--')
    .replace(/-->/g, '--\\x3E')
    .replace(/<\?/g, '\\x3C?');
  collectedScripts.push(js);
  return '';
});

// Provide visible initial loading shell + error diagnostic inside #root before React mounts
const rootShell = `<div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F3F5F9;font-family:sans-serif;color:#334155;font-size:14px;">Memuat Sistem Administrasi SMK YABOS...</div></div>`;
html = html.replace('<div id="root"></div>', () => rootShell);

if (collectedScripts.length > 0) {
  const logoBanner = logoDataUri
    ? `window.__YABOS_DEFAULT_LOGO__=${JSON.stringify(logoDataUri)};\n`
    : '';
  const errorGuard = [
    '(function(){',
    'var shown=false;',
    'function showErr(msg){',
    'if(shown)return;var r=document.getElementById("root");',
    'if(r&&(!r.firstChild||r.textContent.indexOf("Memuat Sistem Administrasi")!==-1)){',
    'shown=true;r.innerHTML="<div style=\\"min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F3F5F9;font-family:sans-serif;\\"><div style=\\"max-width:520px;background:#fff;border:1px solid #fecaca;border-radius:16px;padding:20px;color:#991b1b;font-size:13px;line-height:1.5;\\"><b>Gagal memuat aplikasi SMK YABOS:</b><br/>"+String(msg).replace(/</g,"&lt;")+"</div></div>";',
    '}',
    '}',
    'window.addEventListener("error",function(e){showErr(e.message||(e.error&&e.error.message)||"Kesalahan script");});',
    'window.addEventListener("unhandledrejection",function(e){showErr(e.reason&&(e.reason.message||e.reason)||"Promise ditolak");});',
    '})();\n',
  ].join('');
  const bodyScript = `<script>\n${errorGuard}${logoBanner}(function(){\n${collectedScripts.join('\n')}\n})();\n</script>`;
  html = html.replace('</body>', () => `${bodyScript}\n</body>`);
}

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const outPath = path.join(outDir, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Generated ${outPath} (${kb} KB)`);
