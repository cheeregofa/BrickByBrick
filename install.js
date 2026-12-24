// 手機打開網頁時，先請大人把遊戲裝到桌面：從桌面打開是滿滿的橫畫面，聲音都先存在手機裡，不會慢。
// 只有 https 的網址裝得起來，所以同一個內網（http）的不會看到；電腦、已經從桌面打開的也不會。
(() => {
  const DAY = 864e5, ua = navigator.userAgent;
  const fromHome = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  if (!isSecureContext || !navigator.serviceWorker) return;
  // 有 files.json 才是放上網的那一份，自己電腦上試的不用存
  fetch('files.json', { method: 'HEAD', cache: 'no-cache' }).then(r => r.ok && navigator.serviceWorker.register('sw.js')).catch(() => { });
  if (fromHome) keepAll();
  else if (matchMedia('(pointer: coarse)').matches) offer();

  /// 從桌面打開的：趁空檔把全部的聲音存到手機，之後都不用等，沒有網路也能玩。
  /// 知道是用行動網路、開了省流量的就先不要；中間關掉，下次接著存。
  async function keepAll() {
    remember('added', 1);
    navigator.storage?.persist?.();
    const net = navigator.connection;
    if (!navigator.onLine || net?.saveData || net?.type === 'cellular') return;
    await navigator.serviceWorker.ready;
    await wait(12000); // 讓遊戲先開好
    const at = new URL('.', location).href, files = await (await fetch('files.json')).json();
    const have = new Set((await (await caches.open('bunny')).keys()).map(r => r.url));
    // 這次開遊戲用到的程式，加上全部的聲音、台詞、字型
    const used = performance.getEntriesByType('resource').map(r => r.name.split(/[?#]/)[0]).filter(u => files[u.slice(at.length)]);
    const todo = [...new Set([at + 'index.html', ...used, ...Object.keys(files).filter(f => f.startsWith('assets/')).map(f => at + f)])].filter(u => !have.has(u));
    let lost = 0;
    await Promise.all([1, 2, 3].map(async () => {
      for (let u; (u = todo.shift()) && lost < 3;) {
        try { await (await fetch(u, { priority: 'low' })).arrayBuffer(); lost = 0; } catch { lost++; }
        await wait(30);
      }
    }));
  }

  /// 請大人裝到桌面。說過「先直接玩」的，過一天才再問。
  function offer() {
    if (recall('added') || Date.now() - (+recall('addLater') || 0) < DAY) return;
    const iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const app = /\bLine\//i.test(ua) ? 'LINE' : /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB|Orca-Android/.test(ua) ? 'Facebook' : '';
    const share = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 6.5 12 3l4 3.5M8.5 10H6v11h12V10h-2.5"/></svg>';
    const steps = app ? [`按右上角的 <b>⋯</b> 或 <b>⋮</b>`, `選有「瀏覽器」三個字的那一項`, `在瀏覽器裡就可以裝了`]
      : iphone ? [`按網址旁邊的 <b>⋯</b>，再按「分享」${share}（沒有 ⋯ 的，直接按 ${share}）`, `往下滑，按「加入主畫面」`, `按「加入」，再從桌面點小兔子打開`]
        : [`按瀏覽器右上角的 <b>⋮</b>`, `選「安裝並建立捷徑」或「加到主畫面」`, `按「安裝」，再從桌面點小兔子打開`];

    const box = document.createElement('div');
    box.id = 'add';
    box.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="add-title">
      <img src="icons/Icon-192.png" alt="">
      <div>
        <h1 id="add-title">${app ? '請用手機的瀏覽器打開' : '先把遊戲裝到手機桌面'}</h1>
        <p>${app ? `在 ${app} 裡面玩，聲音容易慢，也裝不到桌面。` : '從桌面打開，畫面比較大，聲音也不會慢。'}</p>
        <ol hidden>${steps.map(s => `<li><span>${s}</span></li>`).join('')}</ol>
        <div class="go"><button type="button" class="yes">${app === 'LINE' ? '用瀏覽器打開' : app ? '怎麼打開？' : '裝到桌面'}</button><button type="button" class="no">先直接玩</button></div>
        ${app ? '' : '<small>從桌面第一次打開時，會把聲音都存到手機，大約 100 MB，連 Wi-Fi 比較好。</small>'}
      </div></div>`;
    const $ = s => box.querySelector(s), yes = $('.yes'), no = $('.no');
    let ask; // Android 說可以裝了，才有這個；按下去就會跳出系統的「安裝」
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      ask = e;
      // 按一下就能裝，不用看步驟了
      $('ol').hidden = true;
      yes.hidden = false;
    });
    addEventListener('appinstalled', () => {
      remember('added', 1);
      $('h1').textContent = '裝好了！';
      $('p').textContent = '回到手機桌面，點小兔子打開。';
      $('ol').hidden = yes.hidden = true;
      $('small').hidden = false;
      no.textContent = '好';
      box.hidden = false;
    });
    yes.addEventListener('click', async () => {
      // LINE 看到這個參數，就會改用手機的瀏覽器打開
      if (app === 'LINE') return location.assign('?openExternalBrowser=1');
      if (ask) {
        const it = ask;
        ask = null;
        it.prompt();
        if ((await it.userChoice).outcome === 'accepted') return;
      }
      $('ol').hidden = false;
      yes.hidden = true;
    });
    no.addEventListener('click', () => {
      box.hidden = true;
      remember('addLater', Date.now());
    });
    document.body.append(box);
    yes.focus();
  }

  function wait(ms) { return new Promise(ok => setTimeout(ok, ms)); }
  // 無痕視窗有時候不給存
  function recall(k) { try { return localStorage.getItem('bunny.' + k); } catch { return null; } }
  function remember(k, v) { try { localStorage.setItem('bunny.' + k, v); } catch { } }
})();
