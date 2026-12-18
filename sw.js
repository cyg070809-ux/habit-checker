// 서비스 워커: 앱 파일을 휴대폰에 저장해 두고, 인터넷이 없어도 앱이 열리게 함.
//
// 방식(stale-while-revalidate): 저장해 둔 파일로 바로 열고, 뒤에서 새 파일을 받아 저장해 둠.
// 그래서 코드를 고쳐 올리면 "다음번" 열 때 새 버전이 보임 (한 번 늦게 반영).
// 아래 FILES 목록에 파일을 추가/삭제했을 때만 CACHE 이름의 숫자를 올려 주세요 (v1 -> v2).
const CACHE = 'habit-checker-v1';
const FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

// 설치: 앱 파일을 미리 전부 저장
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});

// 활성화: 이름이 다른 예전 저장소는 지움
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
  ));
});

// 파일 요청: 저장본이 있으면 바로 주고, 동시에 새 파일을 받아 저장본을 갱신
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(request, { ignoreSearch: true });
    const fresh = fetch(request)
      .then(response => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => cached);   // 인터넷 없음: 저장본으로
    event.waitUntil(fresh);
    return cached || fresh;
  }));
});
