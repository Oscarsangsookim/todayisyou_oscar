// 오늘 너야 — 교실용 랜덤 추첨 웹앱
// 단일 SPA, localStorage 기반, PWA 확장 여지.

/* ────────────────────────────────────────────
 *  Storage
 * ────────────────────────────────────────── */
const STORE_KEY = "today-is-you:v1";

const defaultState = () => ({
  lists: [
    {
      id: uid(),
      name: "2학년 3반",
      mode: "name", // "name" | "number"
      students: [
        "김철수","이영희","박민수","정다은","최서준",
        "한지우","오하늘","윤도윤","강예린","조하준",
        "배수빈","신유진","임지후","홍시우","문채원"
      ],
      drawn: [],       // 누적 당첨된 이름들(미추첨 모드에서 사용)
      excluded: [],    // 임시 제외 체크된 이름들
      createdAt: Date.now()
    },
    {
      id: uid(),
      name: "토요 특강반",
      mode: "name",
      students: ["김하린","이도현","박서아","정유준","최민서","한예준","장이서"],
      drawn: [], excluded: [], createdAt: Date.now()
    }
  ],
  activeListId: null,
  history: [],           // {listId, listName, name, at}
  settings: { sound: true, haptics: true, mode: "all" } // mode: all|unseen|exclude-checked
});

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) {
      const s = defaultState();
      s.activeListId = s.lists[0].id;
      save(s); return s;
    }
    const s = JSON.parse(raw);
    // safety defaults
    s.settings = Object.assign({ sound: true, haptics: true, mode: "all" }, s.settings || {});
    s.history = s.history || [];
    return s;
  } catch {
    const s = defaultState();
    s.activeListId = s.lists[0].id;
    save(s); return s;
  }
}
function save(s = state) { localStorage.setItem(STORE_KEY, JSON.stringify(s)); }
function uid() { return Math.random().toString(36).slice(2, 10); }

let state = load();
let route = "home"; // home | roster | draw | result | history
let lastResult = null;
let drawing = false;

/* ────────────────────────────────────────────
 *  Sound (WebAudio, no assets)
 * ────────────────────────────────────────── */
let audioCtx = null;
function ac() {
  if (!state.settings.sound) return null;
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
function beep(freq = 880, dur = 0.05, type = "sine", gain = 0.04) {
  const ctx = ac(); if (!ctx) return;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g).connect(ctx.destination);
  const t = ctx.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
function ding() {
  // 경쾌한 벨: 두 번 울림
  const ctx = ac(); if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.12].forEach((off, i) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(i === 0 ? 987.77 : 1318.51, now + off); // B5, E6
    g.gain.setValueAtTime(0.0001, now + off);
    g.gain.exponentialRampToValueAtTime(0.18, now + off + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.6);
    o.connect(g).connect(ctx.destination);
    o.start(now + off); o.stop(now + off + 0.65);
  });
}
function haptic(ms = 15) {
  if (!state.settings.haptics) return;
  if (navigator.vibrate) navigator.vibrate(ms);
}

/* ────────────────────────────────────────────
 *  Illustration & Logo
 * ────────────────────────────────────────── */
