"use strict";
const DeckArt = (() => {
  const kinds = ["MAIN", "EXTRA", "SIDE"],
    names = ["메인", "엑스트라", "사이드"];
  const themes = {
    "비욘드 더 브레이브": ["#101012", "#381c20", "#fff7f6", "#ff7178", "#cbbfc0"],
    미드나이트: ["#0d1421", "#1a2639", "#eaf1ff", "#78ecc5", "#91a6c1"],
    문라이트: ["#140f25", "#35234e", "#f8f4ff", "#d4afff", "#c3b2d9"],
    화이트: ["#f3f5f9", "#dfe6ee", "#132033", "#006958", "#485c71"],
    "블랙 · 골드": ["#111110", "#2a2822", "#fffaf0", "#f4c367", "#c6baa2"],
  };
  function signature(a, imgs, dx = 0, dy = 0) {
    let c = canvas(10, 9),
      g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(
      imgs[a.src || 0],
      a.x + a.w * 0.145 + dx,
      a.y + a.h * 0.235 + dy,
      Math.min(a.v * 0.8, a.w * 0.49),
      a.h * 0.423,
      0,
      0,
      10,
      9,
    );
    return g.getImageData(0, 0, 10, 9).data;
  }
  function similar(x, y) {
    let diff = 0,
      large = 0;
    for (let i = 0; i < x.length; i += 4) {
      let d =
        (Math.abs(x[i] - y[i]) +
          Math.abs(x[i + 1] - y[i + 1]) +
          Math.abs(x[i + 2] - y[i + 2])) /
        3;
      diff += d;
      if (d > 40) large++;
    }
    return diff / 90 < 16.8 && large < 9;
  }
  function group(items, imgs) {
    let all = [],
      sigs = [];
    for (let a of items) {
      let sig = signature(a, imgs),
        i = all.findIndex(
          (k, j) => k.parts.length < 3 && similar(sigs[j], sig),
        );
      if (i < 0 && sigs.length) {
        let near = sigs
          .map((s, j) => [s, j])
          .filter(
            ([s, j]) =>
              all[j].parts.length < 3 &&
              s.reduce((v, d, k) => v + Math.abs(d - sig[k]), 0) < 90 * 3 * 31,
          );
        if (near.length)
          for (let [x, y] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [-1, -1],
            [1, -1],
            [-1, 1],
            [2, 0],
            [-2, 0],
          ]) {
            let shifted = signature(a, imgs, x, y),
              match = near.find(([s]) => similar(s, shifted));
            if (match) {
              i = match[1];
              break;
            }
          }
      }
      if (i < 0) {
        all.push({ id: uid(), parts: [a] });
        sigs.push(sig);
      } else all[i].parts.push(a);
    }
    return all;
  }
  const best = (k) =>
      k.parts.reduce((x, y) => (y.v / y.w > x.v / x.w + 0.005 ? y : x)),
    total = (list) => list.reduce((n, k) => n + k.parts.length, 0);
  function visible(list, merge) {
    return merge
      ? list.map((k) => ({ a: best(k), n: k.parts.length }))
      : list
          .flatMap((k) => k.parts.map((a) => ({ a, n: 1 })))
          .sort((a, b) => a.a.order - b.a.order);
  }
  // Keep the observed pixels separate from any fill or quantity strip.
  function crop(a, imgs, amount, restore) {
    let w = Math.max(1, Math.round(a.w)),
      v = clamp(Math.round(a.v), 1, w),
      h = Math.max(1, Math.round(a.h)),
      c = canvas(w, h),
      g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(imgs[a.src || 0], a.x, a.y, v, h, 0, 0, v, h);
    if (amount > 0 && v * h < 3800000) {
      let d = g.getImageData(0, 0, v, h),
        p = d.data,
        orig = new Uint8ClampedArray(p),
        t = amount / 100;
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < v - 1; x++)
          for (let i = (y * v + x) * 4, j = i; j < i + 3; j++) {
            let delta =
              orig[j] -
              (orig[j - 4] + orig[j + 4] + orig[j - v * 4] + orig[j + v * 4]) /
                4;
            p[j] = orig[j] + clamp(delta * 1.7 * t, -30, 30);
          }
      g.putImageData(d, 0, 0);
    }
    if (v < w && restore === "반사 채움") {
      g.save();
      g.translate(2 * v, 0);
      g.scale(-1, 1);
      g.drawImage(
        c,
        Math.max(0, 2 * v - w),
        0,
        Math.min(w - v, v),
        h,
        2 * v - w,
        0,
        w - v,
        h,
      );
      g.restore();
    }
    if (v < w && restore === "가장자리 연장")
      g.drawImage(c, v - 1, 0, 1, h, v, 0, w - v, h);
    return c;
  }
  function slot(g, art, a, n, x, y, w, h, o, theme) {
    let [bg, panel, fg, accent] = theme,
      lost = a.v < a.w * 0.96,
      partial = lost && o.restore === "매수 패널";
    g.fillStyle = panel;
    g.fillRect(x, y, w, h);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(art, x, y, w, h);
    if (partial) {
      let side = Math.max(w * 0.22, w * (1 - a.v / a.w)),
        left = x + w - side;
      g.fillStyle = "#101b29";
      g.fillRect(left, y, side, h);
      g.fillStyle = theme === themes["화이트"] ? "#80e7c2" : accent;
      g.fillRect(left, y, Math.max(1, w * 0.017), h);
      ink(
        g,
        "×" + n,
        left + side / 2,
        y + h * 0.55,
        w * 0.17,
        side * 0.91,
        g.fillStyle,
        850,
        "center",
      );
    } else if (o.badge === "항상" || n > 1 || lost) {
      let bw = w * 0.395,
        bh = w * 0.262;
      rect(g, x + w - bw, y + h - bh, bw, bh, w * 0.045, "#0b1422f5");
      ink(
        g,
        "×" + n,
        x + w - bw / 2,
        y + h - bh * 0.235,
        w * 0.198,
        bw * 0.85,
        "#ffffff",
        850,
        "center",
      );
    }
    g.strokeStyle = "#96afc649";
    g.lineWidth = Math.max(1, w * 0.008);
    g.strokeRect(x, y, w, h);
  }
  function render(o, groups, imgs, bg, banner, limit = Infinity) {
    let W = Math.min(+o.width, limit),
      cols = clamp(+o.columns || 10, 5, 15),
      pad = Math.round(W * 0.032),
      gap = Math.max(3, Math.round(W * 0.0065)),
      cw = Math.floor((W - pad * 2 - gap * (cols - 1)) / cols),
      ch = Math.round(cw * 1.455),
      head = Math.round(W * (banner ? 0.225 : 0.159)),
      label = Math.round(W * 0.065),
      foot = Math.round(W * (o.watermark ? 0.07 : 0.035));
    let arrays = groups.map((ls, i) =>
      visible(ls, o["view" + i] === "매수 통합"),
    );
    let heights = arrays.map((ls) =>
        ls.length ? label + Math.ceil(ls.length / cols) * (ch + gap) : 0,
      ),
      H = head + heights.reduce((n, v) => n + v, 0) + foot;
    if (W * H > 21100000 || H > 12000)
      return render(o, groups, imgs, bg, banner, Math.floor(W * 0.84));
    let c = canvas(W, H),
      g = c.getContext("2d"),
      theme = themes[o.theme],
      [base, panel, fg, accent, mute] = theme;
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    if (bg) {
      g.globalAlpha = (o.opacity || 0) / 100;
      place(g, bg, 0, 0, W, H, o, "bg");
      g.globalAlpha = 1;
    }
    let grad = g.createLinearGradient(0, 0, W, head);
    grad.addColorStop(0, panel);
    grad.addColorStop(1, base);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, head);
    if (banner) {
      place(g, banner, 0, 0, W, head, o, "bn");
      let cover = g.createLinearGradient(0, 0, W, 0);
      cover.addColorStop(0, base + "fc");
      cover.addColorStop(1, base + "55");
      g.fillStyle = cover;
      g.fillRect(0, 0, W, head);
    }
    let y = head;
    ink(
      g,
      o.subtitle || "OCG     /     DECK PROFILE",
      pad,
      y * 0.263,
      W * 0.016,
      W * 0.83,
      accent,
      750,
    );
    ink(g, o.title || "MY DECK", pad, y * 0.66, W * 0.047, W * 0.92, fg, 850);
    ink(
      g,
      kinds.map((k, i) => k + "  " + total(groups[i])).join("     /     "),
      pad,
      y * 0.87,
      W * 0.017,
      W * 0.7,
      fg,
    );
    if (o.author)
      ink(
        g,
        o.author,
        W - pad,
        y * 0.87,
        W * 0.017,
        W * 0.28,
        fg,
        600,
        "right",
      );
    for (let [i, ls] of arrays.entries()) {
      if (!ls.length) continue;
      ink(
        g,
        kinds[i] + "  DECK",
        pad,
        y + label * 0.69,
        W * 0.022,
        W * 0.52,
        fg,
        850,
      );
      ink(
        g,
        total(groups[i]) + " CARDS",
        W - pad,
        y + label * 0.68,
        W * 0.018,
        W * 0.33,
        accent,
        750,
        "right",
      );
      for (let [j, it] of ls.entries()) {
        let x = pad + (j % cols) * (cw + gap),
          ty = y + label + Math.floor(j / cols) * (ch + gap);
        let art = crop(it.a, imgs, +o.sharp, o.restore);
        slot(g, art, it.a, it.n, x, ty, cw, ch, o, theme);
        art.width = art.height = 1;
      }
      y += heights[i];
    }
    if (o.watermark && (!o.mark || /^(DUEL POCKET|BATTLE CITY)\s+\/\s+DECK MAKER$/.test(o.mark)) && $("#brand")?.naturalWidth) {
      const h=foot*.92;
      g.drawImage($("#brand"), (W-h*16/9)/2,H-foot*.96,h*16/9,h);
    } else if (o.watermark)
      ink(
        g,
        o.mark || "BATTLE CITY    /    DECK MAKER",
        W / 2,
        H - foot * 0.37,
        W * 0.014,
        W * 0.92,
        mute,
        700,
        "center",
      );
    return c;
  }
  return { names, kinds, themes, group, visible, total, best, crop, render };
})();
