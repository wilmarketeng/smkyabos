import fs from 'fs';
import path from 'path';
import vm from 'vm';
import * as esbuild from 'esbuild';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, 'apps-script');

// Lightweight (~1.3 KB) vector emblem matching SMK YABOS shield crest (avoids 290 KB base64 PNG in inline script)
const YABOS_CREST_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 132">',
  '<path d="M12 18 L60 8 L108 18 L104 72 C100 98 82 116 60 124 C38 116 20 98 16 72 Z" fill="#1B9AD6" stroke="#1F2937" stroke-width="4"/>',
  '<path d="M17 22 L60 13 L103 22 L99 71 C95 94 79 111 60 118 C41 111 25 94 21 71 Z" fill="none" stroke="#FACC15" stroke-width="3"/>',
  '<path d="M24 44 C32 54 44 58 56 58 L54 68 C39 67 27 60 22 48 Z" fill="#DC2626"/>',
  '<path d="M96 44 C88 54 76 58 64 58 L66 68 C81 67 93 60 98 48 Z" fill="#DC2626"/>',
  '<path d="M26 56 C35 63 45 66 56 67 L55 75 C42 74 31 69 25 60 Z" fill="#FFFFFF"/>',
  '<path d="M94 56 C85 63 75 66 64 67 L65 75 C78 74 89 69 95 60 Z" fill="#FFFFFF"/>',
  '<rect x="57" y="34" width="6" height="44" rx="2" fill="#1F2937"/>',
  '<polygon points="60,18 66,32 54,32" fill="#FACC15" stroke="#1F2937" stroke-width="1.5"/>',
  '<path d="M36 80 L60 76 L84 80 L84 93 L60 89 L36 93 Z" fill="#FFFFFF" stroke="#1F2937" stroke-width="2"/>',
  '<path d="M26 95 L60 101 L94 95 L90 106 L60 111 L30 106 Z" fill="#16A34A" stroke="#1F2937" stroke-width="2"/>',
  '<text x="60" y="106" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" font-weight="bold" fill="#FFFFFF">YABOS</text>',
  '</svg>',
].join('');

const LIGHTWEIGHT_LOGO_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(YABOS_CREST_SVG)}`;

// 1. Collect compiled Tailwind CSS from Vite's dist/
if (!fs.existsSync(distDir)) {
  throw new Error('dist/ directory not found. Run "vite build" first.');
}
const assetsDir = path.join(distDir, 'assets');
const cssFiles = fs.existsSync(assetsDir)
  ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.css')).sort()
  : [];

if (cssFiles.length === 0) {
  throw new Error('Compiled CSS not found in dist/assets/. Run "vite build" first.');
}

const cssContent = cssFiles
  .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style')
  .replace(/<\?/g, '\\3C ?');

// 2. Bundle React app as classic IIFE (no type="module", pure ASCII, line-broken for GAS editor & Caja)
const esbuildResult = await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['es2019'],
  charset: 'ascii',
  jsx: 'automatic',
  minifyIdentifiers: true,
  minifySyntax: true,
  minifyWhitespace: false,
  legalComments: 'none',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [
    {
      name: 'ignore-css-for-gas',
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
      },
    },
  ],
});

if (!esbuildResult.outputFiles || esbuildResult.outputFiles.length === 0) {
  throw new Error('esbuild produced no output for Apps Script bundle.');
}

let js = esbuildResult.outputFiles[0].text;

// Replace static asset logo path with lightweight inline SVG emblem (zero giant base64)
js = js.split('/assets/aistudio/Logo_bf6150a9.png').join(LIGHTWEIGHT_LOGO_URI);

// Critical for Google Apps Script HtmlService / Caja HTML parser:
// Escape HTML-like sequences inside JS string literals so HTML parser never terminates <script> or trips Caja.
js = js
  .replace(/<\\\//g, '\\x3C/')
  .replace(/<\//g, '\\x3C/')
  .replace(/<!--/g, '\\x3C!--')
  .replace(/<!(?=[a-zA-Z\[])/g, '\\x3C!')
  .replace(/<\?/g, '\\x3C?')
  .replace(/<((?:script|style|html|head|body|iframe|div|span|table|thead|tbody|tr|th|td|img|p|h[1-6]|strong|em|br|hr|ul|ol|li|b|u)\b(?=[\s>/]))/gi, '\\x3C$1');

// Verify bundled JS parses cleanly in V8 before emitting index.html
new vm.Script(js);

const dangerousInJs = js.match(/<\/|<!--|<\?|<(?:script|style|html|head|body|iframe|!doctype|div|span|table|thead|tbody|tr|th|td|img|p|h[1-6]|strong|em|br|hr|ul|ol|li|b|u)\b(?=[\s>/])/gi);
if (dangerousInJs) {
  throw new Error(`Unsafe HTML sequence remained in GAS JS bundle: ${dangerousInJs.slice(0, 5).join(', ')}`);
}

// 3. Emit standalone Apps Script index.html (no type="module", no crossorigin, clean HTML5)
const errorGuardScript = `<script>
(function () {
  var shown = false;
  function showFallbackError(msg) {
    if (shown) return;
    var r = document.getElementById('root');
    if (!r) return;
    if (r.textContent && r.textContent.indexOf('Memuat Sistem Administrasi SMK YABOS') !== -1) {
      shown = true;
      r.innerHTML =
        '\\x3Cdiv style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F3F5F9;font-family:sans-serif;">' +
        '\\x3Cdiv style="max-width:520px;background:#fff;border:1px solid #fecaca;border-radius:16px;padding:20px;color:#991b1b;font-size:13px;line-height:1.5;">' +
        '\\x3Cb>Gagal memuat aplikasi SMK YABOS:\\x3C/b>\\x3Cbr/>' +
        String(msg || 'Terjadi kesalahan saat menjalankan skrip.').replace(/\\x3C/g, '&lt;') +
        '\\x3C/div>\\x3C/div>';
    }
  }
  window.addEventListener('error', function (e) {
    showFallbackError(e.message || (e.error && e.error.message) || 'Kesalahan JavaScript');
  });
  window.addEventListener('unhandledrejection', function (e) {
    showFallbackError((e.reason && (e.reason.message || e.reason)) || 'Kesalahan sistem');
  });
  setTimeout(function () {
    showFallbackError('Aplikasi tidak merespons di sandbox browser. Coba muat ulang halaman atau gunakan URL /exec dari Deployment Baru.');
  }, 8000);
})();
</script>`;

const finalHtml = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sistem Administrasi SMK YABOS</title>
  <style>
${cssContent}
  </style>
</head>
<body class="bg-[#F3F5F9] text-slate-900 antialiased">
  <div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#F3F5F9;font-family:sans-serif;color:#334155;font-size:14px;">Memuat Sistem Administrasi SMK YABOS...</div></div>
  ${errorGuardScript}
  <script>
${js}
  </script>
</body>
</html>
`;

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const outPath = path.join(outDir, 'index.html');
fs.writeFileSync(outPath, finalHtml, 'utf8');
const kb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
console.log(`Generated ${outPath} (${kb} KB, IIFE non-module, pure ASCII JS, no giant inline base64)`);