function schoolLogo() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
      <defs>
        <style>
          .logo-text { font-family: serif; font-weight: bold; letter-spacing: 2px; }
          .logo-chinese { font-size: 24px; text-anchor: middle; }
          .logo-english { font-size: 11px; letter-spacing: 3px; }
          .logo-year { font-size: 20px; text-anchor: middle; font-weight: bold; }
          .logo-korean { font-size: 10px; letter-spacing: 1px; }
        </style>
      </defs>

      <!-- 외부 원 -->
      <circle cx="100" cy="100" r="98" fill="none" stroke="#1a3a3a" stroke-width="8"/>

      <!-- 내부 원 -->
      <circle cx="100" cy="100" r="88" fill="white" stroke="#1a3a3a" stroke-width="2"/>

      <!-- 중앙 박스 -->
      <rect x="55" y="70" width="90" height="40" fill="white" stroke="#1a3a3a" stroke-width="2"/>

      <!-- 중앙 원 -->
      <circle cx="100" cy="90" r="12" fill="none" stroke="#1a3a3a" stroke-width="2"/>

      <!-- 중국문자 (명중덕) -->
      <text x="72" y="98" class="logo-text logo-chinese" fill="#1a3a3a">明</text>
      <text x="100" y="98" class="logo-text logo-chinese" fill="#1a3a3a">中</text>
      <text x="128" y="98" class="logo-text logo-chinese" fill="#1a3a3a">德</text>

      <!-- 영문 상단 -->
      <path id="topArc" d="M 35,100 A 65,65 0 0,1 165,100" fill="none"/>
      <text class="logo-text logo-english" fill="#1a3a3a" letter-spacing="4">
        <textPath href="#topArc" startOffset="50%" text-anchor="middle">
          MINGDEOK GIRLS MIDDLE SCHOOL
        </textPath>
      </text>

      <!-- 한글 하단 -->
      <path id="bottomArc" d="M 165,100 A 65,65 0 0,1 35,100" fill="none"/>
      <text class="logo-text logo-korean" fill="#1a3a3a" letter-spacing="2">
        <textPath href="#bottomArc" startOffset="50%" text-anchor="middle">
          명덕여자중학교 오월 자강
        </textPath>
      </text>

      <!-- 하단 연도 -->
      <text x="100" y="160" class="logo-text logo-year" fill="#1a3a3a">1978</text>

      <!-- 별 장식 -->
      <polygon points="50,105 52,111 59,111 54,115 56,121 50,117 44,121 46,115 41,111 48,111" fill="#1a3a3a"/>
      <polygon points="150,105 152,111 159,111 154,115 156,121 150,117 144,121 146,115 141,111 148,111" fill="#1a3a3a"/>
    </svg>
  `;
  const el = document.createElement("div");
  el.innerHTML = svg;
  return el.firstElementChild;
}

function illustSchoolGirl() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#ffe6ec;stop-opacity:0.3" />
          <stop offset="100%" style="stop-color:#e6f0ff;stop-opacity:0.3" />
        </linearGradient>
      </defs>
      <!-- 배경 -->
      <rect width="200" height="240" fill="url(#bg)" rx="20"/>

      <!-- 머리 -->
      <ellipse cx="100" cy="70" rx="35" ry="40" fill="#f4c4a0"/>

      <!-- 앞머리 -->
      <path d="M 65 50 Q 65 40 100 38 Q 135 40 135 50" fill="#2c2416"/>

      <!-- 옆머리 -->
      <ellipse cx="68" cy="65" rx="14" ry="32" fill="#2c2416"/>
      <ellipse cx="132" cy="65" rx="14" ry="32" fill="#2c2416"/>

      <!-- 긴 머리 -->
      <path d="M 72 95 Q 60 120 65 160 Q 67 170 70 180" stroke="#2c2416" stroke-width="12" fill="none" stroke-linecap="round"/>
      <path d="M 128 95 Q 140 120 135 160 Q 133 170 130 180" stroke="#2c2416" stroke-width="12" fill="none" stroke-linecap="round"/>

      <!-- 얼굴 -->
      <!-- 눈 -->
      <ellipse cx="88" cy="68" rx="5" ry="8" fill="#1a1a1a"/>
      <circle cx="89" cy="66" r="2" fill="#fff"/>
      <ellipse cx="112" cy="68" rx="5" ry="8" fill="#1a1a1a"/>
      <circle cx="113" cy="66" r="2" fill="#fff"/>

      <!-- 코 -->
      <line x1="100" y1="75" x2="100" y2="82" stroke="#d9a070" stroke-width="1.5"/>

      <!-- 입 -->
      <path d="M 92 90 Q 100 96 108 90" stroke="#ff6b9d" stroke-width="2" fill="none" stroke-linecap="round"/>

      <!-- 볼 -->
      <circle cx="78" cy="82" r="6" fill="#ff9eb5" opacity="0.4"/>
      <circle cx="122" cy="82" r="6" fill="#ff9eb5" opacity="0.4"/>

      <!-- 목 -->
      <rect x="92" y="108" width="16" height="12" fill="#f4c4a0"/>

      <!-- 교복 상의 (스커트) -->
      <path d="M 75 120 L 70 180 Q 70 190 80 190 L 120 190 Q 130 190 130 180 L 125 120 Q 125 115 120 115 L 80 115 Q 75 115 75 120" fill="#4a5f9f"/>

      <!-- 흰색 카라 -->
      <path d="M 85 120 L 92 125 L 100 124 L 108 125 L 115 120" fill="#fff" stroke="#e0e0e0" stroke-width="0.5"/>

      <!-- 팔 (왼쪽) -->
      <ellipse cx="65" cy="140" rx="10" ry="30" fill="#f4c4a0" transform="rotate(-25 65 140)"/>

      <!-- 팔 (오른쪽) -->
      <ellipse cx="135" cy="140" rx="10" ry="30" fill="#f4c4a0" transform="rotate(25 135 140)"/>

      <!-- 양말 -->
      <rect x="78" y="185" width="12" height="20" fill="#fff"/>
      <rect x="110" y="185" width="12" height="20" fill="#fff"/>

      <!-- 신발 -->
      <ellipse cx="84" cy="210" rx="9" ry="8" fill="#2c2416"/>
      <ellipse cx="116" cy="210" rx="9" ry="8" fill="#2c2416"/>

      <!-- 반짝임 포인트 -->
      <circle cx="110" cy="50" r="4" fill="#ffb020" opacity="0.6"/>
      <circle cx="75" cy="140" r="3" fill="#ff4d6d" opacity="0.5"/>
    </svg>
  `;
  const el = document.createElement("div");
  el.innerHTML = svg;
  return el.firstElementChild;
}

