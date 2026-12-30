// 版本號:以後更新程式內容時,把下面的字串改成新的版號(例如 'cpb-cache-v76'),
// 手機上的舊快取才會被換掉、抓到新版本。不改版本號的話,使用者可能會一直看到舊版畫面。
const CACHE_NAME = 'cpb-cache-v76';
// 同一個網域（ecictechdiv.github.io）底下的工具共用同一個快取空間，
// 清舊快取時只能清「自己的」（名稱開頭相同的），不能動到工具箱存好的 PDF 或其他工具的離線檔。
const CACHE_PREFIX = 'cpb-cache-v';

// 只預先快取「自己網域下」的檔案。外部 CDN 腳本(tailwind、html2canvas)不放進這裡預先抓取——
// no-cors 模式抓回來的是「不透明回應」,連狀態碼都讀不到,沒辦法確認真的抓成功還是抓到錯誤頁,
// 萬一悄悄快取到一個壞掉的版本,會連帶讓「下載工單」這類依賴 html2canvas 的功能不會有任何
// 錯誤訊息、直接失效,卻很難查出原因。改成讓它們照瀏覽器原本的方式在真正用到時抓取、
// 交給下面的 fetch 事件順手快取,風險小很多。
const APP_SHELL = [
  './',
  './index.html',
  './data.js',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// 安裝階段:把工具本身的檔案先存一份進手機的快取,離線時才有東西可以用
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) => {
            // 單一資源快取失敗不該讓整個安裝失敗
            console.warn('Service worker: failed to cache', url, err);
          })
        )
      );
    })
  );
  self.skipWaiting();
});

// 啟用階段:清掉舊版本留下的快取,避免佔用空間、也避免讀到過期檔案
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// 請求攔截:快取優先(cache-first)——先看手機裡有沒有存過,有的話直接用(離線也能開),
// 沒有的話才去網路上抓,抓到了順便存一份起來,下次離線也能用
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;

      return fetch(event.request)
        .then((response) => {
          // 只快取「有效回應」,避免把錯誤頁面也存進去
          const shouldCache = response && (response.status === 200 || response.type === 'opaque');
          if (shouldCache) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return response;
        })
        .catch(() => {
          // 離線且快取裡也沒有的情況(例如第一次開就沒網路):
          // 至少把 index.html 擋回去,而不是整個白屏
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
        });
    })
  );
});
