"use strict";
let current = "HOME",
  cleanup = () => {};
const menus = {
  HOME: "전적 대시보드",
  RECORD: "대회 · 대전 기록",
  DECK: "덱 관리",
  MAKER: "덱 제작",
  STATISTICS: "전적 통계",
  META: "메타 분석",
  TROPHY: "트로피",
  ID: "듀얼리스트 ID",
  PROOF: "대회 증빙",
  SYNC: "백업 · 동기화",
  ...(android ? {} : { CENTER:"센터카드" }),
  SETTINGS: "설정",
};
function icon(k) {
  let n = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    p = document.createElementNS(n.namespaceURI, "path");
  n.setAttribute("viewBox", "0 0 24 24");
  for (let [a, v] of Object.entries({
    stroke: "currentColor",
    "stroke-width": "1.7",
    fill: "none",
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
  }))
    p.setAttribute(a, v);
  p.setAttribute(
    "d",
    {
      HOME: "M3 10L12 3L21 10V21H15V14H9V21H3Z",
      RECORD: "M5 4H19V21H5ZM9 3V6M15 3V6M9 11H15M9 15H13",
      DECK: "M10 4H21V20H10ZM7 5L3 7L6 20M15 9L18 12L15 15L12 12Z",
      MAKER: "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 17H21M17.5 14V21",
      STATISTICS: "M4 20V12H7V20ZM11 20V5H14V20ZM18 20V9H21V20Z",
      META: "M10 3A9 9 0 1 0 21 14H10ZM14 3V10H21A8 8 0 0 0 14 3Z",
      TROPHY:
        "M6 3H18V8Q18 15 12 15T6 8ZM6 5H2Q2 11 7 11M18 5H22Q22 11 17 11M12 15V20M7 21H17",
      ID: "M2 5H22V19H2ZM10 10A2 2 0 1 1 6 10A2 2 0 1 1 10 10M5 16Q8 11 11 16M14 10H19M14 14H18",
      PROOF: "M5 3H15L20 8V21H5ZM14 3V9H20M9 14L11 16L16 11",
      SYNC: "M4 9Q8 -1 18 6L21 9M21 4V9H16M20 15Q16 25 6 18L3 15M3 20V15H8",
      SETTINGS: "M3 7H8M12 7H21M3 17H14M18 17H21M8 5H12V9H8ZM14 15H18V19H14Z",
      CENTER:"M5 2H19V22H5ZM8 6H16V14H8ZM8 18H16",
      MORE: "M3 6H21M3 12H21M3 18H21",
    }[k],
  );
  n.append(p);
  return n;
}
function heading(k, title, action) {
  $("header").replaceChildren(
    div("headTitle", node("h1", "", title)),
    ...(action ? [action] : []),
  );
}
function showCenter(){
 const frame=node("iframe","centerEmbed");
 frame.title="센터카드";
 frame.allow="screen-wake-lock";
 const src=document.getElementById("centerSource");
 if (src) frame.srcdoc=src.content.textContent;
 else frame.src="center.html";
 main().append(frame);
 cleanup=()=>{frame.remove()};
}
let eventDirty = false;
function leaveEvent() {
  if (
    eventDirty &&
    !confirm("저장하지 않은 대회 정보가 있습니다. 입력을 취소하고 이동할까요?")
  )
    return false;
  eventDirty = false;
  return true;
}
let subBack = null,
  driveStarted = false;
