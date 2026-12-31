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
    'align-items:center;justify-content:center;gap:12px;background:#fff;',
    'font-family:system-ui,-apple-system,sans-serif;}',
    '#inficart-boot .logo{width:72px;height:72px;object-fit:contain;}',
    '#inficart-boot img.word{width:196px;height:auto;object-fit:contain;}',
    '#inficart-boot p{margin:0;color:#64748B;font-size:15px;font-weight:600;}',
    'html,body{margin:0;background:#F1F5F9;min-height:100%;}',
    '#root,#main{min-height:100%;}',
    '</style>',
  ].join('');

  const bootHtml = [
    '<div id="inficart-boot" aria-busy="true" aria-label="Loading InfiCart">',
    '<img class="logo" src="/app/brand-logo.png" width="72" height="72" alt="" />',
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

if (!html.includes('inficart-open-group-join')) {
  const openJoinScript = [
    '<script id="inficart-open-group-join">',
    '(function(){',
    'var href=location.href;',
    'var m=href.match(/\\/join\\/([A-Za-z0-9]+)/)||href.match(/[?&]join=([A-Za-z0-9]+)/)||href.match(/#\\/join\\/([A-Za-z0-9]+)/);',
    'if(!m)return;',
    'if(!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent))return;',
    'if(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)return;',
    'var token=m[1];',
    'var stayKey="inficart-stay-web-"+token;',
    'try{if(sessionStorage.getItem(stayKey)==="1")return;sessionStorage.setItem(stayKey,"1");}catch(e){}',
    'var fallback=location.href;',
    'if(/Android/i.test(navigator.userAgent)){',
    'location.href="intent://join/"+token+"#Intent;scheme=nowastemart;package=com.nowastemart.customer;S.browser_fallback_url="+encodeURIComponent(fallback)+";end";',
    '}else{',
    'location.href="nowastemart://join/"+token;',
    '}',
    '})();',
    '</script>',
  ].join('');
  html = html.replace('</body>', openJoinScript + '\n</body>');
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('PWA post-process complete:', dist);
