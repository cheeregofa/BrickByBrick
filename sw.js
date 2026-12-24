// 把遊戲留在手機裡：用過的檔案存起來，下次不用再抓，沒有網路也能玩。只有 https 的網址有用。
//
// files.json 是這一版每個檔案的指紋，tool/pages.py 打包時算的。每次打開先看一眼：指紋變了的丟掉重抓，
// 沒變的繼續用，所以換了新版，重新打開就是新的，也不用全部重抓。
const BOX = 'bunny', LIST = 'files.json', home = self.registration.scope;
let files; // 檔名 → 指紋

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || !q.url.startsWith(home)) return;
  if (q.mode === 'navigate') files = look();
  e.respondWith(give(e, q));
});

/// 有沒有新版。沒有網路、等超過四秒，就照上次的。
async function look() {
  const box = await caches.open(BOX), kept = await box.match(home + LIST), before = kept ? await kept.json() : {};
  let now;
  try {
    const r = await Promise.race([fetch(home + LIST, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(no, 4000))]);
    if (r.ok) now = await r.json();
  } catch { }
  if (!now) return before;
  const old = Object.keys(before).filter(f => before[f] !== now[f]);
  await Promise.all(old.map(f => box.delete(home + f)));
  const same = !old.length && Object.keys(before).length === Object.keys(now).length;
  if (!same) await box.put(home + LIST, new Response(JSON.stringify(now), { headers: { 'content-type': 'application/json' } }));
  return now;
}

async function give(e, q) {
  const list = await (files ??= look());
  const file = decodeURIComponent(new URL(q.url).pathname).slice(new URL(home).pathname.length) || 'index.html';
  if (!list[file]) return fetch(q);
  const box = await caches.open(BOX), have = await box.match(home + file);
  if (have) return have;
  const got = await fetch(home + file, { cache: 'no-cache' });
  if (got.ok) e.waitUntil(keep(box, file, list[file], got.clone()));
  return got;
}

/// 指紋對了才存。剛換新版的十分鐘內，網站有時候還會給舊的。
async function keep(box, file, print, got) {
  const copy = got.clone(), bytes = new Uint8Array(await crypto.subtle.digest('SHA-1', await got.arrayBuffer()));
  const mine = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, print.length);
  if (mine === print) await box.put(home + file, copy).catch(() => { }); // 手機滿了就不存
}