window.studioBack = () => {
  if (!leaveEvent()) return true;
  if (subBack) {
    const back = subBack;
    subBack = null;
    back();
    return true;
  }
  if (current !== "HOME") {
    navigate("HOME");
    return true;
  }
  return false;
};
function sub(title, back) {
  subBack = back;
  main().replaceChildren();
  heading(
    menus[current],
    title,
    btn("목록", () => {
      if (leaveEvent()) return back();
    }),
  );
  scrollTo(0, 0);
}
function nav() {
  for (let [id, keys] of [
    ["nav", Object.keys(menus)],
    ["bottom", ["HOME", "RECORD", "MAKER", "STATISTICS", "MORE"]],
  ]) {
    let n = $("#" + id);
    n.replaceChildren();
    for (let k of keys) {
      let label =
          id === "nav"
            ? menus[k]
            : {
                HOME: "홈",
                RECORD: "전적 기록",
                STATISTICS: "통계",
                MAKER: "덱 제작",
                MORE: "더보기",
              }[k],
        b = btn(
          "",
          () => navigate(k),
          current === k || (k === "MORE" && !keys.includes(current))
            ? "active"
            : "",
        );
      b.append(icon(k), label);
      if (b.classList.contains("active")) b.setAttribute("aria-current", "page");
      n.append(b);
    }
  }
}
const metric = (t, v) =>
    div("metric", node("small", "", t), node("b", "", String(v))),
  empty = (t) => div("empty", icon("DECK"), hint(t));
function cup(g, i, x, y, z) {
  g.save();
  g.translate(x, y);
  g.scale(z / 100, z / 100);
  let grad = g.createLinearGradient(0, 0, 96, 30);
  ["#342623", metal[i], "#fff2d9", metal[i], "#453432"].forEach((c, j) =>
    grad.addColorStop([0, 0.21, 0.37, 0.65, 1][j], c),
  );
  g.fillStyle = g.strokeStyle = grad;
  g.lineWidth = 7;
  g.beginPath();
  g.roundRect(9, 17, 82, 32, 13);
  g.stroke();
  g.fill(
    new Path2D(
      "M21 7 H79 Q79 57 55 62 L55 75 L72 81 L72 90 H28 L28 81 L45 75 L45 62 Q21 57 21 7Z",
    ),
  );
  g.restore();
}
function displayCup(index) {
  const picture = canvas(200, 200);
  const ctx = picture.getContext("2d");
  ctx.scale(2, 2);
  const [light, mid, dark] = [
    ["#ffef99", "#ffbf37", "#a95908"],
    ["#f6faff", "#c4cfde", "#5c6c88"],
    ["#ffdeba", "#dd8c4b", "#873c1b"],
    ["#ffd3c4", "#e8755b", "#88322d"],
  ][index];
  function paint(shape, ...colors) {
    const path = new Path2D(shape);
    if (colors.length === 1) ctx.fillStyle = colors[0];
    else {
      const grad = ctx.createLinearGradient(19, 9, 80, 19);
      colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
      ctx.fillStyle = grad;
    }
    ctx.fill(path);
  }
  for (let i = 0; i < 2; i++) {
    ctx.save();
    if (i) { ctx.translate(100, 0); ctx.scale(-1, 1); }
    paint("M29 18 H6 Q4 51 39 56 L37 49 Q14 45 13 24 H32 Z", mid, light, dark);
    ctx.restore();
  }
  paint("M45 55 H55 L57 72 L68 79 H32 L43 72 Z", dark, light, mid, dark, light);
  paint("M21 13 H79 Q78 55 50 65 Q22 55 21 13", dark, mid, light, mid, dark, mid);
  paint("M20 10 H80 Q84 10 82 17 H18 Q16 10 20 10", mid, light, "#fff9e9", mid, light);
  paint("M50 23 L54 32 L64 33 L57 40 L59 50 L50 45 L41 50 L43 40 L36 33 L46 32 Z", dark);
  paint("M50 26 L53 34 L61 34 L55 39 L57 46 L50 42 L43 46 L45 39 L39 34 L47 34 Z", light);
  paint("M31 78 H69 L72 91 H28 Z", dark, mid, light, mid, dark);
  paint("M26 90 H74 V95 H26 Z", mid, light, dark);
  return picture;
}
function cupPanel(s, go) {
  return div(
    "cups",
    ...cups.map((t, i) => {
      const c = displayCup(i);
      let title = node("span", "", ["우승", "준우승", "3위", "4위 · 4강"][i]);
      title.style.color = metal[i];
      let b = btn("", () => go(i), "cup");
      b.style.setProperty("--medal", metal[i]);
      b.append(c, div("", title, node("b", "", String(s.cups[i])), node("small", "", "회")));
      return b;
    }),
  );
}
function paged(ls, fn) {
  let out = stack(),
    i = 0;
  function more() {
    for (let d of ls.slice(i, i + 40)) out.append(fn(d));
    i += 40;
    if (i < ls.length) {
      let b = btn("더 보기", () => {
        b.remove();
        more();
      });
      out.append(b);
    }
  }
  more();
  return out;
}
function eventList(es) {
  return es.length
    ? paged(es, (e) => {
        let s = stats([e]);
        return btn(
          between(
            div(
              "",
              bold(e.name),
              node("small", "", [e.date, mode(e), e.deck].join(" · ")),
            ),
            node(
              "span",
              "mint",
              (!free(e) && e.award ? e.award + "  " : "") + s.all.line + " ›",
            ),
          ),
          () => eventView(e.id),
          "event",
        );
      })
    : empty("해당하는 대회나 대전 기록이 없습니다.");
}
function driveButton() {
  const link = btn("Google Drive", () => navigate("SYNC"), "driveButton");
  link.prepend(div("driveMark"));
  link.setAttribute("aria-label", "Google Drive 및 백업");
  return link;
}

