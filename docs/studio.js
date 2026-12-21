"use strict";
const idKeys = {
  nick: "닉네임",
  avatar: "프로필 사진",
  card: "대표 카드",
  deck: "주력 덱",
  country: "국가",
  bio: "자기소개",
  score: "전체 전적",
  rate: "전체 승률",
  solo: "개인전",
  individual: "팀전 개인",
  casual: "자유 대전",
  cups: "트로피",
  entries: "대회 참가",
  career: "주요 입상",
  best: "최고 연승",
  titles: "연속 우승",
  max: "최대 규모",
  period: "기간",
};
async function drawID(p, es, media = getMedia) {
  let b = p.layout === "X 배너",
    w = b ? 1500 : 1080,
    h = b ? 500 : 1440,
    c = canvas(w, h),
    g = c.getContext("2d"),
    colors = idColors(p),
    fg = colors.fg,
    a = colors.accent,
    show = (k) => p["hide" + k] !== "yes",
    f = { from: p.from, to: p.to, deck: p.filterDeck, mode: p.mode },
    s = stats(es, f),
    period =
      p.from || p.to
        ? (p.from || "처음") + " — " + (p.to || "현재")
        : "전체 기간";
  let grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, colors.bg);
  grad.addColorStop(1, colors.hero);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let k of ["bg", "avatar", "card"])
    if (p[k] && show(k)) {
      let blob = await media(p[k]);
      if (!blob) continue;
      let im = await image(blob);
      if (k === "bg") {
        place(g, im, 0, 0, w, h, p, k);
        g.fillStyle = colors.overlay;
        g.fillRect(0, 0, w, h);
      }
      if (k === "avatar")
        place(g, im, b ? 58 : 62, b ? 57 : 115, 146, 146, p, k, 80);
      if (k === "card")
        place(
          g,
          im,
          b ? 1160 : 711,
          b ? 46 : 68,
          b ? 279 : 303,
          b ? 389 : 422,
          p,
          k,
          24,
        );
    }
  const nx = show("avatar") && p.avatar ? 244 : 64,
    t = (v, x, y, size, width, color = fg) =>
      ink(g, v, x, y, size, width, color),
    label = (v, x, y, width) => t(v, x, y, b ? 21 : 26, width, a);
  rect(g, 0, 0, w, 9, 0, a);
  label(
    b ? "DUELIST     /     03" : "DUELIST ID     /     BATTLE CITY",
    b ? 244 : 64,
    b ? 60 : 73,
    620,
  );
  if (show("nick"))
    t(
      p.nick || "DUELIST",
      nx,
      b ? 138 : 193,
      b ? 61 : 65,
      (b ? 810 : 670) - nx,
    );
  label(
    [show("deck") && p.deck, show("country") && p.country]
      .filter(Boolean)
      .join("   /   "),
    nx,
    b ? 182 : 247,
    (b ? 800 : 680) - nx,
  );
  if (show("bio"))
    t(p.bio || "", b ? 244 : 64, b ? 224 : 330, 26, b ? 840 : 595);
  if (show("period")) t(period, b ? 244 : 64, b ? 261 : 389, 22, 580);
  if (!b) rect(g, 55, 531, 970, 348, 34, colors.card);
  if (show("rate")) {
    label("전체 승률", b ? 877 : 100, b ? 76 : 596, 200);
    t(s.all.rate, b ? 870 : 95, b ? 155 : 690, b ? 59 : 88, b ? 260 : 440);
  }
  if (show("score"))
    t(s.all.line, b ? 877 : 585, b ? 197 : 678, b ? 25 : 43, b ? 246 : 390, a);
  if (show("cups"))
    for (let i = 0; i < 4; i++) {
      let x = (b ? 320 : 93) + i * (b ? 206 : 232),
        y = b ? 303 : 740;
      cup(g, i, x, y, 85);
      t(cups[i], x + 92, y + 30, 20, 114, metal[i]);
      t(String(s.cups[i]), x + 92, y + 79, 42, 95);
    }
  let info = [
    ["solo", s.solo.rate],
    ["individual", s.individual.rate],
    ["casual", s.casual.rate],
    ["entries", s.entries + "회"],
    ["best", s.best + "연승"],
    ["titles", s.titles + "회"],
    ["max", s.max ? s.max + "명" : "기록 없음"],
  ].filter(([k]) => show(k));
  let career = filtered(es, f)
    .filter((e) => trophy(e) >= 0)
    .reverse()
    .slice(0, b ? 1 : 2)
    .map(
      (e) =>
        e.name +
        "  " +
        (trophy(e) === 3 && e.award === "4강" ? "4강" : awards[trophy(e)]),
    )
    .join("   ·   ");
  if (b) {
    t(
      info.map(([k, v]) => idKeys[k] + " " + v).join("  ·  "),
      315,
      430,
      20,
      805,
    );
    if (show("career")) t(career, 315, 458, 19, 800, a);
  } else {
    info.forEach(([k, v], i) => {
      let x = 68 + (i % 3) * 326,
        y = 952 + Math.floor(i / 3) * 118;
      label(idKeys[k], x, y, 298);
      t(v, x, y + 57, 42, 283);
    });
    if (show("career") && career) {
      label("주요 입상", 68, 1310, 230);
      t(career, 68, 1353, 30, 934);
    }
  }
  const left=b?315:68, lh=b?34:58;
  if($("#brand")?.naturalWidth)g.drawImage($("#brand"),left,h-lh-3,lh*16/9,lh);
  t(
    "사용자의 자가 기록 기반 프로필 · 공식 인증 아님",
    left+lh*16/9+14,
    h - 20,
    b ? 16 : 20,
    940,
    colors.mute,
  );
  return c;
}
function identity() {
  let p = clone(
      docs.find((d) => d.kind === "profile") || {
        ...newDoc("profile"),
        id: "profile",
        colorMode: "앱 테마 따라가기",
        layout: "세로 인장",
        nick: docs.find((d) => d.kind === "settings")?.nick || "",
      },
    ),
    preview = div("preview"),
    ticket = 0;
  const paint = async () => {
      let n = ++ticket,
        c = await drawID(p, events());
      if (n === ticket)
        preview.replaceChildren(c, exportsFor(c, "DUELIST_" + c.width));
    },
    f = (k, t, type = "text") => field(p, k, t, type, paint);
  let controls = box(
    h("프로필"),
    f("layout", "출력 규격", ["세로 인장", "X 배너"]),
    grid(
      f("nick", "닉네임"),
      f("deck", "주력 덱"),
      f("country", "국가"),
      f("bio", "자기소개"),
    ),
    idColorControls(p, paint),
    details(
      "집계 범위",
      grid(
        f("from", "시작일", "date"),
        f("to", "종료일", "date"),
        f("mode", "구분", ["", ...modes]),
        f("filterDeck", "사용 덱", [
          "",
          ...new Set(events().map((e) => e.deck)),
        ]),
      ),
    ),
  );
  for (let k of ["avatar", "card", "bg"]) {
    let chooser = details(
      idKeys[k] || "배경 이미지",
      photo(p, k, "사진 선택", paint),
      position(p, k, paint),
    );
    if (k === "card")
      for (let d of decks().filter((d) => d.cover))
        chooser.append(
          btn(d.name, () => {
            p.card = d.cover;
            return paint();
          }),
        );
    controls.append(chooser);
  }
  controls.append(
    details(
      "표시 항목",
      grid(
        ...Object.entries(idKeys).map(([k, v]) =>
          field({ on: p["hide" + k] !== "yes" }, "on", v, "checkbox", (x) => {
            p["hide" + k] = x ? "" : "yes";
            return paint();
          }),
        ),
      ),
    ),
    btn(
      "디자인 저장",
      async () => {
        await saveDoc(p);
        toast("저장했습니다.");
      },
      "primary",
    ),
  );
  main().append(div("studio", controls, preview));
  paint().catch(fail);
}
function masked(img, item) {
  let c = canvas(Math.min(1800, img.width), 1);
  c.height = Math.max(1, Math.round((c.width * img.height) / img.width));
  if (c.height > 6000) {
    c.width = Math.max(1, Math.round((c.width * 6000) / c.height));
    c.height = 6000;
  }
  let g = c.getContext("2d");
  g.drawImage(img, 0, 0, c.width, c.height);
  for (let m of item.masks || []) {
    let [x, y, w, h] = [
      m.x * c.width,
      m.y * c.height,
      m.w * c.width,
      m.h * c.height,
    ].map(Math.round);
    if (m.type === "모자이크") {
      let tmp = canvas(Math.floor(w / 32), Math.floor(h / 32));
      tmp
        .getContext("2d")
        .drawImage(c, x, y, w, h, 0, 0, tmp.width, tmp.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(tmp, x, y, w, h);
    } else {
      g.fillStyle = "#101520";
      g.fillRect(x - 2, y - 2, w + 4, h + 4);
    }
  }
  if (!item.crop) return c;
  let m = item.crop,
    o = canvas(c.width * m.w, c.height * m.h);
  o.getContext("2d").drawImage(
    c,
    m.x * c.width,
    m.y * c.height,
    o.width,
    o.height,
    0,
    0,
    o.width,
    o.height,
  );
  return o;
}
function dragRect(c, show, finish) {
  let start;
  c.style.touchAction = "none";
  function pos(e) {
    let b = c.getBoundingClientRect();
    return [
      clamp((e.clientX - b.left) / b.width, 0, 1),
      clamp((e.clientY - b.top) / b.height, 0, 1),
    ];
  }
  function area(e) {
    let [x, y] = pos(e);
    return {
      x: Math.min(x, start[0]),
      y: Math.min(y, start[1]),
      w: Math.abs(start[0] - x),
      h: Math.abs(start[1] - y),
    };
  }
  c.onpointerdown = (e) => {
    start = pos(e);
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (start) show(area(e));
  };
  c.onpointercancel = () => {
    start = null;
    show();
  };
  c.onpointerup = (e) => {
    if (!start) return;
    let m = area(e);
    start = null;
    if (m.w > 0.005 && m.h > 0.005) finish(m);
    show();
  };
}
function wrap(g, t, w, sz) {
  g.font = "500 " + sz + "px system-ui";
  let ls = [],
    line = "";
  for (let ch of t) {
    if (ch === "\n" || g.measureText(line + ch).width > w) {
      ls.push(line);
      line = "";
    }
    if (ch !== "\n") line += ch;
  }
  return [...ls, line];
}
async function proofPages(q, media, emit) {
  let page = [],
    height = 280,
    index = 0;
  function flush() {
    if (!page.length) return;
    let c = canvas(1440, height + 140),
      g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    ink(
      g,
      "DUEL PROOF     /     " + String(++index).padStart(2, "0"),
      64,
      82,
      30,
      800,
      "#376359",
    );
    ink(g, q.type, 64, 159, 53, 1300, "#15202d");
    ink(
      g,
      [q.nick, q.code, q.date].filter(Boolean).join("     ·     "),
      64,
      222,
      31,
      1300,
      "#4c5c69",
    );
    let y = 270;
    for (let [im, lines, h] of page) {
      for (let line of lines) {
        ink(g, line, 64, y + 32, 30, 1312, "#2a3440", 500);
        y += 43;
      }
      g.drawImage(im, 64, y + 12, 1312, h);
      y += h + 62;
    }
    rect(g, 64, y, 1312, 2, 0, "#cad2da");
    wrap(
      g,
      "본 이미지는 사용자가 제출한 자료를 취합한 것이며, BATTLE CITY은 첨부 자료의 진위 여부를 보증하지 않습니다.",
      1308,
      25,
    ).forEach((t, i) =>
      ink(g, t, 64, y + 48 + i * 36, 25, 1312, "#435262", 500),
    );
    emit(c, index);
    page = [];
    height = 280;
  }
  for (let [i, it] of q.items.entries()) {
    let im = masked(await image(await media(it.id)), it),
      lines = wrap(
        canvas(1, 1).getContext("2d"),
        i + 1 + ". " + (it.caption || "첨부 자료"),
        1312,
        30,
      ),
      full = (1312 * im.height) / im.width;
    for (let start = 0; start < full; start += 3600) {
      let h = Math.min(3600, full - start),
        part = canvas(1312, h);
      part.getContext("2d").drawImage(im, 0, -start, 1312, full);
      let dy = h + 62 + lines.length * 43;
      if (height + dy > 5000) flush();
      page.push([part, lines, h]);
      height += dy;
    }
  }
  flush();
}
const proofTypes = [
  "일반 실물 덱 인증",
  "환경권 플레이 인증",
  "특정 대회 참가 인증",
  "매장 이용 인증",
  "거래 관련 증빙",
  "자유 양식",
];
async function proof() {
  let q = (await read("proof")) || {
      type: proofTypes[0],
      date: today(),
      items: [],
    },
    panel = box(h("자료 편집")),
    preview = div("preview"),
    seq = 0,
    timer;
  const paint = async () => {
    let n = ++seq;
    preview.replaceChildren();
    await proofPages(
      q,
      (id) => read("proof:" + id),
      (c, i) => {
        if (n === seq) preview.append(c, exportsFor(c, "PROOF_" + i));
      },
    );
    if (!q.items.length)
      preview.append(hint("사진을 추가하면 합성 결과가 표시됩니다."));
  };
  const change = async () => {
    clearTimeout(timer);
    seq++;
    preview.replaceChildren();
    await write("proof", q);
    timer = setTimeout(() => paint().catch(fail), 200);
  };
  const add = async (list) => {
    for (let file of list) {
      await image(file);
      let id = uid();
      await write("proof:" + id, file);
      q.items.push({ id, masks: [] });
    }
    await change();
    await rebuild();
  };
  panel.append(
    hint(
      "닉네임과 코드는 종이에 적어 덱과 함께 촬영하세요. 입력한 문구는 머리말에만 들어갑니다.",
    ),
    field(q, "type", "자료 구분", proofTypes, change),
    grid(
      field(q, "nick", "닉네임", "text", change),
      field(q, "code", "식별코드", "text", change),
      field(q, "date", "작성일", "date", change),
    ),
    row(files("사진 여러 장", add, true), files("직접 촬영", add, false, true)),
    hint(
      "사진 위를 드래그해 영역을 지정하세요. 민감한 정보는 불투명 가리기를 권장합니다. 원본은 별도로 보존합니다.",
    ),
  );
  let list = stack();
  panel.append(list);
  main().append(div("studio", panel, preview));
  async function rebuild() {
    list.replaceChildren();
    for (let [i, it] of q.items.entries()) {
      let img = await image(await read("proof:" + it.id)),
        c = canvas(670, Math.min(1660, (670 * img.height) / img.width)),
        tool = { mode: "불투명 가리기" };
      function show(m) {
        let g = c.getContext("2d");
        g.drawImage(masked(img, { masks: it.masks }), 0, 0, c.width, c.height);
        for (let a of [it.crop, m].filter(Boolean)) {
          g.strokeStyle = "#14d19e";
          g.lineWidth = 4;
          g.strokeRect(
            a.x * c.width,
            a.y * c.height,
            a.w * c.width,
            a.h * c.height,
          );
        }
      }
      dragRect(c, show, (m) => {
        m.type = tool.mode;
        if (tool.mode === "자르기") it.crop = m;
        else it.masks.push(m);
        change();
      });
      show();
      async function move(to) {
        q.items.splice(i, 1);
        q.items.splice(to, 0, it);
        await change();
        await rebuild();
      }
      list.append(
        box(
          bold("자료 " + (i + 1)),
          field(tool, "mode", "편집 도구", [
            "불투명 가리기",
            "모자이크",
            "자르기",
          ]),
          c,
          row(
            btn("가림 취소", () => {
              it.masks.pop();
              show();
              return change();
            }),
            btn("크롭 해제", () => {
              delete it.crop;
              show();
              return change();
            }),
          ),
          field(it, "caption", "설명", "memo", change, { maxLength: 500 }),
          row(
            i ? btn("위로", () => move(i - 1)) : null,
            i < q.items.length - 1 ? btn("아래로", () => move(i + 1)) : null,
            btn(
              "삭제",
              async () => {
                if (confirm("첨부를 삭제할까요?")) {
                  q.items.splice(i, 1);
                  await change();
                  await removeKey("proof:" + it.id);
                  await rebuild();
                }
              },
              "danger",
            ),
          ),
        ),
      );
    }
  }
  await rebuild();
  await paint();
}
