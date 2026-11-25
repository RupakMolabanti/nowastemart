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
    'align-items:center;justify-content:center;gap:12px;background:#fff;overflow:hidden;',
    'font-family:system-ui,-apple-system,sans-serif;}',
    '#inficart-boot .stage{position:relative;width:280px;height:200px;display:flex;align-items:center;justify-content:center;}',
    '#inficart-boot .shadow{position:absolute;bottom:28px;width:72px;height:14px;border-radius:7px;',
    'background:rgba(15,23,42,.18);animation:ic-shadow 3.2s ease both;}',
    '#inficart-boot .cart{width:96px;height:96px;border-radius:24px;background:#fff;z-index:1;',
    'box-shadow:0 12px 28px rgba(15,23,42,.14);display:flex;align-items:center;justify-content:center;',
    'animation:ic-cart 3.2s ease both;}',
    '#inficart-boot .cart img{width:78px;height:78px;object-fit:contain;}',
    '#inficart-boot .product{position:absolute;font-size:36px;line-height:1;z-index:2;pointer-events:none;}',
    '#inficart-boot .product.apple{animation:ic-apple 3.2s ease both;}',
    '#inficart-boot .product.milk{animation:ic-milk 3.2s ease both;}',
    '#inficart-boot .product.bread{animation:ic-bread 3.2s ease both;}',
    '#inficart-boot .product.cheese{animation:ic-cheese 3.2s ease both;}',
    '#inficart-boot img.word{width:196px;height:auto;object-fit:contain;animation:ic-word .45s 2.9s ease-out both;}',
    '#inficart-boot p{margin:0;color:#64748B;font-size:15px;font-weight:600;animation:ic-tag .35s 3.12s ease-out both;}',
    '@keyframes ic-shadow{0%{opacity:0;transform:translateX(-180px)}5%{opacity:.4}13%{transform:translateX(-56px)}22%{transform:translateX(-56px) scaleX(1.08)}35%{transform:translateX(60px)}44%{transform:translateX(60px) scaleX(1.08)}56%{transform:translateX(-12px)}65%{transform:translateX(-12px) scaleX(1.08)}76%{transform:translateX(32px)}85%{transform:translateX(32px) scaleX(1.08)}94%,100%{opacity:.4;transform:translateX(0) scaleX(1)}}',
    '@keyframes ic-cart{0%{opacity:0;transform:translateX(-180px) rotate(-8deg) scale(.9)}5%{opacity:1}13%{transform:translateX(-56px) rotate(0) scale(1)}18%{transform:translateX(-56px) translateY(8px) scale(1.06)}22%{transform:translateX(-56px) translateY(0) scale(1)}35%{transform:translateX(60px) rotate(5deg)}40%{transform:translateX(60px) translateY(8px) rotate(0) scale(1.06)}44%{transform:translateX(60px) translateY(0) scale(1)}56%{transform:translateX(-12px) rotate(-4deg)}61%{transform:translateX(-12px) translateY(8px) rotate(0) scale(1.06)}65%{transform:translateX(-12px) translateY(0) scale(1)}76%{transform:translateX(32px) rotate(4deg)}81%{transform:translateX(32px) translateY(8px) rotate(0) scale(1.06)}85%{transform:translateX(32px) translateY(0) scale(1)}94%{transform:translateX(0) scale(1.04)}100%{opacity:1;transform:translateX(0) scale(1)}}',
    '@keyframes ic-apple{0%,3%{opacity:0;transform:translate(-56px,-100px) scale(.65)}5%{opacity:1;transform:translate(-56px,-88px) scale(1)}8%{transform:translate(-50px,-96px) rotate(9deg)}11%{transform:translate(-62px,-86px) rotate(-8deg)}16%{opacity:1;transform:translate(-56px,14px) rotate(0) scale(1)}20%{opacity:0;transform:translate(-56px,28px) scale(.12)}100%{opacity:0;transform:translate(-56px,28px) scale(.12)}}',
    '@keyframes ic-milk{0%,24%{opacity:0;transform:translate(60px,-100px) scale(.65)}26%{opacity:1;transform:translate(60px,-88px) scale(1)}29%{transform:translate(66px,-96px) rotate(-8deg)}32%{transform:translate(54px,-86px) rotate(8deg)}38%{opacity:1;transform:translate(60px,14px) rotate(0) scale(1)}42%{opacity:0;transform:translate(60px,28px) scale(.12)}100%{opacity:0;transform:translate(60px,28px) scale(.12)}}',
    '@keyframes ic-bread{0%,45%{opacity:0;transform:translate(-12px,-100px) scale(.65)}47%{opacity:1;transform:translate(-12px,-88px) scale(1)}50%{transform:translate(-6px,-96px) rotate(8deg)}53%{transform:translate(-18px,-86px) rotate(-7deg)}59%{opacity:1;transform:translate(-12px,14px) rotate(0) scale(1)}63%{opacity:0;transform:translate(-12px,28px) scale(.12)}100%{opacity:0;transform:translate(-12px,28px) scale(.12)}}',
    '@keyframes ic-cheese{0%,66%{opacity:0;transform:translate(32px,-100px) scale(.65)}68%{opacity:1;transform:translate(32px,-88px) scale(1)}71%{transform:translate(38px,-96px) rotate(-9deg)}74%{transform:translate(26px,-86px) rotate(7deg)}79%{opacity:1;transform:translate(32px,14px) rotate(0) scale(1)}83%{opacity:0;transform:translate(32px,28px) scale(.12)}100%{opacity:0;transform:translate(32px,28px) scale(.12)}}',
    '@keyframes ic-word{from{opacity:0;transform:translateY(22px) scale(.9)}to{opacity:1;transform:translateY(0) scale(1)}}',
    '@keyframes ic-tag{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}',
    'html,body{margin:0;background:#F1F5F9;min-height:100%;}',
    '#root,#main{min-height:100%;}',
    '</style>',
  ].join('');

  const bootHtml = [
    '<div id="inficart-boot" aria-busy="true" aria-label="Loading InfiCart">',
    '<div class="stage">',
    '<div class="shadow" aria-hidden="true"></div>',
    '<div class="product apple" aria-hidden="true">🍎</div>',
    '<div class="product milk" aria-hidden="true">🥛</div>',
    '<div class="product bread" aria-hidden="true">🥖</div>',
    '<div class="product cheese" aria-hidden="true">🧀</div>',
    '<div class="cart"><img src="/app/brand-logo.png" width="78" height="78" alt="" /></div>',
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
