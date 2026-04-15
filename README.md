# 오늘 너야

수업 중 랜덤 추첨용 개인 웹앱. 설치 없이 브라우저에서 바로 실행. 데이터는 localStorage에 저장되고 서버는 필요 없어.

## 폴더 구조
```
today-is-you/
├─ index.html            # 엔트리
├─ styles.css            # 스타일 (반응형)
├─ app.js                # SPA 로직 (라우팅/상태/추첨 애니메이션)
├─ manifest.webmanifest  # PWA 매니페스트 (아이콘은 inline SVG)
└─ README.md
```

## 실행 방법

가장 간단한 방법은 `index.html`을 브라우저로 그냥 여는 거야. 단, 일부 브라우저는 `file://`에서 module import가 막히는 경우가 있으니 안 열리면 아래처럼 로컬 서버로 띄우면 돼.

**방법 1 — 파이썬**
```bash
cd today-is-you
python3 -m http.server 5173
# 브라우저에서 http://localhost:5173
```

**방법 2 — Node (npx)**
```bash
cd today-is-you
npx serve .
```

**방법 3 — VS Code**: Live Server 확장으로 `index.html` 우클릭 → Open with Live Server.

## 주요 기능 요약

- 리스트 관리: 이름 붙여넣기 / 번호 모드(예: 1~30번) / 여러 반 저장
- 추첨: 슬롯머신 + 카드 플립 + 룰렛 감속을 섞은 약 3초 모션, 끝 직전 멈칫 효과
- 공정성: `crypto.getRandomValues` 기반 랜덤 (편향 없음)
- 옵션: 전체 대상 / 미추첨만 / 체크 제외, 효과음·진동 토글
- 기록: 최근 추첨, 오늘 횟수, 누적 횟수
- 예외 처리: 빈 리스트 / 1명만 남음 / 전원 완료 메시지
- 반응형: 모바일은 하단 CTA, PC는 넓은 그리드

## 추후 PWA로 확장

`manifest.webmanifest`가 이미 연결돼 있어. 서비스워커가 필요하면 `sw.js`를 폴더에 추가하면 자동 등록돼 (app.js에 준비됨).

예시 `sw.js`:
```js
const CACHE = "today-is-you-v1";
const ASSETS = ["./", "./index.html", "./styles.css", "./app.js", "./manifest.webmanifest"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});
self.addEventListener("fetch", e => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
```

## 데이터 초기화

개발자도구 콘솔에서:
```js
localStorage.removeItem("today-is-you:v1"); location.reload();
```