/* ────────────────────────────────────────────
 *  Helpers
 * ────────────────────────────────────────── */
function activeList() { return state.lists.find(l => l.id === state.activeListId) || null; }
function fmtDate(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth()+1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function candidates(list) {
  if (!list) return [];
  const mode = state.settings.mode;
  let pool = list.students.slice();
  if (mode === "unseen") pool = pool.filter(n => !list.drawn.includes(n));
  if (mode === "exclude-checked") pool = pool.filter(n => !list.excluded.includes(n));
  return pool;
}

/* ────────────────────────────────────────────
 *  Rendering
 * ────────────────────────────────────────── */
const $app = document.getElementById("app");

function render() {
  $app.innerHTML = "";
  $app.appendChild(Topbar());
  if (route === "home") $app.appendChild(Home());
  else if (route === "roster") $app.appendChild(Roster());
  else if (route === "draw") $app.appendChild(DrawView());
  else if (route === "result") $app.appendChild(ResultView());
  else if (route === "history") $app.appendChild(HistoryView());

  if (route === "home") $app.appendChild(MobileCTA());
}

function Topbar() {
  const el = h("div", { class: "topbar" });
  const brand = h("div", { class: "brand" },
    h("div", { class: "logo-img" }, schoolLogo()),
    h("h1", {}, "명덕여자중학교 박주희 선생님")
  );
  brand.style.cursor = "pointer";
  brand.onclick = () => go("home");

  const nav = h("div", { class: "nav" });
  [["home","홈"], ["roster","명단"], ["draw","추첨"], ["history","기록"]].forEach(([r, label]) => {
    const b = h("button", { class: route === r ? "active" : "" }, label);
    b.onclick = () => go(r);
    nav.appendChild(b);
  });
  el.appendChild(brand); el.appendChild(nav);
  return el;
}

/* ── Home ─────────────────────────────────── */
function Home() {
  const wrap = h("div", { class: "stack" });

  const hero = h("div", { class: "hero stack" },
    h("div", { class: "illust" }, illustSchoolGirl()),
    h("div", { class: "title" }, "오늘, 누가 주인공일까?")
  );

  // 리스트 선택
  const listsCard = h("div", { class: "card stack" });
  listsCard.appendChild(h("div", { class: "row between" },
    h("div", {}, h("strong", {}, "내 리스트"), " ",
      h("span", { class: "muted small" }, `${state.lists.length}개`)),
    h("button", { class: "btn ghost small" }, "+ 새 리스트",
      { onclick: () => openNewListModal() })
  ));

  if (state.lists.length === 0) {
    listsCard.appendChild(h("div", { class: "muted small" }, "아직 등록된 리스트가 없어. 먼저 새 리스트를 만들어봐."));
  } else {
    const grid = h("div", { class: "list-grid" });
    state.lists.forEach(list => grid.appendChild(ListCard(list)));
    listsCard.appendChild(grid);
  }

  // 바로 추첨
  const quick = h("div", { class: "card row between" },
    h("div", {},
      h("div", {}, h("strong", {}, activeList() ? activeList().name : "선택된 리스트 없음")),
      h("div", { class: "muted small" },
        activeList() ? `대상 ${candidates(activeList()).length}명 · 총 ${activeList().students.length}명` : "리스트를 먼저 선택해줘")
    ),
    h("button", { class: "btn primary big" }, "바로 추첨 시작",
      { onclick: () => { if (activeList()) go("draw"); } })
  );

  wrap.appendChild(hero);
  wrap.appendChild(quick);
  wrap.appendChild(listsCard);
  return wrap;
}

function ListCard(list) {
  const el = h("div", { class: "list-card" });
  const isActive = list.id === state.activeListId;
  el.appendChild(h("div", { class: "row between" },
    h("div", { class: "name" }, list.name),
    isActive ? h("span", { class: "tag" }, h("span", { class: "dot" }), "선택됨") : h("span", {})
  ));
  el.appendChild(h("div", { class: "meta" },
    `${list.students.length}명 · ${list.mode === "number" ? "번호" : "이름"} 모드`));
  el.appendChild(h("div", { class: "meta" },
    `미추첨 ${Math.max(0, list.students.length - list.drawn.length)}명 남음`));

  const actions = h("div", { class: "actions" });
  const editBtn = h("button", { class: "icon-btn", title: "편집" }, "✎");
  editBtn.onclick = (e) => { e.stopPropagation(); state.activeListId = list.id; save(); go("roster"); };
  const delBtn = h("button", { class: "icon-btn", title: "삭제" }, "✕");
  delBtn.onclick = (e) => {
    e.stopPropagation();
    if (!confirm(`"${list.name}" 리스트를 삭제할까?`)) return;
    state.lists = state.lists.filter(l => l.id !== list.id);
    if (state.activeListId === list.id) state.activeListId = state.lists[0]?.id || null;
    save(); render();
  };
  actions.appendChild(editBtn); actions.appendChild(delBtn);
  el.appendChild(actions);

  el.onclick = () => { state.activeListId = list.id; save(); render(); };
  return el;
}

function MobileCTA() {
  if (!activeList()) return h("div");
  const el = h("div", { class: "bottom-cta" },
    h("button", { class: "btn primary big" }, "바로 추첨 시작", { onclick: () => go("draw") }));
  return el;
}

/* ── New list modal ───────────────────────── */
function openNewListModal(existing = null) {
  const back = h("div", { class: "modal-back" });
  const modal = h("div", { class: "modal stack" });
  modal.appendChild(h("h3", {}, existing ? "리스트 수정" : "새 리스트 만들기"));

  const nameInput = h("input", { class: "input", placeholder: "예: 2학년 3반" });
  if (existing) nameInput.value = existing.name;

  const modeWrap = h("div", { class: "row" },
    radio("mode", "name", "이름 모드", !existing || existing.mode === "name"),
    radio("mode", "number", "번호 모드", existing && existing.mode === "number")
  );

  const ta = h("textarea", { class: "textarea",
    placeholder: "이름을 줄바꿈으로 여러 명 한 번에 붙여넣기 가능\n예)\n김철수\n이영희\n박민수" });
  if (existing) ta.value = existing.students.join("\n");

  const numRow = h("div", { class: "row" },
    h("input", { class: "input", type: "number", min: "1", max: "100", placeholder: "1부터 몇 번까지? (예: 30)", id: "num-to" })
  );
  numRow.classList.add("hidden");

  modeWrap.querySelectorAll("input[type=radio]").forEach(r => {
    r.addEventListener("change", () => {
      const v = modeWrap.querySelector("input[name=mode]:checked").value;
      ta.classList.toggle("hidden", v === "number");
      numRow.classList.toggle("hidden", v !== "number");
    });
  });
  if (existing && existing.mode === "number") { ta.classList.add("hidden"); numRow.classList.remove("hidden"); }

  const actions = h("div", { class: "row between" },
    h("button", { class: "btn ghost" }, "취소", { onclick: close }),
    h("button", { class: "btn primary" }, existing ? "저장" : "만들기", { onclick: submit })
  );

  modal.appendChild(nameInput);
  modal.appendChild(modeWrap);
  modal.appendChild(ta);
  modal.appendChild(numRow);
  modal.appendChild(actions);
  back.appendChild(modal);
  document.body.appendChild(back);
  nameInput.focus();
  back.addEventListener("click", (e) => { if (e.target === back) close(); });

  function close() { back.remove(); }
  function submit() {
    const name = nameInput.value.trim();
    if (!name) { nameInput.focus(); return; }
    const mode = modeWrap.querySelector("input[name=mode]:checked").value;
    let students = [];
    if (mode === "number") {
      const n = Math.max(1, Math.min(200, Number(modal.querySelector("#num-to").value) || 0));
      if (!n) return;
      students = Array.from({length: n}, (_, i) => `${i + 1}번`);
    } else {
      students = ta.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    }
    if (existing) {
      existing.name = name; existing.mode = mode; existing.students = students;
      // drawn/excluded에서 없어진 이름 정리
      existing.drawn = existing.drawn.filter(n => students.includes(n));
      existing.excluded = existing.excluded.filter(n => students.includes(n));
    } else {
      const list = { id: uid(), name, mode, students, drawn: [], excluded: [], createdAt: Date.now() };
      state.lists.push(list);
      state.activeListId = list.id;
    }
    save(); close(); render();
  }
}

function radio(name, value, label, checked) {
  const id = `r-${name}-${value}`;
  const w = h("label", { class: "toggle", for: id });
  const r = h("input", { type: "radio", name, id, value });
  if (checked) r.checked = true;
  w.appendChild(r); w.appendChild(document.createTextNode(label));
  return w;
}

/* ── Roster ──────────────────────────────── */
function Roster() {
  const list = activeList();
  const wrap = h("div", { class: "stack" });

  if (!list) {
    wrap.appendChild(h("div", { class: "card" },
      h("div", {}, h("strong", {}, "선택된 리스트가 없어")),
      h("div", { class: "muted small" }, "먼저 홈에서 리스트를 만들거나 선택해줘."),
      h("div", { style: "margin-top:12px" },
        h("button", { class: "btn primary" }, "새 리스트 만들기", { onclick: () => openNewListModal() }))
    ));
    return wrap;
  }

  const head = h("div", { class: "card row between" },
    h("div", {},
      h("div", {}, h("strong", {}, list.name),
        " ", h("span", { class: "muted small" }, `${list.students.length}명`)),
      h("div", { class: "muted small" }, `${list.mode === "number" ? "번호" : "이름"} 모드 · 미추첨 ${Math.max(0, list.students.length - list.drawn.length)}명`)
    ),
    h("div", { class: "row" },
      h("button", { class: "btn ghost" }, "수정", { onclick: () => openNewListModal(list) }),
      h("button", { class: "btn danger" }, "리스트 삭제", { onclick: () => {
        if (!confirm(`"${list.name}" 삭제할까?`)) return;
        state.lists = state.lists.filter(l => l.id !== list.id);
        state.activeListId = state.lists[0]?.id || null;
        save(); go("home");
      }})
    )
  );

  // Quick add
  const addInput = h("input", { class: "input", placeholder: "이름 입력 후 Enter - 쉼표(,)로 구분해서 한줄에 여러명 입력 가능" });
  addInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const names = addInput.value.split(/\r?\n|,/).map(s => s.trim()).filter(Boolean);
      if (names.length) {
        list.students = Array.from(new Set([...list.students, ...names]));
        addInput.value = ""; save(); render();
      }
    }
  });

  const chips = h("div", { class: "chip-list" });
  list.students.forEach(n => {
    const isDrawn = list.drawn.includes(n);
    const isExcl = list.excluded.includes(n);
    const c = h("div", { class: `chip${isDrawn ? " drawn" : ""}${isExcl ? " excluded" : ""}` },
      document.createTextNode(n));
    const x = h("button", { title: "삭제" }, "✕");
    x.onclick = () => {
      list.students = list.students.filter(s => s !== n);
      list.drawn = list.drawn.filter(s => s !== n);
      list.excluded = list.excluded.filter(s => s !== n);
      save(); render();
    };
    c.appendChild(x);
    // 토글 임시 제외
    c.onclick = (e) => {
      if (e.target.tagName === "BUTTON") return;
      if (list.excluded.includes(n)) list.excluded = list.excluded.filter(x => x !== n);
      else list.excluded.push(n);
      save(); render();
    };
    chips.appendChild(c);
  });

  const resetRow = h("div", { class: "row between" },
    h("div", { style: "color: var(--point); font-weight: 700; font-size: 14px;" }, "이름을 클릭하면 임시 제외 표시가 돼"),
    h("div", { class: "row" },
      h("button", { class: "btn ghost" }, "제외 초기화", { onclick: () => { list.excluded = []; save(); render(); } }),
      h("button", { class: "btn ghost" }, "당첨 기록 리셋", { onclick: () => { list.drawn = []; save(); render(); } })
    )
  );

  wrap.appendChild(head);
  wrap.appendChild(h("div", { class: "card stack" },
    h("div", {}, h("strong", {}, "명단")),
    addInput, chips, resetRow,
    h("div", {},
      h("button", { class: "btn primary big" }, "추첨 화면으로", { onclick: () => go("draw") })
    )
  ));
  return wrap;
}

