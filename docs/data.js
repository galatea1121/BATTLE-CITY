"use strict";
let database,
  docs = [],
  device,
  busy = false;
const events = () => docs.filter((x) => x.kind === "event").sort(sortEvents),
  decks = () => docs.filter((x) => x.kind === "deck"),
  stamp = () => new Date().toLocaleString("ko-KR");
function tx(k, mode, fn) {
  return new Promise((ok, no) => {
    let t = database.transaction(k, mode),
      r = fn(t.objectStore(k));
    t.oncomplete = () => ok(r?.result);
    t.onabort = t.onerror = () => no(t.error || Error("저장 실패"));
  });
}
const read = (k) => tx("local", "readonly", (s) => s.get(k)),
  write = (k, v) => tx("local", "readwrite", (s) => s.put(v, k)),
  removeKey = (k) => tx("local", "readwrite", (s) => s.delete(k));
async function init() {
  database = await new Promise((ok, no) => {
    let r = indexedDB.open("duel-pocket-v31", 1);
    r.onupgradeneeded = () => {
      for (let k of ["local", "docs"]) r.result.createObjectStore(k);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  device = android ? android.device() : (await read("device")) || uid();
  await write("device", device);
  await reload();
}
async function reload() {
  docs = (
    android
      ? JSON.parse(android.documents())
      : await tx("docs", "readonly", (s) => s.getAll())
  ).map((d) =>
    d.rev
      ? d
      : Object.assign(d, {
          rev: "legacy-" + d.id,
          clock: "{}",
          device: "legacy",
          dataVersion: "0",
          schema: "2",
          modified: d.created || "0",
          sync: "pending",
          deleted: "no",
        }),
  );
}
function compare(a, b) {
  let A = JSON.parse(a.clock),
    B = JSON.parse(b.clock),
    m = false,
    l = false;
  for (let k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    let n = (A[k] || 0) - (B[k] || 0);
    m ||= n > 0;
    l ||= n < 0;
  }
  return m && l
    ? "conflict"
    : m
      ? "local"
      : l
        ? "incoming"
        : a.rev === b.rev
          ? "same"
          : "conflict";
}
function bump(d, ...parents) {
  let clock = {},
    v = 0;
  for (let a of parents.filter(Boolean)) {
    v = Math.max(v, +a.dataVersion || 0);
    for (let [k, n] of Object.entries(JSON.parse(a.clock || "{}")))
      clock[k] = Math.max(clock[k] || 0, n);
  }
  clock[device] = (clock[device] || 0) + 1;
  return {
    ...d,
    clock: JSON.stringify(clock),
    device,
    modified: now(),
    dataVersion: String(v + 1),
    schema: "2",
    deleted: d.kind === "tombstone" ? "yes" : "no",
    sync: "pending",
    rev: uid(),
  };
}
function valid(d) {
  function visit(o, n) {
    check(n <= 6 && o && Object.getPrototypeOf(o) === Object.prototype);
    for (let [k, v] of Object.entries(o)) {
      check(!["__proto__", "prototype", "constructor"].includes(k));
      if (Array.isArray(v)) v.forEach((x) => visit(x, n + 1));
      else check(typeof v === "string");
    }
  }
  visit(d, 0);
  check(
    /^[a-z0-9-]{1,90}$/.test(d.id) &&
      ["settings", "profile", "event", "deck", "tombstone"].includes(d.kind) &&
      d.schema === "2" &&
      d.rev &&
      d.clock,
  );
  let c = JSON.parse(d.clock);
  check(
    c &&
      Object.getPrototypeOf(c) === Object.prototype &&
      Object.entries(c).every(
        ([k, v]) =>
          /^[a-z0-9-]{1,90}$/.test(k) && Number.isSafeInteger(v) && v >= 0,
      ),
  );
  if (d.kind === "tombstone") {
    check(d.deleted === "yes");
    return;
  }
  for (let k of ["settings", "profile"]) check((d.kind === k) === (d.id === k));
  if (d.kind === "deck") check(d.name?.trim(), "덱 이름을 확인하세요.");
  if (d.kind === "event") {
    check(
      d.name?.trim() &&
        d.deck?.trim() &&
        /^\d{4}-\d\d-\d\d$/.test(d.date) &&
        new Date(d.date).toISOString().slice(0, 10) === d.date &&
        ["Bo1", "Bo3"].includes(d.format) &&
        [sw, ko, mix].includes(d.structure) &&
        +d.players > 0 &&
        Number.isSafeInteger(+d.players),
      "대회명, 날짜, 덱과 인원을 확인하세요.",
    );
    if (team(d))
      check(
        +d.teams >= 2 &&
          +d.members >= 2 &&
          +d.teams * +d.members === +d.players,
        "전체 인원은 팀 수 × 팀당 인원입니다.",
      );
    let ids = new Set(),
      names = new Set(),
      n = 0,
      p = 0;
    for (let r of d.rounds || []) {
      check(
        r.id &&
          !ids.has(r.id) &&
          [sw, ko].includes(r.stage) &&
          outcomes.includes(result(d, r)),
      );
      ids.add(r.id);
      for (let i = 1; i <= 3; i++)
        check(!r["g" + i] || [...played, N].includes(r["g" + i]));
      if (r.teamResult) check(outcomes.includes(r.teamResult));
    }
    for (let x of d.field || []) {
      check(
        x.deck?.trim() &&
          !names.has(x.deck) &&
          +x.count >= 1 &&
          Number.isInteger(+x.count) &&
          (!x.pass ||
            (Number.isInteger(+x.pass) && +x.pass >= 0 && +x.pass <= +x.count)),
        "참가 덱과 진출 수를 확인하세요.",
      );
      names.add(x.deck);
      n += +x.count;
      p += +x.pass || 0;
    }
    check(
      n <= +d.players &&
        p <= +(d.qualifiedCount || 0) &&
        +(d.qualifiedCount || 0) <= +d.players,
      "참가 또는 진출 인원 합계를 확인하세요.",
    );
  }
}
async function commit(arr, replace = false, expected = null) {
  for (let d of arr) valid(d);
  if (android)
    check(android.commit(JSON.stringify(arr), replace), "앱 저장 실패");
  else {
    let conflictFound = false;
    try {
      await tx("docs", "readwrite", (store) => {
        const writeChanges = () => {
          if (replace) store.clear();
          for (const d of arr) store.put(d, d.id);
        };
        if (!expected) return writeChanges();
        // Compare and write in the same transaction so a second tab cannot lose an edit.
        const previous = store.getAll();
        previous.onsuccess = () => {
          const rows = previous.result;
          if (rows.length !== expected.size ||
              rows.some(d => (d.rev || "legacy-" + d.id) !== expected.get(d.id))) {
            conflictFound = true;
            store.transaction.abort();
          } else writeChanges();
        };
      });
    } catch (error) {
      if (conflictFound) throw Error("다른 화면에서 전적을 수정했습니다. 다시 동기화하세요.");
      throw error;
    }
  }
  await reload();
}
async function saveDoc(d) {
  check(!busy, "전송이 끝나면 저장하세요.");
  await reload();
  let prev = docs.find((a) => a.id === d.id);
  if (
    prev &&
    prev.rev !== d.rev &&
    !confirm("다른 화면에서 수정한 기록입니다. 현재 편집 내용으로 저장할까요?")
  )
    throw Error("저장 취소");
  let next = bump(d, prev);
  await commit([next]);
  Object.assign(d, next);
  scheduleDrive();
}
async function delDoc(d) {
  if (confirm("“" + d.name + "” 기록을 삭제할까요?")) {
    await saveDoc({
      kind: "tombstone",
      id: d.id,
      created: d.created,
      rev: d.rev,
      deletedAt: now(),
    });
    return true;
  }
}
async function getMedia(id) {
  if (!/^[0-9a-f]{64}$/.test(id)) return;
  let b = await read("img:" + id);
  if (!b && android) {
    let data = android.photo(id);
    if (data) b = new Blob([un64(data)]);
  }
  return b;
}
async function storeMedia(blob) {
  check(
    blob && blob.size > 0 && blob.size <= 32 * 1024 * 1024,
    "사진은 장당 32MB까지 지원합니다.",
  );
  await image(blob);
  let a = new Uint8Array(await blob.arrayBuffer()),
    id = await hash(a);
  if (android)
    check(android.install(id, b64(a)), "사진을 저장하지 못했습니다.");
  else await write("img:" + id, blob);
  return id;
}
function refs(rows, opt = { all: true }) {
  let keys = {
      cover: "deck",
      deckPhoto: "deck",
      photo: "match",
      avatar: "profile",
      card: "profile",
      bg: "bg",
    },
    ids = new Set();
  function walk(obj) {
    for (let [k, v] of Object.entries(obj)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && Object.hasOwn(keys, k) && (opt.all || opt[keys[k]])) {
        check(/^[a-f0-9]{64}$/.test(v));
        ids.add(v);
      }
    }
  }
  rows.forEach(walk);
  return ids;
}
async function pack(rows, scope = "all", opt = {}, proof = false) {
  let p = {
    format: "DUEL_POCKET",
    version: 2,
    scope,
    created: now(),
    docs: rows,
    images: {},
  };
  for (let id of refs(rows, opt)) {
    let b = await getMedia(id);
    if (b) p.images[id] = b64(new Uint8Array(await b.arrayBuffer()));
  }
  if (proof) {
    let q = await read("proof");
    if (q) {
      p.proof = q;
      p.evidence = {};
      for (let it of q.items) {
        let b = await read("proof:" + it.id);
        check(b, "증빙 원본 없음");
        p.evidence[it.id] = b64(new Uint8Array(await b.arrayBuffer()));
      }
    }
  }
  let raw = JSON.stringify(p);
  return JSON.stringify({ dpk: 2, sha256: await hash(raw), payload: raw });
}
async function unpack(s, remote = false) {
  let o = JSON.parse(s);
  check(
    o.dpk === 2 &&
      typeof o.payload === "string" &&
      (await hash(o.payload)) === o.sha256,
    "DPK 버전 또는 체크섬 오류",
  );
  let p = JSON.parse(o.payload);
  check(
    p.format === "DUEL_POCKET" &&
      p.version === 2 &&
      Array.isArray(p.docs) &&
      p.images &&
      (!remote || (!p.proof && !p.evidence)),
  );
  let keys = new Set();
  for (let d of p.docs) {
    valid(d);
    check(!keys.has(d.id));
    keys.add(d.id);
  }
  let ids = refs(p.docs);
  for (let [id, s] of Object.entries(p.images))
    check(ids.has(id) && (await hash(un64(s))) === id, "첨부 파일 손상");
  if (p.proof) {
    check(Array.isArray(p.proof.items));
    for (let it of p.proof.items) {
      check(/^[a-z0-9-]{1,90}$/.test(it.id));
      await image(new Blob([un64(p.evidence[it.id])]));
    }
  }
  return p;
}
function conflict(a, b) {
  let desc = (d) =>
    (d.kind === "tombstone" ? "삭제" : d.name || d.kind) +
    " · " +
    new Date(+d.modified).toLocaleString() +
    " · " +
    d.device.slice(0, 6);
  let v = prompt(
    "동시 변경 · 1 또는 2를 입력하세요.\n1. 이 기기  " +
      desc(a) +
      "\n2. 수신  " +
      desc(b) +
      "\n취소하면 병합을 중단합니다.",
  );
  return v === "1" ? a : v === "2" ? b : null;
}
function reconcile(local, incoming, resolve = conflict) {
  let byId = new Map(local.map((d) => [d.id, d])),
    updates = [];
  for (let d of incoming) {
    let old = byId.get(d.id),
      order = old ? compare(old, d) : "incoming";
    if (order === "same" || order === "local") continue;
    if (order === "conflict") {
      let answer = resolve(old, d);
      check(answer, "병합을 취소했습니다.");
      d = bump(answer, old, d);
    }
    byId.set(d.id, d);
    updates.push(d);
  }
  return { updates, all: [...byId.values()] };
}
async function log(t) {
  await write(
    "log",
    [stamp() + "  " + t, ...((await read("log")) || [])].slice(0, 30),
  );
}
async function snapshot() {
  let a = (await read("snapshots")) || [];
  a.unshift({ time: stamp(), s: await pack(docs) });
  await write("snapshots", a.slice(0, 6));
}
async function applyPack(p, replace = false) {
  check(!busy, "동기화가 끝난 뒤 다시 시도하세요.");
  await reload();
  const baseline = new Map(docs.map(d => [d.id, d.rev]));
  if (replace)
    check(
      p.scope === "all" && confirm("전적과 프로필을 자동 백업 후 교체할까요?"),
      "교체 취소",
    );
  let next = replace ? p.docs : reconcile(docs, p.docs).updates;
  await snapshot();
  for (let s of Object.values(p.images)) await storeMedia(new Blob([un64(s)]));
  if (p.proof && confirm("증빙 원본도 교체할까요?")) {
    for (let it of p.proof.items)
      await write("proof:" + it.id, new Blob([un64(p.evidence[it.id])]));
    await write("proof", p.proof);
  }
  await commit(next, replace, baseline);
  scheduleDrive();
  if (replace) await removeKey("driveBatches");
  await log((replace ? "교체 " : "병합 ") + next.length + "건");
  return next.length;
}
async function backupPanel() {
  let o = { scope: "전체", profile: true },
    choose = stack(),
    area = stack();
  function scope() {
    choose.replaceChildren();
    o.id = "";
    if (o.scope === "기간")
      choose.append(
        grid(field(o, "from", "시작", "date"), field(o, "to", "종료", "date")),
      );
    if (["대회", "덱"].includes(o.scope))
      choose.append(
        selectMap(
          "선택",
          [
            ["", "기록 선택"],
            ...(o.scope === "대회" ? events().reverse() : decks()).map((d) => [
              d.id,
              (d.date || "") + " " + d.name,
            ]),
          ],
          "",
          (v) => (o.id = v),
        ),
      );
  }
  async function exportFile() {
    await reload();
    let a = docs;
    if (o.scope === "기간") {
      check(o.from && o.to && o.from <= o.to, "기간을 입력하세요.");
      a = filtered(events(), o);
    } else if (o.scope !== "전체") {
      check(o.id, "기록을 선택하세요.");
      a = docs.filter((d) => d.id === o.id || d.deckId === o.id);
    }
    if (o.profile)
      a = [
        ...new Set([
          ...a,
          ...docs.filter((d) => d.kind === "profile" || d.kind === "settings"),
        ]),
      ];
    else a = a.filter((d) => !["profile", "settings"].includes(d.kind));
    let data = await pack(
      a,
      o.scope === "전체" && o.profile ? "all" : "selected",
      { all: o.images },
      o.proof,
    );
    await download(
      new Blob([data]),
      "BATTLE_CITY_BACKUP_" + today().replaceAll("-", "") + ".dpk",
    );
  }
  async function inspect(raw) {
    let p = await unpack(raw),
      selected = new Set(p.docs.map((d) => d.id));
    let n = details("가져올 기록 선택");
    for (let d of p.docs)
      n.append(
        field(
          { on: true },
          "on",
          (d.date || "") + " " + (d.name || d.kind) + " · " + d.id.slice(0, 6),
          "checkbox",
          (v) => (v ? selected.add(d.id) : selected.delete(d.id)),
        ),
      );
    async function run(replace) {
      let rows = p.docs.filter((d) => selected.has(d.id));
      check(
        replace ? rows.length === p.docs.length : rows.length > 0,
        "선택 범위를 확인하세요.",
      );
      let use = refs(rows),
        images = Object.fromEntries(
          Object.entries(p.images).filter(([k]) => use.has(k)),
        );
      let c = await applyPack({ ...p, docs: rows, images }, replace);
      toast(c + "건 적용");
      await navigate("SYNC");
    }
    area.replaceChildren(
      bold("검증 완료 · " + p.docs.length + "개 문서"),
      n,
      row(
        btn("선택 병합", () => run(false), "primary"),
        p.scope === "all" ? btn("전체 교체", () => run(true), "danger") : null,
      ),
    );
    area.scrollIntoView();
  }
  let transfer = { images: false };
  async function driveExport() {
    check(!busy, "동기화가 끝난 후 다시 시도하세요.");
    await reload();
    check(docs.length > 0, "이 기기에 내보낼 전적이 없습니다.");
    const data = await pack(docs, "all", {all: transfer.images});
    const name = "BATTLE_CITY_" + today() + ".dpk";
    const blob = new Blob([data], {type:"application/octet-stream"});
    const file = new File([blob], name, {type:blob.type});
    if (navigator.canShare?.({files:[file]})) {
      try {
        await navigator.share({files:[file]});
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    await download(blob, name);
    toast("다운로드한 DPK 파일을 Google Drive에 올려 주세요.");
  }
  const quick = box(h("Drive로 파일 옮기기"),
    hint("휴대폰에서는 공유할 앱으로 Drive를 선택하세요. PC에서는 내려받은 DPK 파일을 내 드라이브에 올리세요."),
    field(transfer, "images", "전적 · 덱 · 프로필 사진 포함", "checkbox"),
    row(btn("공유 또는 다운로드", driveExport), files("Drive 파일 가져오기", async a => inspect(await a[0].text()), false, false, "*/*"),
        setupLink("내 드라이브 열기", "https://drive.google.com/drive/my-drive")),
    hint("가져온 뒤 ‘선택 병합’을 누르면 기존 기록과 합쳐집니다. DPK 파일은 암호화되지 않습니다."));
  let snaps = details(
    "자동 백업 · 최근 6회",
    hint(
      "사진 참조를 보존합니다. 이전 시점으로 돌아가려면 전체 교체를 선택하세요.",
    ),
  );
  for (let x of (await read("snapshots")) || [])
    snaps.append(btn(x.time, () => inspect(x.s)));
  snaps.append(
    btn(
      "자동 사본 정리",
      async () => {
        if (confirm("자동 사본을 삭제할까요?")) {
          await removeKey("snapshots");
          navigate("SYNC");
        }
      },
      "danger",
    ),
  );
  return box(
    quick,
    h("백업 · 복원"),
    field(o, "scope", "범위", ["전체", "대회", "덱", "기간"], scope),
    choose,
    field(o, "profile", "프로필 · 디자인 포함", "checkbox"),
    field(o, "images", "전적 · 프로필 사진 포함", "checkbox"),
    field(o, "proof", "민감한 증빙 원본 포함 · 로컬 파일에만 저장", "checkbox"),
    hint(
      "DPK는 암호화되지 않은 파일입니다. 덱 제작 원본 프로젝트는 이 기기에만 남습니다.",
    ),
    row(
      btn("DPK 내보내기", exportFile, "primary"),
      files(
        "DPK 불러오기",
        async (a) => inspect(await a[0].text()),
        false,
        false,
        "*/*",
      ),
    ),
    area,
    snaps,
    details("동기화 기록", ...((await read("log")) || []).map(hint)),
  );
}
