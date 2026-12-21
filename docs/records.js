"use strict";
const versions = [
    "main",
    "extra",
    "side",
    "cover",
    "deckPhoto",
    "version",
    "made",
  ],
  tags = [
    "초동 부족",
    "호감패",
    "패 사고",
    "전개 실수",
    "패트랩 타이밍",
    "패트랩 관통 실패",
    "돌파 실패",
    "사이드 교체 실수",
    "자원 관리 실패",
    "상대 덱 이해 부족",
    "시간 관리",
    "운영 실수",
    "재정 이해 부족",
    "기타",
  ],
  notes = [
    "전체 경기 복기",
    "승리 원인",
    "패배 원인",
    "플레이 실수",
    "상대방의 주요 전개",
    "패트랩 사용 타이밍",
    "사이드 덱 교체",
    "다음 경기 개선 사항",
    "자유 메모",
  ];
function schedule(e) {
  let old = e.rounds || [],
    rs = [];
  function add(stage, name, size = "") {
    let slot = stage + name;
    rs.push(
      old.find((r) => r.slot === slot) || {
        ...newDoc("round"),
        stage,
        name,
        slot,
        size: String(size),
      },
    );
  }
  if (e.structure !== ko)
    for (let i = 1; i <= +e.swiss; i++) add(sw, i + "라운드");
  if (e.structure !== sw)
    for (let i = +e.cut; i >= 2; i /= 2)
      add(ko, i === 2 ? "결승" : i + "강", i);
  for (let r of old)
    if (!rs.includes(r) && (r.touched || !r.slot)) {
      let n = rs.findIndex((x) => x.stage === ko);
      rs.splice(r.stage === sw && n >= 0 ? n : rs.length, 0, r);
    }
  e.rounds = rs;
}
function photo(o, k, label, change = () => {}) {
  let a = stack();
  async function show() {
    a.replaceChildren(
      row(
        files(label, async (list) => {
          o[k] = await storeMedia(list[0]);
          await change();
          await show();
        }),
        o[k]
          ? btn("제거", async () => {
              o[k] = "";
              await change();
              await show();
            })
          : null,
      ),
    );
    if (o[k]) await thumbnail(a, o[k]);
  }
  show().catch(fail);
  return a;
}
async function thumbnail(a, id) {
  let b = await getMedia(id);
  if (!b) return a.append(hint("사진 미포함"));
  let im = await image(b);
  im.className = "thumb";
  im.onclick = () => {
    let c = canvas(im.width, im.height);
    c.getContext("2d").drawImage(im, 0, 0);
    let n = node(
      "dialog",
      "",
      c,
      btn("닫기", () => n.remove()),
    );
    document.body.append(n);
    n.showModal();
  };
  a.append(im);
}
function deckText(d) {
  let el = box(
    bold(
      (d.deck || d.name) +
        "  ·  " +
        (d.version || "기본") +
        "  " +
        (d.made || ""),
    ),
  );
  for (let [k, t] of [
    ["main", "메인"],
    ["extra", "엑스트라"],
    ["side", "사이드"],
  ])
    el.append(hint(t + "\n" + (d[k] || "—")));
  for (let k of ["cover", "deckPhoto"])
    if (d[k]) thumbnail(el, d[k]).catch(fail);
  return el;
}
function snapshotDeck(e, d) {
  e.deckId = d?.id || "";
  for (let k of versions) e[k] = d?.[k] || "";
}
async function saveDeck(d) {
  d.name = d.name?.trim();
  check(
    d.name && !decks().some((x) => x.name === d.name && d.id !== x.id),
    "중복되지 않는 덱 이름을 입력하세요.",
  );
  let prev = decks().find((v) => v.id === d.id);
  if (prev) {
    let item = clone(prev);
    delete item.versions;
    d.versions = [item, ...(prev.versions || [])];
  }
  d.updated = today();
  await saveDoc(d);
}
function deckPage() {
  main().append(
    row(
      btn("＋ 덱 등록", () => editDeck(), "primary"),
      btn("스크린샷으로 제작", () => navigate("MAKER")),
    ),
    decks().length
      ? grid(
          ...decks().map((d) => {
            let es = events().filter((e) => e.deckId === d.id),
              s = stats(es),
              b = details("덱리스트 · 버전 이력");
            b.ontoggle = () => {
              if (b.open && b.children.length === 1)
                b.append(deckText(d), ...(d.versions || []).map(deckText));
            };
            return box(
              h(d.name),
              hint(
                (d.version || "기본") +
                  "  ·  대회 " +
                  s.entries +
                  "회  ·  입상 " +
                  s.places +
                  "회",
              ),
              bold(s.all.line + "   " + s.all.rate),
              hint("최고 " + s.best + "연승"),
              row(
                btn("새 버전 편집", () => editDeck(d)),
                btn("전적 · 복기", () => insight(0, -1, es)),
              ),
              b,
            );
          }),
        )
      : empty("등록된 덱이 없습니다."),
  );
}
function editDeck(original) {
  let d = clone(original || newDoc("deck"));
  sub("덱 편집", () => navigate("DECK"));
  main().append(
    box(
      grid(field(d, "name", "덱 이름"), field(d, "version", "버전명")),
      field(d, "main", "메인 덱", "memo"),
      field(d, "extra", "엑스트라 덱", "memo"),
      field(d, "side", "사이드 덱", "memo"),
      grid(
        photo(d, "cover", "대표 카드 선택"),
        photo(d, "deckPhoto", "레시피 사진 선택"),
      ),
      row(
        btn(
          "버전 저장",
          async () => {
            await saveDeck(d);
            navigate("DECK");
          },
          "primary",
        ),
        original
          ? btn(
              "삭제",
              async () => {
                if (await delDoc(d)) navigate("DECK");
              },
              "danger",
            )
          : null,
      ),
    ),
  );
}
function recordPage() {
  let list = stack(),
    f = {};
  function draw() {
    list.replaceChildren(
      eventList(
        filtered(events(), f)
          .reverse()
          .filter((e) =>
            (e.name + " " + e.deck + " " + (e.place || "")).includes(
              f.search || "",
            ),
          ),
      ),
    );
  }
  main().append(
    row(
      btn("＋ 대회 등록", () => editEvent(), "primary"),
      btn("자유 대전", () => editEvent(null, true)),
    ),
    box(
      grid(
        field(f, "search", "대회명 · 덱 · 장소", "search", draw),
        field(f, "mode", "기록 구분", ["", ...modes], draw),
      ),
      list,
    ),
  );
  draw();
}
function editEvent(original, casual = false) {
  let e = clone(
    original || {
      ...newDoc("event"),
      date: today(),
      mode: modes[casual ? 2 : 0],
      format: "Bo3",
      structure: sw,
      swiss: casual ? "1" : "4",
      cut: "4",
      players: casual ? "2" : "",
      type: casual ? "친선전" : types[0],
      environment: "디시인사이드",
      nick: docs.find((d) => d.kind === "settings")?.nick || "",
    },
  );
  let area = stack();
  sub(original ? "기록 수정" : casual ? "자유 대전 등록" : "신규 대회", () =>
    original ? eventView(original.id) : navigate("RECORD"),
  );
  area.addEventListener(
    "input",
    () => {
      eventDirty = true;
    },
    true,
  );
  function draw() {
    let f = (k, t, type = "text", fn = () => {}) => field(e, k, t, type, fn),
      deck = f("deck", "사용 덱"),
      registered = decks(),
      selected = registered.find((d) => d.name === e.deck),
      input = deck.querySelector("input");
    if (registered.length) {
      const picker = selectMap(
        "등록 덱에서 선택",
        [
          ["", "직접 입력"],
          ...registered.map((d) => [
            d.id,
            d.name + (d.version ? " · " + d.version : ""),
          ]),
        ],
        selected?.id,
        (id) => {
          const d = registered.find((x) => x.id === id);
          input.value = e.deck = d?.name || "";
          if (!d) input.focus();
        },
      );
      input.addEventListener("input", () => {
        picker.querySelector("select").value =
          registered.find((x) => x.name === input.value)?.id || "";
      });
      deck = stack(picker, deck);
    }
    let basic = grid(
      f("mode", "기록 구분", modes, () => {
        if (free(e) && !original)
          Object.assign(e, {
            swiss: "1",
            structure: sw,
            players: "2",
            type: "친선전",
          });
        draw();
      }),
      f("name", free(e) ? "대전명" : "대회명"),
      f("date", "날짜", "date"),
      deck,
      f("place", "장소"),
      f("nick", "닉네임"),
      f("type", "대회 유형", types, draw),
      f("format", "경기 방식", ["Bo1", "Bo3"]),
    );
    if (free(e)) {
      basic.append(
        f(
          "environment",
          "대전 환경",
          [
            "디시인사이드",
            "아카라이브",
            "MyCard",
            "MDPRO4",
            "YGO OMEGA",
            "오프라인 친선전",
            "기타",
          ],
          draw,
        ),
      );
      if (e.environment === "기타")
        basic.append(f("customEnv", "사용자 지정 환경"));
    }
    if (e.type === "온라인 대회") basic.append(f("platform", "플랫폼"));
    let players = f("players", "전체 참가 인원", "number");
    if (team(e)) {
      function total() {
        e.players = String((+e.teams || 0) * (+e.members || 0));
        players.querySelector("input").value = e.players;
      }
      basic.append(
        f("teams", "참가 팀 수", "number", total),
        f("members", "팀당 인원", "number", total),
      );
    }
    basic.append(players, f("structure", "진행 방식", [sw, mix, ko], draw));
    if (e.structure !== ko)
      basic.append(
        f("swiss", free(e) ? "경기 수" : "스위스 라운드 수", "number"),
      );
    if (e.structure !== sw)
      basic.append(
        f("cut", team(e) ? "진출 팀" : "진출 인원", [
          "2",
          "4",
          "8",
          "16",
          "32",
          "64",
          "128",
          "256",
          "512",
          "1024",
        ]),
      );
    area.replaceChildren(
      box(
        h("기본 정보"),
        basic,
        btn(
          free(e) ? "대전 저장" : "대회 저장",
          async () => {
            e.name = e.name?.trim() || "";
            e.deck = e.deck?.trim() || "";
            check(
              e.structure === ko ||
                (Number.isInteger(+e.swiss) &&
                  +e.swiss >= 1 &&
                  +e.swiss <= 200),
              "라운드는 1~200입니다.",
            );
            check(
              e.structure === sw || +e.cut <= +(team(e) ? e.teams : e.players),
              "진출 인원을 확인하세요.",
            );
            if (original?.rounds?.some((r) => r.touched))
              check(
                e.structure === original.structure &&
                  e.format === original.format,
                "경기가 입력된 대회의 방식은 바꿀 수 없습니다.",
              );
            if (!original || original.deck !== e.deck)
              snapshotDeck(
                e,
                decks().find((x) => x.name === e.deck),
              );
            schedule(e);
            await saveDoc(e);
            eventDirty = false;
            eventView(e.id);
          },
          "primary",
        ),
      ),
    );
  }
  main().append(area);
  draw();
}
function eventView(id) {
  let e = clone(events().find((x) => x.id === id));
  if (!e) return navigate("RECORD");
  let s = stats([e]),
    rs = active(e);
  sub(e.name, () => navigate("RECORD"));
  let info = box(
    between(bold(e.deck), hint(mode(e) + " · " + e.format)),
    hint(
      [
        e.date,
        e.type,
        e.place,
        e.platform,
        free(e) ? e.customEnv || e.environment : "",
        e.players + "인",
        team(e) ? e.teams + "팀 × " + e.members + "인" : "",
      ]
        .filter(Boolean)
        .join("   /   "),
    ),
    h(s.all.line + "  ·  " + s.all.rate),
    hint(
      "공식 " +
        (e.manual === "yes"
          ? e.finalW + "승 " + e.finalL + "패 " + e.finalD + "무"
          : s.formal.line) +
        "   /   스위스 " +
        s.swiss.line +
        "   /   토너 " +
        s.cut.line,
    ),
    team(e) ? bold("팀 " + s.teams.line + " · " + s.teams.rate) : null,
    bold(
      [e.rank ? e.rank + "위" : "", e.award, e.comment]
        .filter(Boolean)
        .join("  "),
    ),
    row(
      btn("수정", () => editEvent(e)),
      btn("최종 결과 · 복기", () => finishEvent(e)),
      btn("참가 덱 입력", () => editField(e)),
      btn(
        "삭제",
        async () => {
          if (await delDoc(e)) navigate("RECORD");
        },
        "danger",
      ),
    ),
    details("참가 당시 덱리스트", deckText(e)),
  );
  let list = box(h("라운드"));
  if (e.structure === mix)
    list.append(
      field(
        e,
        "qualified",
        "스위스 종료 후 토너먼트",
        ["", "진출", "미진출"],
        async () => {
          await saveDoc(e);
          eventView(id);
        },
      ),
    );
  for (let r of e.rounds || []) {
    let open = rs.includes(r),
      b = btn(
        between(
          bold(r.name),
          node(
            "span",
            "",
            open
              ? [
                  r.opponent,
                  result(e, r),
                  team(e) ? "팀 " + (r.teamResult || N) : "",
                ]
                  .filter(Boolean)
                  .join("  ·  ")
              : N,
          ),
        ),
        () => roundEdit(e, r),
        "event",
      );
    b.disabled = !open;
    list.append(b);
  }
  for (let stage of [sw, ko].filter(
    (t) => e.structure === mix || e.structure === t,
  ))
    list.append(
      btn("＋ " + stage + " 추가", async () => {
        let name = prompt("라운드 이름", e.rounds.length + 1 + "라운드");
        if (!name?.trim()) return;
        let i = e.rounds.findIndex((r) => r.stage === ko);
        e.rounds.splice(stage === sw && i >= 0 ? i : e.rounds.length, 0, {
          ...newDoc("round"),
          name,
          stage,
        });
        await saveDoc(e);
        eventView(id);
      }),
    );
  main().append(div("cols", info, list));
}
async function roundEdit(e0, r0) {
  let e = clone(e0),
    key = "draft:" + r0.id,
    draft =
      (await read(key)) || JSON.parse(android?.draft?.(e.id, r0.id) || "null"),
    r = draft && confirm("임시 복기를 이어서 작성할까요?") ? draft : clone(r0),
    idx = e.rounds.findIndex((x) => x.id === r0.id),
    change = () => write(key, r),
    f = (k, t, type = "text", fn = change) => field(r, k, t, type, fn);
  sub(e.name + " · " + r.name, () => eventView(e.id));
  let top = box(
      grid(
        f("name", "라운드명"),
        f("opponent", "상대 덱"),
        f("rival", "상대 닉네임"),
        team(e) ? f("teamResult", "팀 전체 결과", ["", ...outcomes]) : null,
      ),
    ),
    gbox = stack();
  function draw() {
    let parts = [];
    for (let i = 1; i <= (e.format === "Bo1" ? 1 : 3); i++) {
      let g = grid(
        f("turn" + i, "GAME " + i + " 선후공", ["", "선공", "후공", "미기록"]),
        f("g" + i, "게임 결과", ["", ...played, N], async () => {
          await change();
          draw();
        }),
      );
      if (i > games(e, r))
        g.querySelectorAll("select").forEach((n) => (n.disabled = true));
      parts.push(g);
    }
    gbox.replaceChildren(
      ...parts,
      f(
        "override",
        "매치 결과 직접 지정 · 해제 시 자동",
        ["", ...outcomes],
        async () => {
          await change();
          draw();
        },
      ),
      bold("매치  " + result(e, r) + "    /    자동 판정  " + auto(e, r)),
    );
  }
  draw();
  top.append(gbox);
  let review = box(
    h("경기 복기"),
    f(notes[0], "전체 복기", "memo"),
    details("분석 · 개선 사항", ...notes.slice(1).map((k) => f(k, k, "memo"))),
    details(
      "게임별 복기",
      ...Array.from({ length: e.format === "Bo1" ? 1 : 3 }, (_, i) =>
        f("memo" + (i + 1), "GAME " + (i + 1), "memo"),
      ),
    ),
  );
  let selected = new Set((r.tags || "").split(", ").filter(Boolean)),
    custom = {},
    tagArea = grid();
  function drawTags() {
    tagArea.replaceChildren(
      ...[...new Set([...tags, ...selected])].map((t) =>
        field({ on: selected.has(t) }, "on", t, "checkbox", (v) => {
          if (v) selected.add(t);
          else selected.delete(t);
          r.tags = [...selected].join(", ");
          return change();
        }),
      ),
    );
  }
  drawTags();
  review.append(
    details(
      "복기 태그",
      tagArea,
      row(
        field(custom, "value", "사용자 태그"),
        btn("추가", async () => {
          if (custom.value?.trim()) {
            selected.add(custom.value.trim());
            r.tags = [...selected].join(", ");
            drawTags();
            await change();
          }
        }),
      ),
    ),
  );
  if (e.format === "Bo3")
    for (let i of [2, 3]) {
      let side = details("GAME " + i + " 사이드 교체");
      for (let dir of ["IN", "OUT"]) {
        let items = (r["cards" + dir + i] ??= []),
          area = stack();
        function paint() {
          area.replaceChildren(
            ...items.map((x) =>
              box(
                grid(
                  field(x, "name", dir + " 카드명", "text", change),
                  field(x, "qty", "매수", "number", change),
                ),
                btn("제거", async () => {
                  items.splice(items.indexOf(x), 1);
                  paint();
                  await change();
                }),
              ),
            ),
          );
        }
        paint();
        side.append(
          area,
          btn("＋ " + dir + " 카드", async () => {
            items.push({ name: "", qty: "1" });
            paint();
            await change();
          }),
        );
      }
      review.append(side);
      side.append(
        f("교체 이유" + i, "교체 이유", "memo"),
        f("교체 결과 및 평가" + i, "결과 및 평가", "memo"),
      );
    }
  let images = stack();
  r.photos ??= [];
  function pictures() {
    images.replaceChildren(
      ...r.photos.map((x) => photo(x, "photo", "경기 사진", change)),
    );
  }
  pictures();
  review.append(
    images,
    btn("＋ 경기 사진", () => {
      r.photos.push({});
      pictures();
    }),
  );
  async function save() {
    check(r.name?.trim(), "라운드명을 입력하세요.");
    if (e.format === "Bo3" && !r.override)
      check(
        !(
          (played.includes(r.g2) && !played.includes(r.g1)) ||
          (played.includes(r.g3) && !played.includes(r.g2))
        ),
        "GAME 1부터 입력하세요.",
      );
    if (games(e, r) === 2) {
      r.g3 = N;
      r.turn3 = "";
    }
    for (let i of [2, 3])
      for (let dir of ["IN", "OUT"]) {
        let a = r["cards" + dir + i] || [];
        if (i <= games(e, r))
          check(
            a.every(
              (x) => x.name?.trim() && Number.isInteger(+x.qty) && +x.qty > 0,
            ),
            "카드명과 매수를 확인하세요.",
          );
        r[dir + i] = a.map((x) => x.name + " × " + x.qty).join(", ");
      }
    r.touched = "yes";
    e.rounds[idx] = r;
    await saveDoc(e);
    await removeKey(key);
    android?.finishDraft?.(e.id, r0.id);
    eventView(e.id);
  }
  top.append(
    btn("경기 저장", save, "primary"),
    hint("임시 저장 중 · 경기 저장 후 통계에 반영합니다."),
  );
  main().append(
    grid(top, review),
    row(
      btn("복기와 경기 저장", save, "primary"),
      btn(
        "라운드 삭제",
        async () => {
          if (confirm("라운드와 복기를 삭제할까요?")) {
            e.rounds.splice(idx, 1);
            await saveDoc(e);
            await removeKey(key);
            android?.finishDraft?.(e.id, r0.id);
            eventView(e.id);
          }
        },
        "danger",
      ),
    ),
  );
}
async function finishEvent(e) {
  sub("최종 결과", () => eventView(e.id));
  let s = stats([e]),
    r = active(e).find((r) => +r.size === 2 || r.name === "결승"),
    key = "finish:" + e.id;
  if (!e.award && r)
    e.award = { 승리: "우승", 패배: "준우승" }[official(e, r)] || "";
  Object.assign(e, (await read(key)) || {});
  const save = () => write(key, { summary: e.summary, comment: e.comment });
  main().append(
    box(
      bold("스위스 " + s.swiss.line + "   /   토너 " + s.cut.line),
      team(e) ? bold("팀 전체 " + s.teams.line) : null,
      grid(
        field(e, "rank", team(e) ? "팀 최종 순위" : "최종 순위", "number"),
        field(e, "award", "입상 결과", ["", ...awards]),
      ),
      details(
        "공식 합계 직접 지정",
        field(e, "manual", "수동 지정", ["", "yes", "no"]),
        ...["W", "L", "D"].map((x, i) =>
          field(e, "final" + x, ["승", "패", "무"][i], "number"),
        ),
      ),
      field(e, "summary", "대회 전체 복기", "memo", save),
      field(e, "comment", "한줄 소감", "text", save),
      btn(
        "최종 결과 저장",
        async () => {
          if (e.rank)
            check(
              Number.isInteger(+e.rank) &&
                +e.rank > 0 &&
                +e.rank <= +(team(e) ? e.teams : e.players),
              "순위를 확인하세요.",
            );
          if (+e.rank >= 1 && +e.rank <= 4) e.award = awards[+e.rank - 1];
          if (e.manual === "yes")
            check(
              ["W", "L", "D"].every((k) => /^\d+$/.test(e["final" + k])),
              "공식 성적을 확인하세요.",
            );
          e.finished = "yes";
          await saveDoc(e);
          await removeKey(key);
          eventView(e.id);
        },
        "primary",
      ),
    ),
  );
}
function editField(e) {
  sub("참가 덱 입력", () => eventView(e.id));
  e.field ??= [];
  let list = stack();
  function show() {
    list.replaceChildren(
      ...e.field.map((x) =>
        box(
          grid(
            field(x, "deck", "덱 이름"),
            field(x, "count", "참가 인원", "number"),
            e.structure !== sw
              ? field(x, "pass", "진출 인원 · 모르면 공란", "number")
              : null,
            field(
              { v: x.confirmed !== "no" },
              "v",
              "덱 확인",
              "checkbox",
              (v) => (x.confirmed = v ? "yes" : "no"),
            ),
          ),
          btn("항목 삭제", () => {
            e.field.splice(e.field.indexOf(x), 1);
            show();
          }),
        ),
      ),
    );
  }
  show();
  main().append(
    box(
      bold("전체 " + e.players + "명 · 미입력 인원은 미확인"),
      grid(
        field(e, "winner", "우승 덱"),
        field(e, "runner", "준우승 덱"),
        e.structure !== sw
          ? field(e, "qualifiedCount", "실제 진출 인원", "number")
          : null,
      ),
      list,
      row(
        btn("＋ 참가 덱", () => {
          e.field.push({});
          show();
        }),
        btn(
          "저장",
          async () => {
            await saveDoc(e);
            eventView(e.id);
          },
          "primary",
        ),
      ),
    ),
  );
}