/* ── Draw View ───────────────────────────── */
function DrawView() {
  const list = activeList();
  const wrap = h("div", { class: "stack" });

  if (!list) {
    wrap.appendChild(h("div", { class: "card" }, "리스트를 먼저 선택해줘."));
    return wrap;
  }
  const pool = candidates(list);

  const top = h("div", { class: "card row between" },
    h("div", {},
      h("div", {}, h("strong", {}, list.name),
        " ", h("span", { class: "muted small" }, `대상 ${pool.length}명 / 총 ${list.students.length}명`)),
      h("div", { class: "muted small" }, `모드: ${modeLabel(state.settings.mode)}`)
    ),
    h("div", { class: "row" },
      h("button", { class: "btn ghost" }, "명단 보기", { onclick: () => go("roster") })
    )
  );

  // 옵션 바
  const opts = h("div", { class: "card row" });
  [["all","전체 대상"], ["unseen","미추첨만"], ["exclude-checked","체크 제외"]].forEach(([v, label]) => {
    const b = h("button", { class: `toggle ${state.settings.mode === v ? "" : ""}` }, label);
    if (state.settings.mode === v) b.style.borderColor = "var(--point)";
    b.onclick = () => { state.settings.mode = v; save(); render(); };
    opts.appendChild(b);
  });
  const soundToggle = h("label", { class: "toggle" },
    h("input", { type: "checkbox" }), " 효과음");
  soundToggle.querySelector("input").checked = state.settings.sound;
  soundToggle.querySelector("input").addEventListener("change", e => {
    state.settings.sound = e.target.checked; save();
  });
  const hapticToggle = h("label", { class: "toggle" },
    h("input", { type: "checkbox" }), " 진동");
  hapticToggle.querySelector("input").checked = state.settings.haptics;
  hapticToggle.querySelector("input").addEventListener("change", e => {
    state.settings.haptics = e.target.checked; save();
  });
  opts.appendChild(soundToggle); opts.appendChild(hapticToggle);

  // 스테이지
  const stage = h("div", { class: "stage", id: "stage" });
  stage.appendChild(h("div", { class: "label" }, "오늘의 주인공은…"));
  const reel = h("div", { class: "reel", id: "reel" });
  reel.appendChild(h("div", { class: "frame" }));
  const slot = h("div", { class: "slot", id: "slot" }, pool.length ? "당신이예요~💖" : "—");
  reel.appendChild(slot);
  stage.appendChild(reel);
  stage.appendChild(h("div", { class: "meta-row" }, `대상 ${pool.length}명`));
  stage.appendChild(h("div", { class: "sparkles", id: "sparkles" }));

  const actions = h("div", { class: "row", style: "margin-top:14px; justify-content:center; gap:10px; flex-wrap:wrap;" });
  const startBtn = h("button", { class: "btn primary big" }, "추첨 시작", { id: "start-btn" });
  startBtn.onclick = () => startDraw(slot);
  actions.appendChild(startBtn);
  actions.appendChild(h("button", { class: "btn ghost" }, "당첨 기록 리셋",
    { onclick: () => { list.drawn = []; save(); render(); } }));

  // 예외 상태 처리
  if (list.students.length === 0) {
    startBtn.disabled = true; startBtn.style.opacity = .5;
    stage.querySelector(".slot").textContent = "학생을 먼저 추가해줘";
  } else if (pool.length === 0) {
    startBtn.disabled = true; startBtn.style.opacity = .5;
    slot.textContent = "전원 추첨 완료";
    stage.appendChild(h("div", { class: "muted small", style: "margin-top:6px" },
      "‘당첨 기록 리셋’을 눌러 다시 시작할 수 있어"));
  } else if (pool.length === 1) {
    stage.appendChild(h("div", { class: "muted small", style: "margin-top:6px" },
      "마지막 한 명이야 — 시작을 누르면 바로 결정돼"));
  }

  wrap.appendChild(top);
  wrap.appendChild(opts);
  wrap.appendChild(stage);
  wrap.appendChild(actions);
  return wrap;
}

