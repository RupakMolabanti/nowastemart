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
    'align-items:center;justify-content:center;gap:14px;background:#fff;overflow:hidden;',
    'font-family:system-ui,-apple-system,sans-serif;}',
    '#inficart-boot .stage{position:relative;width:180px;height:180px;display:flex;align-items:center;justify-content:center;}',
    '#inficart-boot .glow{position:absolute;width:150px;height:150px;border-radius:75px;background:rgba(245,158,11,.28);',
    'animation:ic-glow 1.2s ease-out both,ic-bob 1.4s 1.5s ease-in-out infinite;}',
    '#inficart-boot .ring{position:absolute;width:112px;height:112px;border-radius:56px;border:3px solid #F59E0B;}',
    '#inficart-boot .ring.inner{animation:ic-ring .9s .06s ease-out both;}',
    '#inficart-boot .ring.outer{border-color:#FB923C;border-width:2px;animation:ic-ring2 1s .22s ease-out both;}',
    '#inficart-boot .mark{width:104px;height:104px;border-radius:26px;background:#fff;',
    'box-shadow:0 14px 36px rgba(15,23,42,.16);display:flex;align-items:center;justify-content:center;',
    'animation:ic-mark .95s cubic-bezier(.15,1.55,.3,1) both,ic-bob 1.4s 1.5s ease-in-out infinite;}',
    '#inficart-boot .mark img{width:84px;height:84px;object-fit:contain;}',
    '#inficart-boot .item{position:absolute;border:2px solid #fff;}',
    '#inficart-boot .item.a{width:18px;height:18px;border-radius:6px;background:#F59E0B;animation:ic-flyA .72s .26s both;}',
    '#inficart-boot .item.b{width:16px;height:16px;border-radius:8px;background:#FBBF24;animation:ic-flyB .72s .4s both;}',
    '#inficart-boot .item.c{width:14px;height:20px;border-radius:5px;background:#EA580C;animation:ic-flyC .72s .52s both;}',
    '#inficart-boot .item.d{width:20px;height:12px;border-radius:6px;background:#34D399;animation:ic-flyD .72s .64s both;}',
    '#inficart-boot .item.e{width:14px;height:14px;border-radius:4px;background:#60A5FA;animation:ic-flyE .72s .76s both;}',
    '#inficart-boot .spark{position:absolute;width:8px;height:8px;border-radius:4px;}',
    '#inficart-boot .spark.s0{background:#F59E0B;animation:ic-spark .65s .98s both;--dx:42px;--dy:0}',
    '#inficart-boot .spark.s1{background:#FBBF24;animation:ic-spark .65s 1s both;--dx:21px;--dy:36px}',
    '#inficart-boot .spark.s2{background:#FB923C;animation:ic-spark .65s 1.02s both;--dx:-21px;--dy:36px}',
    '#inficart-boot .spark.s3{background:#FDE68A;animation:ic-spark .65s 1.04s both;--dx:-42px;--dy:0}',
    '#inficart-boot .spark.s4{background:#34D399;animation:ic-spark .65s 1.06s both;--dx:-21px;--dy:-36px}',
    '#inficart-boot .spark.s5{background:#60A5FA;animation:ic-spark .65s 1.08s both;--dx:21px;--dy:-36px}',
    '#inficart-boot img.word{width:196px;height:auto;object-fit:contain;animation:ic-word .5s 1.1s cubic-bezier(.2,1.7,.3,1) both;}',
    '#inficart-boot p{margin:0;color:#64748B;font-size:15px;font-weight:600;animation:ic-tag .4s 1.32s cubic-bezier(.2,1.7,.3,1) both;}',
    '@keyframes ic-glow{0%{opacity:0;transform:scale(.4)}35%{opacity:.55;transform:scale(1.05)}100%{opacity:.28;transform:scale(1.15)}}',
    '@keyframes ic-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}',
    '@keyframes ic-mark{0%{opacity:0;transform:translateY(48px) scale(.05) rotate(-28deg)}55%{opacity:1;transform:translateY(-6px) scale(1.14) rotate(6deg)}72%{transform:translateY(3px) scale(.94) rotate(-3deg) translateX(8px)}86%{transform:translateY(-1px) scale(1.04) rotate(2deg) translateX(-6px)}100%{opacity:1;transform:translateY(0) scale(1) rotate(0) translateX(0)}}',
    '@keyframes ic-ring{0%{opacity:0;transform:scale(.4)}25%{opacity:.7}100%{opacity:0;transform:scale(1.55)}}',
    '@keyframes ic-ring2{0%{opacity:0;transform:scale(.4)}25%{opacity:.55}100%{opacity:0;transform:scale(1.85)}}',
    '@keyframes ic-flyA{0%{opacity:0;transform:translate(-70px,-110px) scale(.35) rotate(-220deg)}18%{opacity:1}55%{transform:translate(-20px,6px) scale(1.25) rotate(-20deg)}72%{transform:translate(-20px,12px) scale(.85) rotate(8deg)}85%{opacity:1;transform:translate(-20px,10px) scale(1) rotate(0)}100%{opacity:0;transform:translate(-20px,20px) scale(.3)}}',
    '@keyframes ic-flyB{0%{opacity:0;transform:translate(74px,-120px) scale(.35) rotate(250deg)}18%{opacity:1}55%{transform:translate(18px,4px) scale(1.25) rotate(24deg)}72%{transform:translate(18px,10px) scale(.85) rotate(-6deg)}85%{opacity:1;transform:translate(18px,8px) scale(1) rotate(0)}100%{opacity:0;transform:translate(18px,18px) scale(.3)}}',
    '@keyframes ic-flyC{0%{opacity:0;transform:translate(-8px,-140px) scale(.35) rotate(120deg)}18%{opacity:1}55%{transform:translate(-2px,8px) scale(1.3) rotate(-12deg)}72%{transform:translate(-2px,16px) scale(.8) rotate(4deg)}85%{opacity:1;transform:translate(-2px,14px) scale(1) rotate(0)}100%{opacity:0;transform:translate(-2px,24px) scale(.3)}}',
    '@keyframes ic-flyD{0%{opacity:0;transform:translate(-96px,-40px) scale(.35) rotate(-320deg)}18%{opacity:1}55%{transform:translate(-26px,12px) scale(1.25) rotate(-18deg)}72%{transform:translate(-26px,20px) scale(.85) rotate(6deg)}85%{opacity:1;transform:translate(-26px,18px) scale(1) rotate(0)}100%{opacity:0;transform:translate(-26px,28px) scale(.3)}}',
    '@keyframes ic-flyE{0%{opacity:0;transform:translate(98px,-28px) scale(.35) rotate(300deg)}18%{opacity:1}55%{transform:translate(24px,10px) scale(1.25) rotate(16deg)}72%{transform:translate(24px,18px) scale(.85) rotate(-4deg)}85%{opacity:1;transform:translate(24px,16px) scale(1) rotate(0)}100%{opacity:0;transform:translate(24px,26px) scale(.3)}}',
    '@keyframes ic-spark{0%{opacity:0;transform:translate(0,0) scale(.2)}25%{opacity:1;transform:translate(calc(var(--dx)*.35),calc(var(--dy)*.35)) scale(1.25)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.2)}}',
    '@keyframes ic-word{0%{opacity:0;transform:translateY(36px) scale(.7)}100%{opacity:1;transform:translateY(0) scale(1)}}',
    '@keyframes ic-tag{0%{opacity:0;transform:scale(.7) rotate(-6deg)}100%{opacity:1;transform:scale(1) rotate(0)}}',
    'html,body{margin:0;background:#F1F5F9;min-height:100%;}',
    '#root,#main{min-height:100%;}',
    '</style>',
  ].join('');

  const bootHtml = [
    '<div id="inficart-boot" aria-busy="true" aria-label="Loading InfiCart">',
    '<div class="stage">',
    '<div class="glow" aria-hidden="true"></div>',
    '<div class="ring outer" aria-hidden="true"></div>',
    '<div class="ring inner" aria-hidden="true"></div>',
    '<div class="mark"><img src="/app/brand-logo.png" width="84" height="84" alt="" /></div>',
    '<div class="item a" aria-hidden="true"></div>',
    '<div class="item b" aria-hidden="true"></div>',
    '<div class="item c" aria-hidden="true"></div>',
    '<div class="item d" aria-hidden="true"></div>',
    '<div class="item e" aria-hidden="true"></div>',
    '<div class="spark s0" aria-hidden="true"></div>',
    '<div class="spark s1" aria-hidden="true"></div>',
    '<div class="spark s2" aria-hidden="true"></div>',
    '<div class="spark s3" aria-hidden="true"></div>',
    '<div class="spark s4" aria-hidden="true"></div>',
    '<div class="spark s5" aria-hidden="true"></div>',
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
