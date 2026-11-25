/**
 * Post-process Expo web export for PWA installability under /app/.
 * Run after: npx expo export -p web
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const publicDir = path.join(__dirname, '..', 'public');
const assetsDir = path.join(__dirname, '..', 'assets');

if (!fs.existsSync(dist)) {
  console.error('dist/ not found. Run expo export -p web first.');
  process.exit(1);
}

for (const name of ['manifest.json', 'sw.js', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.png']) {
  const src = path.join(publicDir, name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(dist, name));
  }
}

// Branded boot splash assets (before React mounts)
for (const [srcName, destName] of [
  ['brand-logo.png', 'brand-logo.png'],
  ['brand-wordmark.png', 'brand-wordmark.png'],
]) {
  const src = path.join(assetsDir, srcName);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(dist, destName));
  }
}

const indexPath = path.join(dist, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

if (!html.includes('rel="manifest"')) {
  html = html.replace(
    '</head>',
    [
      '  <link rel="manifest" href="/app/manifest.json" />',
      '  <meta name="theme-color" content="#F59E0B" />',
      '  <meta name="apple-mobile-web-app-capable" content="yes" />',
      '  <meta name="apple-mobile-web-app-status-bar-style" content="default" />',
      '  <meta name="apple-mobile-web-app-title" content="Inficart" />',
      '  <link rel="apple-touch-icon" href="/app/apple-touch-icon.png" />',
      '</head>',
    ].join('\n')
  );
}

if (!html.includes('id="inficart-boot"')) {
  const bootCss = [
    '<style id="inficart-boot-style">',
    '#inficart-boot{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;',
    'align-items:center;justify-content:center;gap:16px;background:#fff;',
    'font-family:system-ui,-apple-system,sans-serif;}',
    '#inficart-boot .stage{position:relative;width:140px;height:140px;display:flex;align-items:center;justify-content:center;}',
    '#inficart-boot .ring{position:absolute;width:108px;height:108px;border-radius:54px;border:3px solid #F59E0B;',
    'animation:ic-ring .9s .08s ease-out both;}',
    '#inficart-boot .mark{width:104px;height:104px;border-radius:26px;background:#fff;',
    'box-shadow:0 12px 32px rgba(15,23,42,.14);display:flex;align-items:center;justify-content:center;',
    'animation:ic-mark .85s cubic-bezier(.2,1.6,.3,1) both;}',
    '#inficart-boot .mark img{width:84px;height:84px;object-fit:contain;}',
    '#inficart-boot .item{position:absolute;top:10px;border:2px solid #fff;}',
    '#inficart-boot .item.a{width:16px;height:16px;border-radius:5px;background:#F59E0B;left:calc(50% - 26px);animation:ic-dropA .75s .28s ease both;}',
    '#inficart-boot .item.b{width:14px;height:14px;border-radius:7px;background:#FBBF24;left:calc(50% + 8px);animation:ic-dropB .75s .42s ease both;}',
    '#inficart-boot .item.c{width:12px;height:18px;border-radius:4px;background:#EA580C;left:calc(50% - 6px);animation:ic-dropC .75s .56s ease both;}',
    '#inficart-boot img.word{width:196px;height:auto;object-fit:contain;animation:ic-word .45s .9s cubic-bezier(.2,1.4,.3,1) both;}',
    '#inficart-boot p{margin:0;color:#64748B;font-size:15px;font-weight:600;animation:ic-tag .35s 1.12s cubic-bezier(.2,1.5,.3,1) both;}',
    '@keyframes ic-mark{0%{opacity:0;transform:scale(.2) rotate(-12deg)}55%{opacity:1;transform:scale(1.12) rotate(4deg)}70%{transform:scale(.96) rotate(-2deg) translateX(6px)}82%{transform:scale(1.03) rotate(1deg) translateX(-5px)}100%{opacity:1;transform:scale(1) rotate(0) translateX(0)}}',
    '@keyframes ic-ring{0%{opacity:0;transform:scale(.6)}30%{opacity:.55}100%{opacity:0;transform:scale(1.4)}}',
    '@keyframes ic-dropA{0%{opacity:0;transform:translate(-18px,-72px)}20%{opacity:1}70%{opacity:1;transform:translate(-18px,14px)}100%{opacity:0;transform:translate(-18px,14px)}}',
    '@keyframes ic-dropB{0%{opacity:0;transform:translate(16px,-84px)}20%{opacity:1}70%{opacity:1;transform:translate(16px,12px)}100%{opacity:0;transform:translate(16px,12px)}}',
    '@keyframes ic-dropC{0%{opacity:0;transform:translate(0,-96px)}20%{opacity:1}70%{opacity:1;transform:translate(0,16px)}100%{opacity:0;transform:translate(0,16px)}}',
    '@keyframes ic-word{from{opacity:0;transform:translateY(22px) scale(.92)}to{opacity:1;transform:translateY(0) scale(1)}}',
    '@keyframes ic-tag{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:scale(1)}}',
    'html,body{margin:0;background:#F1F5F9;min-height:100%;}',
    '#root,#main{min-height:100%;}',
    '</style>',
  ].join('');

  const bootHtml = [
    '<div id="inficart-boot" aria-busy="true" aria-label="Loading InfiCart">',
    '<div class="stage">',
    '<div class="ring" aria-hidden="true"></div>',
    '<div class="mark"><img src="/app/brand-logo.png" width="84" height="84" alt="" /></div>',
    '<div class="item a" aria-hidden="true"></div>',
    '<div class="item b" aria-hidden="true"></div>',
    '<div class="item c" aria-hidden="true"></div>',
    '</div>',
    '<img class="word" src="/app/brand-wordmark.png" width="196" height="70" alt="InfiCart" />',
    '<p>One cart, infinite choices.</p>',
    '</div>',
  ].join('');

  const bootScript = [
    '<script>',
    '(function(){',
    'function hide(){',
    'var el=document.getElementById("inficart-boot");',
    'var st=document.getElementById("inficart-boot-style");',
    'if(el&&el.parentNode)el.parentNode.removeChild(el);',
    'if(st&&st.parentNode)st.parentNode.removeChild(st);',
    '}',
    'var root=document.getElementById("root")||document.getElementById("main");',
    'if(root&&typeof MutationObserver!=="undefined"){',
    'var obs=new MutationObserver(function(){',
    'if(root.childNodes&&root.childNodes.length){obs.disconnect();hide();}',
    '});',
    'obs.observe(root,{childList:true,subtree:true});',
    '}',
    'window.addEventListener("load",function(){setTimeout(hide,8000);});',
    '})();',
    '</script>',
  ].join('');

  if (html.includes('</head>')) {
    html = html.replace('</head>', bootCss + '\n</head>');
  }
  if (html.includes('<body>')) {
    html = html.replace('<body>', '<body>\n' + bootHtml);
  } else if (html.includes('<body ')) {
    html = html.replace(/<body([^>]*)>/, '<body$1>\n' + bootHtml);
  }
  html = html.replace('</body>', bootScript + '\n</body>');
}

if (!html.includes('serviceWorker.register')) {
  html = html.replace(
    '</body>',
    [
      '<script>',
      "if ('serviceWorker' in navigator) {",
      "  window.addEventListener('load', function () {",
      "    navigator.serviceWorker.register('/app/sw.js?v=6').catch(function () {});",
      '  });',
      '}',
      '</script>',
      '</body>',
    ].join('\n')
  );
} else {
  html = html.replace(/sw\.js\?v=\d+/g, 'sw.js?v=6');
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('PWA post-process complete:', dist);