function modeLabel(m) {
  return { "all": "전체 대상", "unseen": "미추첨만", "exclude-checked": "체크 제외" }[m] || "전체";
}

/* ────────────────────────────────────────────
 *  Draw animation — 긴장감 설계
 * ────────────────────────────────────────── */
async function startDraw(slotEl) {
  if (drawing) return;
  const list = activeList();
  const pool = candidates(list);
  if (!pool.length) return;
  drawing = true;
  const btn = document.getElementById("start-btn");
  if (btn) { btn.disabled = true; btn.style.opacity = .6; btn.textContent = "추첨 중…"; }

  // ▼ 공정한 랜덤 — crypto 사용
  const winner = pool[secureIndex(pool.length)];
  const stage = document.getElementById("stage");

  // 단계 1: 빠른 스크롤(슬롯머신) 1.0s
  const totalMs = 2800 + Math.random() * 900; // 약간의 변주
  const t0 = performance.now();
  const phase1 = 1000;
  const phase2 = totalMs - phase1 - 350; // 감속 구간
  const suspenseAt = totalMs - 350;

  let lastBeep = 0;
  let lastName = null;

  function pick() {
    // 같은 이름이 연속되지 않게 살짝 섞기
    let n; let guard = 0;
    do { n = pool[Math.floor(Math.random() * pool.length)]; guard++; }
    while (n === lastName && pool.length > 1 && guard < 4);
    lastName = n;
    return n;
  }

  // Easing: 빠름 → 점점 느려짐
  function intervalAt(elapsed) {
    if (elapsed < phase1) return 55 + Math.random() * 25;            // 빠르게
    const t = Math.min(1, (elapsed - phase1) / phase2);
    const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
    return 60 + eased * 260;                                          // 점점 느려짐
  }

  // 카드 플립 & 사운드 루프
  let stopped = false;
  let suspenseTriggered = false;
  async function loop() {
    while (!stopped) {
      const now = performance.now();
      const elapsed = now - t0;

      // suspense 멈칫 단계
      if (!suspenseTriggered && elapsed >= suspenseAt) {
        suspenseTriggered = true;
        stage.classList.add("suspense");
        slotEl.textContent = "…";
        haptic(30);
        if (state.settings.sound) beep(220, 0.15, "sine", 0.06);
        await wait(280 + Math.random() * 180);
        stage.classList.remove("suspense");
        break;
      }

      const name = pick();
      slotEl.textContent = name;
      slotEl.classList.toggle("blur", elapsed < phase1 * 0.8);

      // 가끔 카드 플립 효과
      const reel = document.getElementById("reel");
      if (Math.random() < 0.12 && elapsed > 300 && elapsed < phase1 + phase2 * 0.6) {
        reel.classList.add("flipping");
        setTimeout(() => reel.classList.remove("flipping"), 450);
      }

      // 틱 사운드(절제해서)
      if (state.settings.sound && now - lastBeep > 70) {
        const freq = 500 + Math.min(600, elapsed / 4);
        beep(freq, 0.025, "square", 0.02);
        lastBeep = now;
      }

      await wait(intervalAt(elapsed));
      if (performance.now() - t0 >= suspenseAt) continue; // suspense 처리로 진입
    }
  }
  loop();

  await wait(totalMs);
  stopped = true;

  // 최종 발표
  revealWinner(winner);
}