function home() {
  const es = events().reverse(), s = stats(es), m = meta(es, {}, 1);
  const score = div("results");
  for (const [key, label] of [["w", "승"], ["l", "패"], ["d", "무"]]) {
    score.append(div(key, bold(s.all[key]), label));
  }
  const summary = div("summary",
    div("winLabel", "매치 승률"),
    div("rate", bold(s.all.w + s.all.l ? s.all.rate.slice(0, -1) : "—"), node("span", "", "%")),
    row(div("matches", "총 " + s.all.n + "전"), score),
  );
  const recent = es.length ? eventList(es.slice(0, 5)) :
    div("startHere",
      icon("RECORD"), bold("첫 대전을 기록해 보세요"),
      row(btn("자유 대전 등록", () => editEvent(null, true)),
          btn("앱 기록 가져오기", () => navigate("SYNC"))));
  const frequent = m.total ? legend({ ...m, list: m.list.slice(0, 5) }, null, 1) :
    div("startHere", icon("DECK"), hint("라운드에 상대 덱을 입력하면\n자주 만난 덱이 표시됩니다."));
  main().append(
    div("hero dashboardHero", summary,
      div("numbers",
        metric("참가 대회", s.entries + "회"), metric("입상", s.places + "회"),
        metric("현재 연승", s.streak + "연승"), metric("최고 연승", s.best + "연승"))),
    div("shelf", between(h("트로피"), btn("전체 보기", () => navigate("TROPHY"), "ghost")),
      cupPanel(s, (i) => navigate("TROPHY", i))),
    div("cols recent",
      box(between(h("최근 기록"), btn("기록 보기", () => navigate("RECORD"), "ghost")), recent,
        es.length ? btn("자유 대전 등록", () => editEvent(null, true)) : null),
      box(between(h("자주 만난 덱"), btn("메타 분석", () => navigate("META"), "ghost")), frequent)),
  );
}
function privacy() {
  return details(
    "개인정보처리방침",
    hint(
      "회원가입 없이 이 기기에 기록과 사진을 보관합니다. 웹 호스트는 페이지 접속 정보를 처리할 수 있습니다. 덱 제작과 증빙 처리는 기기 안에서 이루어집니다. Google 연결을 선택하면 앱 전용 Drive 폴더로 전적과 선택한 사진을 전송합니다. 직접 연결은 승인한 상대에게 전적과 프로필 텍스트를 보냅니다. 증빙 자료는 두 동기화에서 제외합니다. 사진 속 개인정보를 확인하고 공유하세요. 자동 사본은 최근 6회까지 보관합니다. 앱 데이터나 사이트 데이터를 지우면 기록이 삭제됩니다. 외부로 내보낸 파일 및 Drive 사본은 별도 관리하세요. 기존 검색 기능은 입력한 검색어를 외부 검색 서비스에 전달할 수 있습니다.",
    ),
  );
}
function settings() {
  let s = clone(
    docs.find((d) => d.kind === "settings") || {
      ...newDoc("settings"),
      id: "settings",
    },
  );
  main().append(
    themeSettings(),hint("BATTLE CITY 1.0 · 비공식 듀얼 지원 앱"),
    box(
      h("전적 설정"),
      grid(field(s, "nick", "기본 닉네임"), field(s, "alias", "공유용 닉네임")),
      btn(
        "설정 저장",
        async () => {
          await saveDoc(s);
          toast("저장했습니다.");
        },
        "primary",
      ),
    ),
    box(
      h("데이터 관리"),
      hint(
        android
          ? "앱에 전적과 덱을 저장합니다. 앱 삭제 전에 DPK를 별도 보관하세요."
          : "브라우저의 IndexedDB를 사용합니다. 사이트 데이터를 삭제하면 기록을 잃습니다. 정기적으로 DPK를 별도 보관하세요.",
      ),
      btn("백업 관리", () => navigate("SYNC")),
    ),
    privacy(),
  );
}
async function syncPage() {
  const panel = await backupPanel(),
    drive = await drivePanel();
  if (current !== "SYNC") return;
  const counts = hint("기기 저장소 · 대회 및 대전 " + events().length + "건 / 덱 " + decks().length + "개");
  counts.id = "sync-counts";
  main().append(
    counts,
    drive,
    panel,
    peerPanel(),
    privacy(),
  );
}
async function navigate(k, arg) {
  try {
    if (!leaveEvent() || (window.leaveMaker && !window.leaveMaker())) return;
    cleanup();
    cleanup = () => {};
    subBack = null;
    current = k;
    if (!android && location.protocol !== "file:") history.replaceState(null, "", k === "HOME" ? location.pathname : "#" + k);
    if (android && android.section) android.section(k);
    main().replaceChildren();
    scrollTo(0, 0);
    nav();
    heading(
      k === "HOME"
        ? "BATTLE CITY"
        : k === "MAKER"
          ? "BATTLE CITY  /  STUDIO"
          : k,
      menus[k] || "더보기",
      android
        ? btn("닫기", () => {
            if (!window.leaveMaker || window.leaveMaker()) android.close();
          })
        : k === "HOME"
          ? div("topActions", driveButton(), btn("＋ 대회 등록", () => editEvent(), "primary"))
          : null,
    );
    if(k==="HOME"){
       const logo=$("#brand").cloneNode();logo.removeAttribute("id");logo.className="mobileLogo";
       $("header").prepend(logo);
    }
    if (k === "MORE") {
      main().append(
        grid(
          ...(android && android.tool
            ? [
                btn("전적 이미지 공유", () => android.tool("share")),
                btn("JSON 백업·복원 / CSV 저장", () => android.tool("backup")),
              ]
            : []),
          ...Object.keys(menus)
            .filter(
              (n) => !["HOME", "RECORD", "MAKER", "STATISTICS"].includes(n),
            )
            .map((n) => btn(menus[n], () => navigate(n))),
        ),
      );
      return;
    }
    await {
      HOME: home, CENTER:showCenter,
      RECORD: recordPage,
      DECK: deckPage,
      STATISTICS: () => insight(0),
      META: () => insight(1),
      TROPHY: () => insight(2, arg),
      ID: identity,
      PROOF: proof,
      SYNC: syncPage,
      SETTINGS: settings,
      MAKER: window.maker,
    }[k]();
    if (android && !driveStarted) {
      driveStarted = true;
      await bootDrive();
    } else if (k === "SYNC" && current === k) {
      scheduleDrive();
    }
  } catch (e) {
    fail(e);
  }
}
(async () => {
  if (android) document.body.className = "native";
  await init();
  const startPage = location.hash.slice(1).toUpperCase();
  await navigate(Object.hasOwn(menus, startPage) ? startPage : "HOME");
  if (!android && location.protocol !== "file:" && "serviceWorker" in navigator)
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .catch(() => toast("오프라인 캐시를 사용할 수 없습니다."));
  if (!android) await bootDrive();
})().catch((e) =>
  main().append(
    box(
      h("저장소를 열 수 없습니다."),
      hint("사이트 데이터 권한과 HTTPS 연결을 확인하세요."),
      hint(e.message),
    ),
  ),
);