function legend(m, prev, mode) {
  let el = stack();
  if (!m.list.length) el.append(hint("확인한 덱이 없습니다."));
  m.list.forEach(([name, n], i) => {
    let dot = node("i"),
      bar = node("i");
    dot.style.background = bar.style.background = palette[i % palette.length];
    bar.style.width = (m.total ? (100 * n) / m.total : 0) + "%";
    let delta =
      prev && m.known && prev.known
        ? (100 * n) / m.total - (100 * (prev.data.get(name) || 0)) / prev.total
        : null;
    el.append(
      div(
        "",
        div(
          "legend",
          dot,
          node("b", "", i + 1 + "  " + name),
          node(
            "span",
            "",
            n + (mode === 1 ? "회  " : "명  ") + pct(n, m.total),
          ),
        ),
        div("strip", bar),
        hint(
          "확인 기준 " +
            pct(n, m.known) +
            (mode === 2 ? "    진출률 " + pct(n, m.base.get(name)) : "") +
            (prev
              ? "    전월 " +
                (delta === null
                  ? "기록 없음"
                  : (delta >= 0 ? "+" : "") + delta.toFixed(1) + "%p")
              : ""),
        ),
      ),
    );
  });
  return el;
}
const monthEnd = (m) =>
    new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0))
      .toISOString()
      .slice(0, 10),
  shift = (m, n) =>
    new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1))
      .toISOString()
      .slice(0, 7);