function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

function secureIndex(n) {
  if (window.crypto && window.crypto.getRandomValues) {
    const max = Math.floor(0xffffffff / n) * n;
    const buf = new Uint32Array(1);
    let v;
    do { window.crypto.getRandomValues(buf); v = buf[0]; } while (v >= max);
    return v % n;
  }
  return Math.floor(Math.random() * n);
}

function revealWinner(name) {
  const list = activeList();
  list.drawn = Array.from(new Set([...list.drawn, name]));
  state.history.unshift({ listId: list.id, listName: list.name, name, at: Date.now() });
  state.history = state.history.slice(0, 50);
  save();
  lastResult = { name, listName: list.name };
  drawing = false;
  route = "result";
  render();
}

/* ── Result View ─────────────────────────── */
function ResultView() {
  const list = activeList();
  const wrap = h("div", { class: "stack" });

  const stage = h("div", { class: "stage flash" });
  stage.appendChild(h("div", { class: "label" }, `${lastResult?.listName || ""} · 오늘의 주인공`));
  const finalEl = h("div", { class: "final" }, lastResult?.name || "—");
  stage.appendChild(finalEl);
  stage.appendChild(h("div", { class: "meta-row", style: "margin-top:10px" },
    `대상 ${candidates(list).length}명 · 누적 당첨 ${list ? list.drawn.length : 0}명`));

  const sparklesEl = h("div", { class: "sparkles" });
  stage.appendChild(sparklesEl);
  wrap.appendChild(stage);

  // 스파클
  setTimeout(() => spawnSparkles(sparklesEl, 18), 120);

  // 사운드 & 햅틱
  ding();
  haptic(40);

  const actions = h("div", { class: "row", style: "margin-top:14px; justify-content:center; gap:10px; flex-wrap:wrap;" },
    h("button", { class: "btn primary big" }, "다시 추첨", { onclick: () => go("draw") }),
    h("button", { class: "btn ghost" }, "당첨자 제외 후 다음", { onclick: () => {
      state.settings.mode = "unseen"; save(); go("draw");
    }}),
    h("button", { class: "btn ghost" }, "전체 리셋", { onclick: () => {
      if (!confirm("이 리스트의 당첨 기록을 모두 초기화할까?")) return;
      list.drawn = []; save(); go("draw");
    }})
  );
  wrap.appendChild(actions);

  // 최근 기록 미니
  const recent = state.history.slice(0, 5);
  if (recent.length) {
    const card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "row between" },
      h("strong", {}, "최근 추첨"),
      h("button", { class: "btn ghost small" }, "전체 보기", { onclick: () => go("history") })
    ));
    recent.forEach(r => {
      card.appendChild(h("div", { class: "record-row" },
        h("div", {}, h("strong", {}, r.name), " ", h("span", { class: "muted small" }, `· ${r.listName}`)),
        h("div", { class: "when" }, fmtDate(r.at))
      ));
    });
    wrap.appendChild(card);
  }
  return wrap;
}

