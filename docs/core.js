"use strict";
const android = window.Pocket,
  $ = (s) => document.querySelector(s),
  uid = () => crypto.randomUUID(),
  clone = (x) => JSON.parse(JSON.stringify(x)),
  now = () => String(Date.now()),
  today = () => {
    let d = new Date();
    return new Date(d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  },
  newDoc = (kind) => ({ kind, id: uid(), created: now() }),
  clamp = (x, min, max) => Math.max(min, Math.min(max, x)),
  sleep = (t) => new Promise((r) => setTimeout(r, t));
function node(tag, cls = "", ...c) {
  let n = document.createElement(tag);
  n.className = cls;
  n.append(...c.filter((x) => x != null));
  return n;
}
const div = (cls, ...c) => node("div", cls, ...c),
  row = (...c) => div("row", ...c),
  grid = (...c) => div("grid", ...c),
  box = (...c) => div("box", ...c),
  stack = (...c) => div("stack", ...c),
  between = (...c) => div("between", ...c),
  h = (t) => node("h2", "", t),
  hint = (t) => node("p", "hint", t),
  bold = (t) => node("strong", "", t),
  main = () => $("#main"),
  details = (t, ...c) => node("details", "", node("summary", "", t), ...c);
function toast(t) {
  let n = $("#toast");
  n.textContent = t;
  n.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (n.hidden = true), 4600);
}
function fail(e) {
  toast(e?.message || String(e));
}
function check(ok, msg = "손상되었거나 지원되지 않는 형식입니다.") {
  if (!ok) throw Error(msg);
}
function btn(t, fn, cls = "") {
  let n = node("button", cls, t);
  n.type = "button";
  n.onclick = async () => {
    if (n.disabled) return;
    n.disabled = true;
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      n.disabled = false;
    }
  };
  return n;
}
function field(o, k, t, type = "text", on = () => {}, opts = {}) {
  let a = Array.isArray(type),
    n = node(a ? "select" : type === "memo" ? "textarea" : "input");
  if (a) {
    for (let v of type) n.add(new Option(v || "전체 · 선택 안 함", v));
  } else if (type !== "memo") n.type = type;
  n.setAttribute("aria-label", t);
  Object.assign(n, opts);
  if (type === "checkbox") n.checked = !!o[k];
  else n.value = o[k] ?? "";
  n.oninput = () => {
    o[k] = type === "checkbox" ? n.checked : n.value;
    Promise.resolve(on(o[k])).catch(fail);
  };
  return type === "checkbox"
    ? node("label", "check", n, t)
    : node("label", "field", t, n);
}
function files(t, fn, multi = false, cap = false, accept = "image/*") {
  let n = node("input");
  n.type = "file";
  n.accept = accept;
  n.multiple = multi;
  if (cap) n.setAttribute("capture", "environment");
  n.onchange = async () => {
    try {
      if (n.files.length) await fn([...n.files]);
    } catch (e) {
      fail(e);
    } finally {
      n.value = "";
    }
  };
  return node("label", "file", t, n);
}
function selectMap(t, items, chosen, on) {
  let n = node("select");
  n.setAttribute("aria-label", t);
  for (let [v, l] of items) n.add(new Option(l, v));
  n.value = chosen || "";
  n.onchange = () => Promise.resolve(on(n.value)).catch(fail);
  return node("label", "field", t, n);
}
function canvas(w, h) {
  let c = node("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
async function image(blob) {
  check(blob, "사진이 없습니다.");
  let im = new Image(),
    url = URL.createObjectURL(blob);
  try {
    im.src = url;
    await im.decode();
    return im;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const asBlob = (c, ext = "png") =>
    new Promise((ok, no) =>
      c.toBlob(
        (b) => (b ? ok(b) : no(Error("작은 해상도로 다시 시도하세요."))),
        ext === "jpg" ? "image/jpeg" : "image/png",
        0.95,
      ),
    ),
  encoder = new TextEncoder(),
  decoder = new TextDecoder();
async function hash(x) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        typeof x === "string" ? encoder.encode(x) : x,
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
function b64(a) {
  let s = "";
  for (let i = 0; i < a.length; i += 16384)
    s += String.fromCharCode(...a.subarray(i, i + 16384));
  return btoa(s);
}
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function download(blob, name, share = false) {
  if (android) {
    let a = new Uint8Array(await blob.arrayBuffer());
    check(android.begin(name, share), "다른 저장 작업이 진행 중입니다.");
    for (let i = 0; i < a.length; i += 131072)
      check(
        android.append(b64(a.subarray(i, i + 131072))),
        "저장 공간을 확인하세요.",
      );
    android.finishFile();
    return;
  }
  if (share) {
    let fs = [new File([blob], name, { type: blob.type })];
    if (navigator.canShare?.({ files: fs }))
      return navigator.share({ files: fs });
    toast("이 브라우저에서는 파일로 저장합니다.");
  }
  let a = node("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 45000);
}
function exportsFor(c, name) {
  let save = async (ext, share = false) => {
    if (share && !confirm("사진과 문구에 개인정보가 없는지 확인하셨나요?"))
      return;
    await download(await asBlob(c, ext), name + "." + ext, share);
  };
  return row(
    btn("PNG 저장", () => save("png"), "primary"),
    btn("JPG 저장", () => save("jpg")),
    btn("공유", () => save("png", true)),
  );
}
function ink(
  g,
  t,
  x,
  y,
  size,
  w,
  color = "#f2f5fe",
  weight = 700,
  align = "left",
  font = "system-ui,sans-serif",
) {
  g.font = weight + " " + size + "px " + font;
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(String(t ?? ""), x, y, w);
  g.textAlign = "left";
}
function rect(g, x, y, w, h, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
function place(g, img, x, y, w, h, p, k, r = 0) {
  if (!img) return;
  let z = Math.max(w / img.width, h / img.height) * Number(p[k + "Z"] || 1),
    a = img.width * z,
    b = img.height * z;
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.clip();
  g.drawImage(
    img,
    x + ((w - a) * Number(p[k + "X"] ?? 50)) / 100,
    y + ((h - b) * Number(p[k + "Y"] ?? 50)) / 100,
    a,
    b,
  );
  g.restore();
}
function position(p, k, fn) {
  return grid(
    ...["X", "Y", "Z"].map((a, i) => {
      p[k + a] ??= i === 2 ? "1" : "50";
      return field(
        p,
        k + a,
        ["가로 이동", "세로 이동", "확대 · 자르기"][i],
        "range",
        fn,
        {
          min: i === 2 ? 1 : 0,
          max: i === 2 ? 4 : 100,
          step: i === 2 ? 0.01 : 1,
        },
      );
    }),
  );
}
const W = "승리",
  L = "패배",
  D = "무승부",
  N = "미진행",
  played = [W, L, D],
  outcomes = [...played, "부전승", "쌍방패배", "기권", N],
  sw = "스위스",
  ko = "토너먼트",
  mix = "스위스 + 토너먼트",
  modes = ["개인전", "팀전", "자유 대전"],
  awards = [
    "우승",
    "준우승",
    "3위",
    "4위",
    "4강",
    "8강",
    "16강",
    "32강",
    "스위스 탈락",
    "중도 기권",
    "기타",
  ],
  types = ["공인 대회", "비공인 대회", "CS", "온라인 대회", "친선전", "기타"],
  cups = ["GOLD", "SILVER", "BRONZE", "COPPER"],
  metal = ["#f5c858", "#bfcfe0", "#b27a37", "#f47e5a"],
  palette = [
    "#7de6c1",
    "#79a6fc",
    "#ecbe6e",
    "#ed8b98",
    "#a598ef",
    "#66cddd",
    "#d3a3dc",
    "#85c37d",
  ],
  pct = (n, d) =>
    d ? (Math.round((n * 1000) / d) / 10).toFixed(1) + "%" : "기록 없음",
  free = (e) => e.mode === modes[2],
  team = (e) => e.mode === modes[1],
  mode = (e) => e.mode || modes[0];
function trophy(e) {
  if (free(e)) return -1;
  if (+e.rank > 0) return +e.rank <= 4 ? +e.rank - 1 : -1;
  let i = awards.indexOf(e.award);
  return i > 4 ? -1 : Math.min(i, 3);
}
function games(e, r) {
  return e.format === "Bo1"
    ? 1
    : [W, L].includes(r.g1) && r.g1 === r.g2
      ? 2
      : 3;
}
function count(arr = []) {
  let c = {
    w: 0,
    l: 0,
    d: 0,
    add(s) {
      if (s === W) this.w++;
      if (s === L) this.l++;
      if (s === D) this.d++;
    },
    get n() {
      return this.w + this.l + this.d;
    },
    get rate() {
      return pct(this.w, this.w + this.l);
    },
    get line() {
      return this.w + "승 " + this.l + "패 " + this.d + "무";
    },
  };
  arr.forEach((s) => c.add(s));
  return c;
}
function auto(e, r) {
  let c = count([r.g1, r.g2, r.g3].slice(0, games(e, r))),
    t = e.format === "Bo1" ? 1 : 2;
  return c.w >= t ? W : c.l >= t ? L : c.n === (t === 1 ? 1 : 3) ? D : N;
}
const result = (e, r) => r.override || auto(e, r),
  official = (e, r) => (team(e) ? r.teamResult || N : result(e, r));
function active(e) {
  let alive = e.structure === ko || e.qualified === "진출";
  return (e.rounds || []).filter((r) => {
    if (r.stage !== ko) return true;
    if (!alive) return false;
    alive = [W, "부전승"].includes(official(e, r));
    return true;
  });
}
const sortEvents = (a, b) =>
  a.date.localeCompare(b.date) ||
  Number(a.created) - Number(b.created) ||
  a.id.localeCompare(b.id);
function filtered(es, f = {}) {
  return es
    .filter(
      (e) =>
        (!f.from || e.date >= f.from) &&
        (!f.to || e.date <= f.to) &&
        (!f.deck || e.deck === f.deck) &&
        (!f.mode || mode(e) === f.mode) &&
        (!f.type || e.type === f.type) &&
        (!f.format || e.format === f.format) &&
        (!f.event || e.id === f.event) &&
        (!f.min || +e.players >= +f.min) &&
        (!f.max || +e.players <= +f.max) &&
        (!f.where ||
          (e.type === "온라인 대회" ? "온라인" : "오프라인") === f.where),
    )
    .sort(sortEvents);
}
function matches(e, r, f) {
  return (
    (!f.opponent || (r.opponent || "미확인") === f.opponent) &&
    (!f.result || result(e, r) === f.result) &&
    (!f.stage || r.stage === f.stage) &&
    (!f.tag || (r.tags || "").includes(f.tag)) &&
    (!f.q ||
      Object.values(r).some(
        (v) =>
          typeof v === "string" && v.toLowerCase().includes(f.q.toLowerCase()),
      ))
  );
}
function inc(m, k, n = 1) {
  m.set(k, (m.get(k) || 0) + n);
}
function stats(es, f = {}) {
  let s = {
      cups: [0, 0, 0, 0],
      entries: 0,
      places: 0,
      streak: 0,
      best: 0,
      titles: 0,
      max: 0,
      rows: [],
      rivals: new Map(),
      reasons: new Map(),
      champions: new Map(),
    },
    run = 0;
  for (let k of [
    "all",
    "solo",
    "individual",
    "teams",
    "casual",
    "Bo1",
    "Bo3",
    "games",
    "first",
    "second",
    "side",
    "formal",
    "swiss",
    "cut",
    "g1",
    "g2",
    "g3",
  ])
    s[k] = count();
  for (let e of filtered(es, f)) {
    let rs = active(e).filter((r) => matches(e, r, f));
    if (!rs.length && (f.opponent || f.result || f.stage || f.q || f.tag))
      continue;
    if (!free(e)) {
      s.entries++;
      s.max = Math.max(s.max, +e.players);
      let c = trophy(e);
      if (c >= 0) s.cups[c]++;
      if (c >= 0 || awards.slice(5, 8).includes(e.award)) s.places++;
      run = c === 0 ? run + 1 : 0;
      s.titles = Math.max(run, s.titles);
      if (e.winner) inc(s.champions, e.winner);
    }
    for (let r of rs) {
      let v = result(e, r);
      s.rows.push({ e, r, v });
      s.all.add(v);
      s[e.format].add(v);
      s[free(e) ? "casual" : team(e) ? "individual" : "solo"].add(v);
      if (team(e)) s.teams.add(r.teamResult);
      let o = v === "부전승" ? W : ["쌍방패배", "기권"].includes(v) ? L : v;
      s.formal.add(o);
      s[r.stage === ko ? "cut" : "swiss"].add(o);
      if (v === W) s.best = Math.max(++s.streak, s.best);
      else if (played.includes(v)) s.streak = 0;
      if (v === L)
        for (let t of (r.tags || "").split(", ").filter(Boolean))
          inc(s.reasons, t);
      if (played.includes(v)) inc(s.rivals, r.opponent || "미확인");
      if (v === "부전승" || r.override === N) continue;
      for (let i = 1; i <= games(e, r); i++) {
        let g = r["g" + i];
        s.games.add(g);
        s["g" + i].add(g);
        if (i > 1) s.side.add(g);
        if (r["turn" + i] === "선공") s.first.add(g);
        if (r["turn" + i] === "후공") s.second.add(g);
      }
    }
  }
  return s;
}
function meta(es, f = {}, which = 0) {
  let m = { total: 0, known: 0, n: 0, data: new Map(), base: new Map() };
  for (let e of filtered(es, f)) {
    if (which === 1) {
      m.n++;
      for (let r of active(e))
        if (matches(e, r, f) && played.includes(result(e, r))) {
          m.total++;
          if (r.opponent) {
            m.known++;
            inc(m.data, r.opponent);
          }
        }
      continue;
    }
    if (free(e)) continue;
    let fields = (e.field || []).filter(
      (x) => x.confirmed !== "no" && (which !== 2 || !!x.pass),
    );
    if (
      which === 2 &&
      (!fields.length || e.structure === sw || !(+e.qualifiedCount > 0))
    )
      continue;
    m.n++;
    m.total += +(which === 2 ? e.qualifiedCount : e.players);
    for (let x of fields) {
      let n = +(which === 2 ? x.pass : x.count);
      inc(m.data, x.deck, n);
      m.known += n;
      inc(m.base, x.deck, +x.count);
    }
  }
  m.list = [...m.data].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return m;
}
