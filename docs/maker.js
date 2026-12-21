"use strict";
window.maker = async function maker() {
  const A = DeckArt,
    V = DeckVision,
    normal = "일반 배열",
    merge = "매수 통합",
    mixed = "하이브리드";
  const opt = {
    title: "",
    author: "",
    subtitle: "OCG   /   DECK PROFILE",
    mode: "자동 감지",
    layout: mixed,
    view0: normal,
    view1: merge,
    view2: merge,
    restore: "매수 패널",
    sharp: "32",
    theme: "비욘드 더 브레이브",
    badge: "필요할 때",
    watermark: true,
    mark: "BATTLE CITY    /    DECK MAKER",
    width: "1800",
    columns: "10",
    opacity: "25",
    version: "",
    target: "",
  };
  let imgs = [],
    raw = [],
    background,
    banner,
    bgFile,
    bnFile,
    regions = [null, null, null],
    groups = [[], [], []],
    undo = [],
    redo = [],
    zone = 0,
    selected = new Set(),
    target = null,
    timer,
    dead = false;
  let stage = stack(),
    editor = stack(),
    savePanel = stack(),
    preview = div("preview makerOut"),
    status = hint(""),
    project = stack(),
    controls = stack(),
    filebox = box(),
    sourceWrap = div("imageArea"),
    info = div("makerCounts"),
    design = stack();
  let savedStamp = "",
    fileNumber = 0;
  const markState = () => JSON.stringify([opt, groups, regions, fileNumber]);
  window.leaveMaker = () =>
    !imgs.length ||
    savedStamp === markState() ||
    confirm("저장하지 않은 편집 내용이 있습니다. 덱 제작을 닫을까요?");
  const state = () => clone({ groups, regions }),
    list = () => groups[zone],
    chosen = () => list().filter((k) => selected.has(k.id)),
    counts = () => groups.map(A.total);
  function remember() {
    undo.push(state());
    if (undo.length > 32) undo.shift();
    redo = [];
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(state());
    let s = from.pop();
    groups = s.groups;
    regions = s.regions;
    refresh();
  }
  function refresh() {
    selected.clear();
    target = null;
    correction();
    edit();
    paint();
  }
  function paint() {
    let v = counts();
    info.replaceChildren(...v.map((n, i) => metric(A.kinds[i], n + "장")));
    info.dataset.counts = v.join("/");
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (dead) return;
      try {
        if (!groups.some((ls) => ls.length)) {
          preview.replaceChildren(
            hint("영역을 지정하거나 카드 이미지를 추가하세요."),
          );
          return;
        }
        let c = A.render(opt, groups, imgs, background, banner, 940);
        c.title = "미리보기 확대";
        c.onclick = () => {
          let d = node("dialog", "enlarge"),
            big = full();
          d.append(
            btn("닫기", () => d.remove()),
            big,
          );
          document.body.append(d);
          d.oncancel = () => d.remove();
          d.showModal();
        };
        let actions = row(
          ...["PNG 저장", "JPG 저장", "공유"].map((t, i) =>
            btn(t, () => send(i), i === 0 ? "primary" : ""),
          ),
        );
        preview.replaceChildren(
          between(
            h("완성 이미지"),
            btn("확대", () => c.click(), "ghost"),
          ),
          actions,
          c,
          hint(
            "저장할 때 원본에서 다시 그립니다. 긴 이미지는 기기 메모리에 맞게 출력 크기를 줄입니다.",
          ),
        );
      } catch (e) {
        fail(e);
      }
    }, 65);
  }
  function full() {
    check(
      groups.some((ls) => ls.length),
      "저장할 카드가 없습니다.",
    );
    return A.render(opt, groups, imgs, background, banner);
  }
  async function send(i) {
    if (i === 2 && !confirm("사진과 문구를 확인하셨나요?")) return;
    let ext = i === 1 ? "jpg" : "png",
      c = full(),
      blob = await asBlob(c, ext);
    await download(blob, "DUEL_DECK_" + today() + "." + ext, i === 2);
    if (!android && i !== 2) toast(c.width + " × " + c.height + " 이미지 저장");
  }
  function regroup(i) {
    groups[i] = A.group(
      V.boxes(regions[i]).map((a, j) => ({ ...a, order: j })),
      imgs,
    );
  }
  async function loadFile(f) {
    check(f.size <= 32 * 1024 * 1024, "32MB 이하의 이미지를 선택하세요.");
    let im = await image(f);
    check(
      im.width * im.height <= 50000000,
      "덱 영역을 잘라서 다시 선택하세요.",
    );
    if (
      imgs.length &&
      !confirm(
        "편집 내용을 새 이미지로 바꿀까요? 저장한 프로젝트는 유지됩니다.",
      )
    )
      return;
    fileNumber++;
    imgs = [im];
    raw = [f];
    undo = [];
    redo = [];
    zone = 0;
    analyze(true);
    workspace();
  }
  function analyze(first = false) {
    if (!first) remember();
    regions =
      opt.mode === "수동" ? [null, null, null] : V.detect(imgs[0], opt.mode);
    for (let i = 0; i < 3; i++) regroup(i);
    status.textContent = regions[0]
      ? "매수와 카드 경계를 확인하세요. 아래에서 구역별로 조정할 수 있습니다."
      : "원본에서 첫 카드 왼쪽 위부터 마지막 카드 오른쪽 아래까지 드래그한 뒤 매수와 열 수를 입력하세요.";
    if (opt.mode === "뉴런") status.textContent = regions[0] ? "뉴런 · 메인 " + (regions[0] ? regions[0].n : 0) + " / 엑스트라 " + (regions[1] ? regions[1].n : 0) + " / 사이드 " + (regions[2] ? regions[2].n : 0) + " · 원본 매수와 비교해주세요." : "뉴런 · 자동 분리 실패. 제목과 세 구역이 모두 포함된 내보내기 이미지를 선택하거나 수동 보정하세요.";
    refresh();
  }
  function correction() {
    stage.replaceChildren();
    if (!imgs.length) return;
    let org = imgs[0],
      scale = Math.min(1, 1300 / Math.max(org.width, org.height)),
      c = canvas(org.width * scale, org.height * scale),
      g = c.getContext("2d"),
      i = zone;
    const fieldset = stack(),
      note = hint(""),
      zoom = { size: "1" };
    let outer = div("imgScroll", c);
    function show(m) {
      g.drawImage(org, 0, 0, c.width, c.height);
      g.lineWidth = Math.max(1, c.width / 700);
      regions.forEach((r, j) => {
        if (!r) return;
        g.strokeStyle = j === i ? "#85ffbe" : "#a1b1ff95";
        for (let a of V.boxes(r))
          g.strokeRect(a.x * scale, a.y * scale, a.v * scale, a.h * scale);
      });
      if (m) {
        g.strokeStyle = "#fff";
        g.lineWidth = 3;
        g.strokeRect(
          m.x * c.width,
          m.y * c.height,
          m.w * c.width,
          m.h * c.height,
        );
      }
    }
    let r = {
      n: "",
      cols: "",
      gy: 0.065,
      ratio: opt.mode === "EDOPro" ? 0.87 : 0.69,
      ...clone(regions[i] || {}),
    };
    function form() {
      fieldset.replaceChildren(
        grid(
          ...[
            ["n", "매수"],
            ["cols", "한 줄 최대 장수"],
            ["x", "시작 X"],
            ["y", "시작 Y"],
            ["w", "너비"],
            ["h", "높이"],
            ["ratio", "카드 가로 / 세로"],
            ["gy", "행 간격 / 높이"],
          ].map(([k, t]) =>
            field(r, k, t, "number", () => {}, {
              step: k === "ratio" || k === "gy" ? ".01" : "1",
            }),
          ),
        ),
      );
    }
    dragRect(c, show, (m) => {
      Object.assign(r, {
        x: Math.round(m.x * org.width),
        y: Math.round(m.y * org.height),
        w: Math.round(m.w * org.width),
        h: Math.round(m.h * org.height),
      });
      if (target) {
        remember();
        Object.assign(target, {
          src: 0,
          x: r.x,
          y: r.y,
          w: r.w,
          h: r.h,
          v: r.w,
        });
        refresh();
        toast("카드 한 장을 다시 잘랐습니다.");
        return;
      }
      form();
      note.textContent =
        "선택 영역  " +
        r.w +
        " × " +
        r.h +
        " px  ·  매수와 열 수를 확인하고 적용하세요.";
    });
    function apply() {
      check(r.n !== "", "매수를 입력하세요.");
      for (let k of ["n", "cols", "x", "y", "w", "h", "ratio", "gy"])
        r[k] = Number(r[k]);
      check(
        Number.isInteger(r.n) && r.n >= 0 && r.n <= (i ? 15 : 60),
        "구역 매수를 확인하세요.",
      );
      if (r.n) {
        check(
          Number.isInteger(r.cols) &&
            r.cols >= 1 &&
            r.cols <= r.n &&
            r.cols <= 20,
          "한 줄 최대 장수를 확인하세요.",
        );
        check(
          r.w >= 5 &&
            r.h >= 5 &&
            r.x >= 0 &&
            r.y >= 0 &&
            r.x + r.w <= org.width + 1 &&
            r.y + r.h <= org.height + 1 &&
            r.gy >= 0 &&
            r.gy < 1 &&
            r.ratio >= 0.25 &&
            r.ratio <= 1.25,
          "이미지 범위와 간격을 확인하세요.",
        );
        delete r.items;
        check(
          V.boxes(r).every((k) => k.v >= 4 && k.h >= 5),
          "영역이 너무 작습니다.",
        );
      }
      remember();
      regions[i] = r.n ? clone(r) : null;
      regroup(i);
      refresh();
      toast(A.names[i] + "에 적용했습니다.");
    }
    form();
    show();
    stage.append(
      between(
        h(A.names[i] + " 영역 보정"),
        btn("다시 분석", () => analyze(), "ghost"),
      ),
      hint(
        "구역 전체를 드래그하세요. 매수를 0으로 적용하면 이 구역이 비워집니다.",
      ),
      field(
        zoom,
        "size",
        "원본 확대",
        "range",
        () => {
          c.style.width = zoom.size * 100 + "%";
        },
        { min: 1, max: 4, step: 0.25 },
      ),
      outer,
      note,
      fieldset,
      btn("이 구역에 적용", apply, "primary"),
    );
    sourceWrap.replaceChildren(stage);
  }
  function edit() {
    editor.replaceChildren();
    let tabs = div(
      "makerTabs",
      ...A.names.map((n, i) =>
        btn(
          n + "  " + A.total(groups[i]),
          () => {
            zone = i;
            refresh();
          },
          zone === i ? "active" : "",
        ),
      ),
    );
    let items = div("tiles"),
      panel = stack(),
      actions = row(
        btn("↶ 실행 취소", () => history(undo, redo)),
        btn("↷ 다시 실행", () => history(redo, undo)),
      );
    actions.children[0].disabled = !undo.length;
    actions.children[1].disabled = !redo.length;
    function update() {
      for (let b of items.children)
        b.setAttribute("aria-pressed", String(selected.has(b.dataset.id)));
      let a = chosen(),
        k = a[0];
      panel.replaceChildren();
      if (!a.length) return;
      let single = a.length === 1,
        sz = A.total(a);
      function mutate(fn) {
        remember();
        fn();
        refresh();
      }
      let buttons = row();
      if (!single)
        buttons.append(
          btn(
            "선택 합치기",
            () => {
              check(sz <= 3, "최대 3장까지 합칠 수 있습니다.");
              mutate(() => {
                k.parts = a.flatMap((g) => g.parts);
                groups[zone] = list().filter((x) => !a.includes(x) || x === k);
              });
            },
            "primary",
          ),
        );
      if (single && sz > 1)
        buttons.append(
          btn("그룹 분리", () =>
            mutate(() =>
              list().splice(
                list().indexOf(k),
                1,
                ...k.parts.map((p) => ({ id: uid(), parts: [p] })),
              ),
            ),
          ),
        );
      if (single) {
        let part = A.best(k);
        buttons.append(
          btn("− 1장", () =>
            mutate(() => {
              if (sz === 1) list().splice(list().indexOf(k), 1);
              else k.parts.pop();
            }),
          ),
          btn("＋ 1장", () => {
            check(
              sz < 3 && A.total(list()) < (zone ? 15 : 60),
              "매수 한도에 도달했습니다.",
            );
            mutate(() =>
              k.parts.push({ ...part, order: part.order + 0.01 * sz }),
            );
          }),
        );
        let change = files("이미지 교체", async (fs) => {
          let f = fs[0],
            im = await image(f);
          check(im.width * im.height <= 19000000, "더 작은 카드를 선택하세요.");
          mutate(() => {
            let src = imgs.length;
            imgs.push(im);
            raw.push(f);
            k.parts = k.parts.map((p) => ({
              x: 0,
              y: 0,
              w: im.width,
              h: im.height,
              v: im.width,
              src,
              order: p.order,
            }));
          });
        });
        buttons.append(
          change,
          btn("대표 카드 다시 자르기", () => {
            target = part;
            sourceWrap.parentNode.open = true;
            stage.scrollIntoView();
            toast("원본에서 카드 한 장을 드래그하세요.");
          }),
        );
      }
      buttons.append(
        btn(
          "선택 삭제",
          () =>
            mutate(() => (groups[zone] = list().filter((x) => !a.includes(x)))),
          "danger",
        ),
        btn("선택 해제", () => {
          selected.clear();
          target = null;
          update();
        }),
      );
      panel.append(bold(a.length + "개 그룹 · " + sz + "장 선택"), buttons);
    }
    for (let k of list()) {
      let part = A.best(k),
        face = A.crop(part, imgs, 0, "매수 패널"),
        b = btn(
          "",
          () => {
            target = null;
            if (selected.has(k.id)) selected.delete(k.id);
            else selected.add(k.id);
            update();
          },
          "tile",
        );
      let sample = canvas(98, 142);
      sample.getContext("2d").drawImage(face, 0, 0, 98, 142);
      b.append(sample, node("span", "", "×" + k.parts.length));
      b.dataset.id = k.id;
      b.setAttribute(
        "aria-label",
        A.names[zone] +
          " " +
          (items.children.length + 1) +
          "번 " +
          k.parts.length +
          "장",
      );
      items.append(b);
    }
    update();
    let add = files(
      "카드 추가",
      async (fs) => {
        check(
          A.total(list()) + fs.length <= (zone ? 15 : 60),
          "이 구역의 최대 매수를 초과합니다.",
        );
        let temp = [];
        for (let f of fs) {
          let im = await image(f);
          check(im.width * im.height <= 19000000, "더 작은 카드를 선택하세요.");
          temp.push(im);
        }
        remember();
        for (let [j, im] of temp.entries()) {
          let src = imgs.length;
          imgs.push(im);
          raw.push(fs[j]);
          list().push({
            id: uid(),
            parts: [
              {
                x: 0,
                y: 0,
                w: im.width,
                h: im.height,
                v: im.width,
                src,
                order: 1000 + src,
              },
            ],
          });
        }
        refresh();
      },
      true,
    );
    editor.append(
      tabs,
      details("원본 보기 · 영역과 매수 보정", sourceWrap),
      between(h("카드 편집"), add),
      hint(
        "이미지가 비슷한 카드끼리 묶었습니다. 카드를 눌러 매수를 바꾸거나 여러 그룹을 선택해 합칠 수 있습니다.",
      ),
      actions,
      panel,
      items,
    );
  }
  function options() {
    let f = (k, t, type, fn = paint, attrs) =>
        field(opt, k, t, type, fn, attrs),
      arr = stack();
    function per() {
      arr.replaceChildren(
        ...A.names.map((name, i) =>
          f("view" + i, name, [normal, merge], () => {
            opt.layout = "구역별 설정";
            layout.querySelector("select").value = opt.layout;
            paint();
          }),
        ),
      );
    }
    let layout = f(
      "layout",
      "카드 배열",
      [normal, merge, mixed, "구역별 설정"],
      (v) => {
        if (v !== "구역별 설정")
          for (let i = 0; i < 3; i++)
            opt["view" + i] = v === mixed ? (i ? merge : normal) : v;
        per();
        paint();
      },
    );
    per();
    let levels = {
        preset:
          { 0: "OFF", 17: "약", 32: "보통", 55: "강" }[opt.sharp] ||
          "직접 설정",
      },
      slider = f(
        "sharp",
        "선명도 미세 조정",
        "range",
        () => {
          preset.querySelector("select").value = "직접 설정";
          paint();
        },
        { min: 0, max: 80, step: 1 },
      ),
      preset = field(
        levels,
        "preset",
        "선명도",
        ["OFF", "약", "보통", "강", "직접 설정"],
        (v) => {
          if (v === "직접 설정") return;
          opt.sharp = String(
            [0, 17, 32, 55][["OFF", "약", "보통", "강"].indexOf(v)],
          );
          slider.querySelector("input").value = opt.sharp;
          paint();
        },
      );
    function photoControls(key) {
      let isBg = key === "bg",
        t = isBg ? "배경" : "배너",
        el = stack();
      function draw() {
        el.replaceChildren(
          row(
            files(t + " 선택", async (fs) => {
              let im = await image(fs[0]);
              fileNumber++;
              if (isBg) {
                background = im;
                bgFile = fs[0];
              } else {
                banner = im;
                bnFile = fs[0];
              }
              draw();
              paint();
            }),
            (isBg ? background : banner)
              ? btn(t + " 지우기", () => {
                  fileNumber++;
                  if (isBg) background = bgFile = null;
                  else banner = bnFile = null;
                  draw();
                  paint();
                })
              : null,
          ),
        );
        if (isBg ? background : banner) el.append(position(opt, key, paint));
        if (isBg && background)
          el.append(
            f("opacity", "배경 불투명도", "range", paint, { min: 0, max: 100 }),
          );
      }
      draw();
      return el;
    }
    let deckName = f("title", "덱 이름", "text"),
      pick = selectMap(
        "저장할 덱",
        [["", "신규 덱"], ...decks().map((d) => [d.id, d.name])],
        opt.target,
        (id) => {
          let d = decks().find((x) => x.id === id);
          opt.target = id;
          if (d) {
            opt.title = d.name;
            deckName.querySelector("input").value = d.name;
            paint();
          }
        },
      );
    let res = hint("");
    async function save() {
      check(opt.title.trim(), "덱 이름을 입력하세요.");
      let d = decks().find((d) => d.id === opt.target);
      check(!opt.target || d, "덱을 다시 선택하세요.");
      if (d)
        check(
          d.name === opt.title.trim(),
          "선택한 덱 이름과 일치해야 합니다. 새 덱이면 신규 덱을 선택하세요.",
        );
      let doc = clone(d || newDoc("deck")),
        blob = await asBlob(full());
      doc.name = opt.title.trim();
      doc.version = opt.version.trim() || today();
      doc.made = counts().join(" / ") + "장";
      doc.deckPhoto = await storeMedia(blob);
      await saveDeck(doc);
      opt.target = doc.id;
      res.textContent =
        doc.name +
        " · " +
        doc.version +
        " 버전을 덱 관리에 저장했습니다. 새 대회에서 이 덱을 선택하면 이미지가 연결됩니다.";
      let sel = pick.querySelector("select");
      if (!d) sel.add(new Option(doc.name, doc.id));
      sel.value = doc.id;
      toast("덱 버전을 저장했습니다.");
    }
    design.replaceChildren(
      h("디자인"),
      deckName,
      grid(f("subtitle", "부제", "text"), f("author", "닉네임", "text")),
      grid(layout, f("theme", "테마", Object.keys(A.themes))),
      details("구역별 배열", arr),
      grid(
        f("restore", "가려진 부분", [
          "매수 패널",
          "반사 채움",
          "가장자리 연장",
          "비워 두기",
        ]),
        f("badge", "수량 배지", ["필요할 때", "항상"]),
      ),
      hint(
        "반사와 연장은 주변 픽셀을 사용합니다. 가려진 원래 그림은 확인할 수 없습니다.",
      ),
      grid(preset, slider),
      grid(
        f("columns", "한 줄 장수", ["5", "6", "8", "9", "10", "12", "15"]),
        f("width", "출력 너비 (px)", ["1200", "1800", "2400", "3000"]),
      ),
      details(
        "배경 · 배너 · 워터마크",
        photoControls("bg"),
        photoControls("bn"),
        f("watermark", "워터마크 사용", "checkbox"),
        f("mark", "워터마크 문구", "text"),
      ),
    );
    savePanel.replaceChildren(
      h("덱 관리에 연결"),
      grid(pick, f("version", "버전명", "text")),
      hint(
        "완성 이미지를 새 버전으로 저장합니다. 기존 텍스트 목록과 이전 대회의 덱 사진은 유지됩니다.",
      ),
      btn("덱 버전 저장", save, "primary"),
      res,
    );
  }
  async function projects() {
    let names = (await read("maker-index")) || [];
    project.replaceChildren();
    if (!names.length) return;
    let a = details("저장한 프로젝트 · " + names.length + "개");
    for (let v of names)
      a.append(
        between(
          btn(v.name + "  ·  " + v.time, async () => {
            if (imgs.length && !confirm("편집 중인 작업을 닫고 불러올까요?"))
              return;
            let s = await read("maker:" + v.id);
            check(s, "프로젝트가 없습니다.");
            let im = await Promise.all(s.raw.map(image));
            let b = s.bgFile ? await image(s.bgFile) : null,
              bn = s.bnFile ? await image(s.bnFile) : null;
            Object.assign(opt, s.opt);
            if (opt.mode === "뉴런 (BETA)") opt.mode = "뉴런";
            imgs = im;
            raw = s.raw;
            bgFile = s.bgFile;
            bnFile = s.bnFile;
            background = b;
            banner = bn;
            groups = s.groups;
            regions = s.regions;
            zone = 0;
            undo = [];
            redo = [];
            mode.querySelector("select").value = opt.mode;
            status.textContent = "저장한 원본과 편집 내용을 불러왔습니다.";
            workspace();
            refresh();
            savedStamp = markState();
          }),
          btn(
            "삭제",
            async () => {
              if (
                !confirm(
                  "이 프로젝트와 원본을 삭제할까요? 덱에 저장한 이미지는 유지됩니다.",
                )
              )
                return;
              await write(
                "maker-index",
                names.filter((i) => i.id !== v.id),
              );
              await removeKey("maker:" + v.id);
              await projects();
            },
            "danger",
          ),
        ),
      );
    project.append(a);
  }
  async function saveProject() {
    let id = uid(),
      names = (await read("maker-index")) || [];
    await write("maker:" + id, { raw, bgFile, bnFile, opt, regions, groups });
    await write("maker-index", [
      { id, name: opt.title || "이름 없는 덱", time: stamp() },
      ...names,
    ]);
    await projects();
    savedStamp = markState();
    toast("이 기기에 원본과 편집 내용을 저장했습니다.");
  }
  function workspace() {
    options();
    controls.replaceChildren(
      box(info, editor),
      box(design),
      box(
        savePanel,
        btn("편집 프로젝트 저장", saveProject),
        hint(
          "원본과 편집 내용은 이 기기에만 저장됩니다. DPK에는 사진 포함을 선택한 경우 완성 이미지가 들어갑니다.",
        ),
      ),
    );
    main().replaceChildren(
      filebox,
      div("studio makerLayout", controls, preview),
    );
    if (!groups[0].length) sourceWrap.parentNode.open = true;
  }
  let mode = field(
    opt,
    "mode",
    "입력 형식",
    ["자동 감지", "EDOPro", "YGO Omega", "뉴런", "수동"],
    () => {
      if (imgs.length) toast("영역 보정에서 다시 분석을 누르면 적용됩니다.");
    },
  );
  let pick = files("덱 이미지 열기", (fs) => loadFile(fs[0]));
  pick.classList.add("importDeck");
  filebox.append(
    div(
      "makerTop",
      div(
        "",
        h("스크린샷으로 덱 만들기"),
        hint("메인 · 엑스트라 · 사이드를 이 기기에서 분석합니다."),
      ),
      mode,
      pick,
    ),
    status,
    project,
  );
  let intro = div(
    "makerIntro",
    ...[
      [
        "01",
        "원본 선택",
        "EDOPro / YGO Omega 스크린샷 또는 뉴런의 전체 덱 이미지를 여세요. 뉴런은 입력 형식에서 직접 선택하세요.",
      ],
      [
        "02",
        "매수 확인",
        "같은 카드가 제대로 묶였는지 확인하세요. 잘린 부분은 매수 패널로 표시됩니다.",
      ],
      [
        "03",
        "이미지 저장",
        "PNG나 JPG로 저장하거나 덱 관리에 버전으로 남길 수 있습니다.",
      ],
    ].map(([n, t, d]) => box(div("eyebrow", n), h(t), hint(d))),
  );
  filebox.ondragover = (e) => {
    e.preventDefault();
    filebox.classList.add("dropReady");
  };
  filebox.ondragleave = () => filebox.classList.remove("dropReady");
  filebox.ondrop = (e) => {
    e.preventDefault();
    filebox.classList.remove("dropReady");
    if (e.dataTransfer.files.length)
      loadFile(e.dataTransfer.files[0]).catch(fail);
  };
  main().append(filebox, intro);
  cleanup = () => {
    dead = true;
    clearTimeout(timer);
    delete window.leaveMaker;
  };
  await projects();
};