function spawnSparkles(parent, count = 16) {
  const rect = parent.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const s = document.createElement("div");
    s.className = "sparkle";
    const x = 50 + (Math.random() - 0.5) * 70;
    const y = 50 + (Math.random() - 0.5) * 40;
    s.style.left = x + "%";
    s.style.top = y + "%";
    const tx = (Math.random() - 0.5) * 160;
    const ty = (Math.random() - 0.8) * 160;
    s.style.setProperty("--tx", `translate(${tx}px, ${ty}px)`);
    s.style.background = Math.random() > .5 ? "var(--point)" : "var(--point-2)";
    s.style.animation = `sparkle ${700 + Math.random() * 500}ms ease-out forwards`;
    s.style.animationDelay = (Math.random() * 200) + "ms";
    parent.appendChild(s);
    setTimeout(() => s.remove(), 1500);
  }
}

/* ── History View ────────────────────────── */
function HistoryView() {
  const wrap = h("div", { class: "stack" });

  // 통계
  const totalDraws = state.history.length;
  const today = new Date(); today.setHours(0,0,0,0);
  const todayCount = state.history.filter(r => r.at >= today.getTime()).length;

  wrap.appendChild(h("div", { class: "card row between" },
    h("div", {},
      h("div", {}, h("strong", {}, "추첨 기록")),
      h("div", { class: "muted small" }, `오늘 ${todayCount}회 · 누적 ${totalDraws}회`)
    ),
    h("button", { class: "btn danger" }, "기록 모두 지우기", { onclick: () => {
      if (!confirm("모든 기록을 삭제할까?")) return;
      state.history = []; save(); render();
    }})
  ));

  const card = h("div", { class: "card stack" });
  const recent = state.history.slice(0, 10);
  if (!recent.length) {
    card.appendChild(h("div", { class: "muted small" }, "아직 추첨 기록이 없어."));
  } else {
    recent.forEach(r => {
      card.appendChild(h("div", { class: "record-row" },
        h("div", {}, h("strong", {}, r.name), " ",
          h("span", { class: "muted small" }, `· ${r.listName}`)),
        h("div", { class: "when" }, fmtDate(r.at))
      ));
    });
  }
  wrap.appendChild(card);
  return wrap;
}

/* ────────────────────────────────────────────
 *  Router + DOM helpers
 * ────────────────────────────────────────── */
function go(r) { route = r; window.scrollTo({ top: 0, behavior: "smooth" }); render(); }

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (v === false || v == null) {}
    else el.setAttribute(k, v);
  }
  children.flat().forEach(c => {
    if (c == null || c === false) return;
    if (typeof c === "string" || typeof c === "number") el.appendChild(document.createTextNode(c));
    else if (c instanceof Node) el.appendChild(c);
    else if (typeof c === "object" && !Array.isArray(c)) {
      // handler-only attrs passed as last arg
      for (const [k, v] of Object.entries(c)) {
        if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "id") el.id = v;
      }
    }
  });
  return el;
}

// PWA: 서비스워커 준비시 활성화(선택). 파일이 없어도 에러 안 나게 fetch 확인.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    fetch("sw.js", { method: "HEAD" }).then(r => {
      if (r.ok) navigator.serviceWorker.register("sw.js").catch(()=>{});
    }).catch(()=>{});
  });
}

// 첫 렌더
render();