function trend(es, f, mode) {
  let end = (f.to || es.at(-1)?.date || today()).slice(0, 7),
    start = (f.from || es[0]?.date || shift(end, -5)).slice(0, 7);
  if (start > end) return hint("기간 확인");
  if (start === end) start = shift(end, -5);
  let months = [],
    ls = [];
  for (let m = end; m >= start && months.length < 120; m = shift(m, -1)) {
    ls.unshift(m);
    months.unshift(meta(es, { ...f, from: m + "-01", to: monthEnd(m) }, mode));
  }
  let names = [...new Set(months.flatMap((m) => [...m.data.keys()]))],
    on = new Set(names.slice(0, 3)),
    c = canvas(990, 350);
  function plot() {
    let g = c.getContext("2d");
    g.clearRect(0, 0, 990, 350);
    for (let j = 0; j <= 4; j++) {
      let y = 25 + j * 65;
      g.fillStyle = appColors().line;
      g.fillRect(83, y, 865, 2);
      ink(g, 100 - j * 25 + "%", 8, y + 8, 20, 68, appColors().mute);
    }
    let x = (i) => 95 + (835 * i) / Math.max(1, ls.length - 1);
    ls.forEach((l, i) => {
      if (i % Math.ceil(ls.length / 6) === 0)
        ink(g, l, x(i), 330, 20, 112, appColors().mute, 500, "center");
    });
    for (let k of on) {
      let prev = null;
      g.strokeStyle = g.fillStyle = palette[names.indexOf(k) % palette.length];
      g.lineWidth = 5;
      months.forEach((m, i) => {
        if (!m.known) {
          prev = null;
          return;
        }
        let y = 285 - (260 * (m.data.get(k) || 0)) / m.total;
        g.beginPath();
        if (prev) {
          g.moveTo(...prev);
          g.lineTo(x(i), y);
          g.stroke();
        }
        g.beginPath();
        g.arc(x(i), y, 6, 0, 7);
        g.fill();
        prev = [x(i), y];
      });
    }
  }
  plot();
  return box(
    h("월별 추이"),
    c,
    row(
      ...names.map((k, i) => {
        let el = field({ on: on.has(k) }, "on", k, "checkbox", (v) => {
          if (v) on.add(k);
          else on.delete(k);
          plot();
        });
        el.style.color = palette[i % palette.length];
        return el;
      }),
    ),
    hint("데이터가 없는 달은 선이 끊어집니다. 최근 최대 120개월입니다."),
  );
}
function insight(type, selected = -1, es = events()) {
  if (current === "DECK" || (android && current === "TROPHY" && type === 0))
    sub("전적 · 복기", () => navigate(current));
  let f = {},
    out = stack(),
    range = grid(),
    opt = { kind: "전체 참가자" },
    kinds = ["전체 참가자", "개인 상대 덱", "토너먼트 진출"],
    sel = (k, t, a) => field(f, k, t, ["", ...a], draw);
  function period(from, to) {
    Object.assign(f, { from, to });
    range.replaceChildren(
      field(f, "from", "시작일", "date", draw),
      field(f, "to", "종료일", "date", draw),
    );
    draw();
  }
  let filters = details(
    "기간 · 세부 필터",
    row(
      btn("전체 기간", () => period("", "")),
      btn("오늘", () => period(today(), today())),
    ),
    grid(
      field({}, "m", "월 선택", "month", (m) => {
        if (m) period(m + "-01", monthEnd(m));
      }),
      field({}, "y", "연도", "number", (y) => {
        if (y.length === 4) period(y + "-01-01", y + "-12-31");
      }),
    ),
    range,
    grid(
      sel("mode", "구분", modes),
      sel("deck", "내 덱", [...new Set(es.map((e) => e.deck))]),
      sel("format", "방식", ["Bo1", "Bo3"]),
      sel("type", "대회 유형", types),
      sel("where", "환경", ["온라인", "오프라인"]),
      field(f, "min", "최소 참가 인원", "number", draw),
      field(f, "max", "최대 참가 인원", "number", draw),
    ),
  );
  if (type === 0)
    filters.append(
      grid(
        sel("stage", "단계", [sw, ko]),
        sel("result", "경기 결과", outcomes),
        sel("opponent", "상대 덱", [
          ...new Set(
            es.flatMap((e) => active(e).map((r) => r.opponent || "미확인")),
          ),
        ]),
        field(f, "tag", "복기 태그", "search", draw),
        field(f, "q", "메모", "search", draw),
      ),
    );
  function draw() {
    let s = stats(es, f),
      ls = filtered(es, f);
    if (type === 2) {
      out.replaceChildren(
        cupPanel(s, (i) => {
          selected = i;
          draw();
        }),
        box(
          div(
            "numbers",
            metric("참가", s.entries),
            metric("입상", s.places),
            metric("입상률", pct(s.places, s.entries)),
            metric("연속 우승", s.titles),
          ),
          hint(
            "자유 대전 제외 · 입상은 32강까지, 트로피는 4강까지 집계합니다.",
          ),
        ),
        box(
          between(
            h(
              selected < 0
                ? "전체 트로피"
                : cups[selected] +
                    " · " +
                    ["우승", "준우승", "3위", "4강 · 4위"][selected],
            ),
            btn(
              "전체 보기",
              () => {
                selected = -1;
                draw();
              },
              "ghost",
            ),
          ),
          eventList(
            ls
              .filter((e) =>
                selected < 0 ? trophy(e) >= 0 : trophy(e) === selected,
              )
              .reverse(),
          ),
        ),
      );
      return;
    }
    if (type === 1) {
      let i = kinds.indexOf(opt.kind),
        m = meta(es, f, i),
        mon = f.from?.slice(0, 7),
        prev = mon && mon === f.to?.slice(0, 7) ? shift(mon, -1) : null,
        old = prev
          ? meta(es, { ...f, from: prev + "-01", to: monthEnd(prev) }, i)
          : null,
        c = canvas(480, 480),
        g = c.getContext("2d"),
        a = -Math.PI / 2;
      c.className = "donut";
      g.lineWidth = 52;
      g.strokeStyle = appColors().panel;
      g.beginPath();
      g.arc(240, 240, 191, 0, 7);
      g.stroke();
      m.list.forEach(([, n], i) => {
        if (!n || !m.total) return;
        let end = a + (2 * Math.PI * n) / m.total;
        g.beginPath();
        g.strokeStyle = palette[i % palette.length];
        g.arc(240, 240, 191, a, end);
        g.stroke();
        a = end;
      });
      ink(g, m.total || "—", 240, 253, 83, 282, appColors().fg, 750, "center");
      ink(g, "전체 기준", 240, 305, 28, 260, appColors().mute, 500, "center");
      out.replaceChildren(
        box(
          h(opt.kind + "  ·  " + m.n + "건"),
          hint(
            "내가 기록한 범위의 통계입니다. " +
              (i === 1
                ? "승·패·무 매치마다 한 번씩 집계합니다."
                : i === 2
                  ? "진출 정보가 있는 대회만 포함합니다."
                  : "자유 대전을 제외한 전체 참가 건수 기준입니다."),
          ),
          div(
            "numbers",
            metric("전체", m.total),
            metric("확인", m.known),
            metric("미확인", m.total - m.known),
            metric("확인 비율", pct(m.known, m.total)),
          ),
          grid(c, legend(m, old, i)),
          hint(
            [3, 5]
              .map(
                (n) =>
                  "TOP " +
                  n +
                  "   " +
                  (m.list
                    .filter((a) => a[1])
                    .slice(0, n)
                    .map((a) => a[0])
                    .join(" · ") || "기록 없음"),
              )
              .join("\n"),
          ),
        ),
        trend(es, f, i),
      );
      return;
    }
    let rows = s.rows
        .slice()
        .reverse()
        .filter(({ r, v }) => v !== N || r.touched),
      group = (all, key) =>
        details(
          key === "deck" ? "내 덱별 전적" : "상대 덱별 전적",
          ...[...all].map((name) => {
            let a = stats(es, { ...f, [key]: name });
            return btn(
              div(
                "",
                bold(name + "  ·  " + a.all.line + "  " + a.all.rate),
                node(
                  "small",
                  "",
                  "게임 " +
                    a.games.rate +
                    "   /   선공 " +
                    a.first.rate +
                    "   /   후공 " +
                    a.second.rate +
                    "   /   최근 " +
                    (a.rows.at(-1)?.v || "—"),
                ),
              ),
              () => {
                f[key] = name;
                draw();
              },
              "event",
            );
          }),
        );
    out.replaceChildren(
      box(
        h("매치  " + s.all.line + "   ·   " + s.all.rate),
        hint(
          "공식 합계 " +
            s.formal.line +
            "  ·  실제 승률은 승 ÷ (승 + 패)입니다.",
        ),
        div(
          "numbers",
          ...[
            ["개인전", "solo"],
            ["팀전 개인", "individual"],
            ["팀 전체", "teams"],
            ["자유 대전", "casual"],
            ["싱글전", "Bo1"],
            ["매치전", "Bo3"],
            ["전체 게임", "games"],
            ["사이드전", "side"],
            ["선공", "first"],
            ["후공", "second"],
            ["GAME 1", "g1"],
            ["GAME 2", "g2"],
            ["GAME 3", "g3"],
          ].map(([t, k]) => metric(t, s[k].rate)),
          metric("현재 연승", s.streak),
          metric("최고 연승", s.best),
          metric("입상률", pct(s.places, s.entries)),
        ),
        hint(
          "게임 " +
            s.games.line +
            "  ·  대회 " +
            s.entries +
            "회  ·  입상 " +
            s.places +
            "회  ·  연속 우승 " +
            s.titles +
            "회",
        ),
      ),
      box(
        group(new Set(s.rows.map((x) => x.e.deck)), "deck"),
        group(s.rivals.keys(), "opponent"),
        details(
          "패배 원인",
          ...Array.from(s.reasons, ([k, v]) => hint(k + "   " + v + "회")),
        ),
        details(
          "대회 우승 덱",
          ...Array.from(s.champions, ([k, v]) => hint(k + "   " + v + "회")),
        ),
      ),
      box(
        h("경기 복기"),
        rows.length
          ? paged(rows, ({ e, r, v }) =>
              btn(
                div(
                  "",
                  bold(
                    e.name +
                      "   /   " +
                      r.name +
                      "   ·   " +
                      (r.opponent || "미확인") +
                      "  " +
                      v,
                  ),
                  node(
                    "small",
                    "",
                    [e.date, e.deck, r.tags, r["전체 경기 복기"]]
                      .filter(Boolean)
                      .join(" · "),
                  ),
                ),
                () => roundEdit(e, r),
                "event",
              ),
            )
          : empty("저장한 경기가 없습니다."),
      ),
    );
  }
  main().append(
    box(
      type === 1
        ? grid(
            field(opt, "kind", "점유율 기준", kinds, draw),
            selectMap(
              "대회",
              [
                ["", "모든 기록"],
                ...es.map((e) => [e.id, e.date + " " + e.name]),
              ],
              "",
              (id) => {
                f.event = id;
                draw();
              },
            ),
          )
        : null,
      filters,
    ),
    out,
  );
  period("", "");
}
