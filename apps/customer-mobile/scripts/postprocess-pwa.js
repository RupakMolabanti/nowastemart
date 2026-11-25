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
    'align-items:center;justify-content:center;gap:10px;background:#fff;overflow:hidden;',
    'font-family:system-ui,-apple-system,sans-serif;}',
    '#inficart-boot .stage{position:relative;width:300px;height:210px;display:flex;align-items:center;justify-content:center;}',
    '#inficart-boot .ground{position:absolute;bottom:36px;left:24px;right:24px;height:2px;border-radius:1px;background:rgba(148,163,184,.45)}',
    '#inficart-boot .cart{position:absolute;width:72px;height:56px;opacity:0;z-index:3}',
    '#inficart-boot .cart.trail{z-index:1}',
    '#inficart-boot .cart .handle{position:absolute;right:-2px;top:4px;width:18px;height:22px;border-top:3px solid #1E293B;border-right:3px solid #1E293B;border-top-right-radius:10px}',
    '#inficart-boot .cart .basket{position:absolute;left:4px;top:10px;width:48px;height:28px}',
    '#inficart-boot .cart .rim{position:absolute;top:0;left:0;right:0;height:3px;border-radius:2px;background:#F59E0B}',
    '#inficart-boot .cart .bar{position:absolute;top:4px;width:3px;height:18px;border-radius:1px;background:#1E293B}',
    '#inficart-boot .cart .bar.b1{left:8px}#inficart-boot .cart .bar.b2{left:20px}#inficart-boot .cart .bar.b3{left:32px}',
    '#inficart-boot .cart .base{position:absolute;bottom:0;left:0;right:0;height:4px;border-radius:2px;background:#1E293B}',
    '#inficart-boot .wheel{position:absolute;bottom:0;width:16px;height:16px;border-radius:8px;border:2.5px solid #1E293B;background:#F8FAFC;display:flex;align-items:center;justify-content:center}',
    '#inficart-boot .wheel.back{left:8px}#inficart-boot .wheel.front{left:36px}',
    '#inficart-boot .wheel .hub{width:4px;height:4px;border-radius:2px;background:#F59E0B;z-index:1}',
    '#inficart-boot .wheel .spoke-h{position:absolute;width:10px;height:2px;background:#94A3B8;border-radius:1px}',
    '#inficart-boot .wheel .spoke-v{position:absolute;width:2px;height:10px;background:#94A3B8;border-radius:1px}',
    '#inficart-boot .product{position:absolute;width:32px;height:32px;opacity:0;z-index:2}',
    '#inficart-boot .apple-body{position:absolute;left:5px;top:8px;width:22px;height:22px;border-radius:11px;background:#EF4444}',
    '#inficart-boot .apple-leaf{position:absolute;top:2px;right:6px;width:10px;height:7px;border-radius:6px;background:#4ADE80;transform:rotate(28deg)}',
    '#inficart-boot .apple-stem{position:absolute;top:4px;left:15px;width:2px;height:5px;border-radius:1px;background:#78716C}',
    '#inficart-boot .milk-carton{position:absolute;left:7px;top:3px;width:18px;height:26px;border-radius:3px;background:#F8FAFC;border:1.5px solid #CBD5E1;overflow:hidden}',
    '#inficart-boot .milk-cap{width:10px;height:5px;margin:2px auto 0;border-radius:1px;background:#94A3B8}',
    '#inficart-boot .milk-band{margin-top:4px;width:100%;height:7px;background:#38BDF8}',
    '#inficart-boot .bread-loaf{position:absolute;left:2px;top:8px;width:28px;height:16px;border-radius:8px;background:#D97706}',
    '#inficart-boot .bread-shine{position:absolute;left:9px;top:11px;width:14px;height:4px;border-radius:2px;background:#FBBF24}',
    '#inficart-boot .cheese-wedge{position:absolute;left:2px;top:5px;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-bottom:22px solid #FBBF24}',
    '#inficart-boot .cheese-hole{position:absolute;border-radius:50%;background:#F59E0B}',
    '#inficart-boot .cheese-hole.a{width:5px;height:5px;top:14px;left:10px}',
    '#inficart-boot .cheese-hole.b{width:4px;height:4px;top:20px;left:16px}',
    '#inficart-boot .logo{width:56px;height:56px;object-fit:contain;animation:ic-logo .4s 3s ease-out both}',
    '#inficart-boot img.word{width:196px;height:auto;object-fit:contain;animation:ic-word .4s 3s ease-out both}',
    '#inficart-boot p{margin:0;color:#64748B;font-size:15px;font-weight:600;animation:ic-tag .3s 3.25s ease-out both}',
    '#inficart-boot .cart.main{animation:ic-cart 3.2s ease both}',
    '#inficart-boot .cart.trail.t1{animation:ic-trail1 3.2s ease both}',
    '#inficart-boot .cart.trail.t2{animation:ic-trail2 3.2s ease both}',
    '#inficart-boot .cart.main .wheel{animation:ic-spin 3.2s linear both}',
    '#inficart-boot .product.apple{animation:ic-apple 3.2s ease both}',
    '#inficart-boot .product.milk{animation:ic-milk 3.2s ease both}',
    '#inficart-boot .product.bread{animation:ic-bread 3.2s ease both}',
    '#inficart-boot .product.cheese{animation:ic-cheese 3.2s ease both}',
    '@keyframes ic-cart{0%{opacity:0;transform:translateX(-200px)}4%{opacity:1}13%{transform:translateX(-72px)}18%{transform:translateX(-72px) translateY(5px)}21%{transform:translateX(-72px) translateY(0)}36%{transform:translateX(78px)}41%{transform:translateX(78px) translateY(5px)}44%{transform:translateX(78px) translateY(0)}58%{transform:translateX(-18px)}63%{transform:translateX(-18px) translateY(5px)}66%{transform:translateX(-18px) translateY(0)}79%{transform:translateX(40px)}84%{transform:translateX(40px) translateY(5px)}87%{transform:translateX(40px) translateY(0)}96%,100%{opacity:1;transform:translateX(0)}}',
    '@keyframes ic-trail1{0%{opacity:0;transform:translateX(-200px)}4%{opacity:.3}16%{transform:translateX(-72px)}39%{transform:translateX(78px)}61%{transform:translateX(-18px)}82%{transform:translateX(40px)}94%{opacity:.3;transform:translateX(0)}100%{opacity:0;transform:translateX(0)}}',
    '@keyframes ic-trail2{0%{opacity:0;transform:translateX(-200px)}5%{opacity:.15}19%{transform:translateX(-72px)}42%{transform:translateX(78px)}64%{transform:translateX(-18px)}85%{transform:translateX(40px)}94%{opacity:.15;transform:translateX(0)}100%{opacity:0;transform:translateX(0)}}',
    '@keyframes ic-spin{from{transform:rotate(0deg)}to{transform:rotate(1080deg)}}',
    '@keyframes ic-apple{0%,2%{opacity:0;transform:translate(-72px,-92px) scale(.7)}4%{opacity:1;transform:translate(-72px,-86px) scale(1)}8%{transform:translate(-66px,-96px)}11%{transform:translate(-78px,-88px)}16%{opacity:1;transform:translate(-72px,22px) scale(1)}20%{opacity:0;transform:translate(-72px,34px) scale(.1)}100%{opacity:0}}',
    '@keyframes ic-milk{0%,24%{opacity:0;transform:translate(78px,-92px) scale(.7)}26%{opacity:1;transform:translate(78px,-86px) scale(1)}30%{transform:translate(84px,-96px)}33%{transform:translate(72px,-88px)}39%{opacity:1;transform:translate(78px,22px) scale(1)}43%{opacity:0;transform:translate(78px,34px) scale(.1)}100%{opacity:0}}',
    '@keyframes ic-bread{0%,46%{opacity:0;transform:translate(-18px,-92px) scale(.7)}48%{opacity:1;transform:translate(-18px,-86px) scale(1)}52%{transform:translate(-12px,-96px)}55%{transform:translate(-24px,-88px)}61%{opacity:1;transform:translate(-18px,22px) scale(1)}65%{opacity:0;transform:translate(-18px,34px) scale(.1)}100%{opacity:0}}',
    '@keyframes ic-cheese{0%,68%{opacity:0;transform:translate(40px,-92px) scale(.7)}70%{opacity:1;transform:translate(40px,-86px) scale(1)}74%{transform:translate(46px,-96px)}77%{transform:translate(34px,-88px)}82%{opacity:1;transform:translate(40px,22px) scale(1)}86%{opacity:0;transform:translate(40px,34px) scale(.1)}100%{opacity:0}}',
    '@keyframes ic-logo{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:scale(1)}}',
    '@keyframes ic-word{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}',
    '@keyframes ic-tag{from{opacity:0}to{opacity:1}}',
    'html,body{margin:0;background:#F1F5F9;min-height:100%;}',
    '#root,#main{min-height:100%;}',
    '</style>',
  ].join('');

  const cartInner = [
    '<div class="handle"></div><div class="basket"><div class="rim"></div>',
    '<div class="bar b1"></div><div class="bar b2"></div><div class="bar b3"></div><div class="base"></div></div>',
    '<div class="wheel back"><div class="spoke-h"></div><div class="spoke-v"></div><div class="hub"></div></div>',
    '<div class="wheel front"><div class="spoke-h"></div><div class="spoke-v"></div><div class="hub"></div></div>',
  ].join('');

  const bootHtml = [
    '<div id="inficart-boot" aria-busy="true" aria-label="Loading InfiCart">',
    '<div class="stage">',
    '<div class="ground" aria-hidden="true"></div>',
    '<div class="cart trail t2" aria-hidden="true">' + cartInner + '</div>',
    '<div class="cart trail t1" aria-hidden="true">' + cartInner + '</div>',
    '<div class="product apple" aria-hidden="true"><div class="apple-leaf"></div><div class="apple-stem"></div><div class="apple-body"></div></div>',
    '<div class="product milk" aria-hidden="true"><div class="milk-carton"><div class="milk-cap"></div><div class="milk-band"></div></div></div>',
    '<div class="product bread" aria-hidden="true"><div class="bread-loaf"></div><div class="bread-shine"></div></div>',
    '<div class="product cheese" aria-hidden="true"><div class="cheese-wedge"></div><div class="cheese-hole a"></div><div class="cheese-hole b"></div></div>',
    '<div class="cart main" aria-hidden="true">' + cartInner + '</div>',
    '</div>',
    '<img class="logo" src="/app/brand-logo.png" width="56" height="56" alt="" />',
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
