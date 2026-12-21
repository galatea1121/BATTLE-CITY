"use strict";
const DeckVision = (() => {
  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0;
  function runs(v, th, bridge, min = 1) {
    let out = [],
      s = -1,
      e = -1;
    for (let i = 0; i < v.length; i++)
      if (v[i] >= th) {
        if (s < 0 || i - e > bridge) {
          if (s >= 0 && e - s >= min) out.push([s, e]);
          s = i;
        }
        e = i + 1;
      }
    if (s >= 0 && e - s >= min) out.push([s, e]);
    return out;
  }
  // Locate repeated grid lines on a bounded analysis copy. Crops always reference original pixels.
  // NEURON export: three full-width cyan header pairs and ten-column grid.
  // Fail closed on unknown formats when NEURON is selected.
  function detectNeuron(img) {
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = canvas(img.width * scale, img.height * scale);
    const g = c.getContext("2d", { willReadFrequently: true });
    const W = c.width, H = c.height;
    g.drawImage(img, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H).data;
    const empty = () => [null, null, null];
    const lines = [];
    // Long cyan-white horizontal lines, not card edges or title lettering.
    for (let y = 0; y < H; y++) {
      let count = 0, left = W, right = -1;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (data[i] > 135 && data[i+1] > 170 && data[i+2] > 180 && data[i+2] - data[i] > 10 && data[i+3] > 120) {
          count++; left = Math.min(left, x); right = x;
        }
      }
      if (count < W * .70 || count < (right - left + 1) * .90) continue;
      const last = lines[lines.length-1];
      if (last && y - last.end <= 2) {
        last.end = y; last.left = Math.min(last.left,left); last.right = Math.max(last.right,right);
      } else lines.push({start:y,end:y,left,right});
    }
    const headers = [];
    for (let i = 0; i < lines.length - 1; i++) {
      const a = lines[i], b = lines[i+1], span = a.right-a.left+1, gap = b.start-a.end;
      if (gap < span*.025 || gap > span*.065 || Math.abs(a.left-b.left)>span*.02 || Math.abs(a.right-b.right)>span*.02) continue;
      headers.push({top:a.start,bottom:b.end+1,left:a.left,right:a.right+1}); i++;
    }
    if (headers.length !== 3) return empty();
    const left = median(headers.map(q=>q.left)), right = median(headers.map(q=>q.right)), pw = (right-left)/10;
    if (pw < 16 || headers.some(q=>Math.abs(q.left-left)>pw*.15 || Math.abs(q.right-right)>pw*.15)) return empty();
    // A full-size card occupies one column. Derive the actual row pitch from
    // the first two sections, rather than a hard-coded screenshot resolution.
    const nominal = pw*1.43;
    const heights = [headers[1].top-headers[0].bottom,headers[2].top-headers[1].bottom];
    const rowCounts = heights.map(h=>Math.round(h/nominal));
    if (rowCounts[0]<1 || rowCounts[0]>6 || rowCounts[1]<0 || rowCounts[1]>2) return empty();
    const pitches = heights.map((h,i)=>rowCounts[i]?h/rowCounts[i]:0).filter(p=>p>0);
    if (pitches.some(p=>Math.abs(p/nominal-1)>.09)) return empty();
    const ph = pitches.reduce((a,b)=>a+b,0)/pitches.length;
    const inset = Math.max(1, Math.round(pw*.018));
    function occupancy(x,y) {
      let top=0,bot=0,nt=0,nb=0;
      // Empty cells have the deep-blue background. Require card content in
      // both halves, so the footer copyright line cannot become a card.
      for(let dy=Math.round(ph*.12);dy<ph*.88;dy+=2) {
        for(let dx=Math.round(pw*.12);dx<pw*.88;dx+=2) {
          const xx=Math.round(x+dx), yy=Math.round(y+dy);
          if(xx<0||xx>=W||yy<0||yy>=H) continue;
          const i=(yy*W+xx)*4, r=data[i], gr=data[i+1], b=data[i+2];
          const hit=(Math.max(r,gr,b)>115 && (r>65||gr>100))?1:0;
          if(dy<ph*.50){top+=hit;nt++;} else {bot+=hit;nb++;}
        }
      }
      return nt>0 && nb>0 && top/nt>.18 && bot/nb>.22;
    }
    const result=[];
    for(let k=0;k<3;k++) {
      const start=headers[k].bottom;
      const rows=k<2?rowCounts[k]:Math.min(2,Math.floor((H-start+ph*.06)/ph));
      const step=k<2&&rows?heights[k]/rows:ph;
      const max=k===0?60:15, items=[];
      let ended=false, bad=false;
      for(let row=0;row<rows;row++) for(let col=0;col<10;col++) {
        const x=left+col*pw,y=start+row*step;
        const occupied=occupancy(x,y);
        if(!occupied){ended=true;continue;}
        if(ended||items.length>=max){bad=true;continue;}
        const x0=Math.round((x+inset)/scale), y0=Math.round((y+inset)/scale);
        const x1=Math.min(img.width,Math.round((x+pw-inset)/scale));
        const y1=Math.min(img.height,Math.round((y+step-inset)/scale));
        items.push({x:x0,y:y0,w:x1-x0,h:y1-y0,v:x1-x0});
      }
      if(bad) return empty();
      if(!items.length){result.push(null);continue;}
      result.push({x:items[0].x,y:items[0].y,w:Math.max(...items.map(a=>a.x+a.w))-items[0].x,h:Math.max(...items.map(a=>a.y+a.h))-items[0].y,n:items.length,cols:10,ratio:items[0].w/items[0].h,items});
    }
    return result[0]?result:empty();
  }
  function detect(img, mode = "자동 감지") {
    if (mode === "뉴런" || mode === "뉴런 (BETA)") return detectNeuron(img);
    let scale = Math.min(1, 1800 / Math.max(img.width, img.height)),
      c = canvas(img.width * scale, img.height * scale),
      g = c.getContext("2d", { willReadFrequently: true }),
      W = c.width,
      H = c.height;
    g.drawImage(img, 0, 0, W, H);
    let rgba = g.getImageData(0, 0, W, H).data,
      M = new Uint32Array((W + 1) * (H + 1)),
      s = W + 1;
    for (let y = 0; y < H; y++) {
      let acc = 0;
      for (let x = 0; x < W; x++) {
        let i = (y * W + x) * 4,
          r = rgba[i],
          v = rgba[i + 1],
          b = rgba[i + 2],
          hi = Math.max(r, v, b),
          lo = Math.min(r, v, b);
        acc +=
          hi > 120 &&
          r + v + b > 200 &&
          (hi - lo > 24 || hi < 235) &&
          rgba[i + 3] > 120
            ? 1
            : 0;
        M[(y + 1) * s + x + 1] = M[y * s + x + 1] + acc;
      }
    }
    function area(l, t, r, b) {
      l = clamp(Math.round(l), 0, W);
      r = clamp(Math.round(r), 0, W);
      t = clamp(Math.round(t), 0, H);
      b = clamp(Math.round(b), 0, H);
      return (
        (M[b * s + r] + M[t * s + l] - M[b * s + l] - M[t * s + r]) /
        Math.max(1, (b - t) * (r - l))
      );
    }
    const cols = (t, b) =>
        Float32Array.from({ length: W }, (_, x) => area(x, t, x + 1, b)),
      rows = (l, r) =>
        Float32Array.from({ length: H }, (_, y) => area(l, y, r, y + 1));
    let seeds = [],
      spans = new Map();
    for (let parts of [1, 3, 6])
      for (let j = 0; j < parts; j++) {
        let v = cols((j * H) / parts, ((j + 1) * H) / parts);
        for (let th of [0.19, 0.32, 0.44])
          for (let [l, r] of runs(
            v,
            th,
            Math.max(2, Math.round(W * 0.006)),
            W * 0.24,
          )) {
            let key = Math.round(l / 4) + "/" + Math.round(r / 4);
            if (!spans.has(key)) spans.set(key, [l, r]);
          }
        for (let t of [0.19, 0.29, 0.4, 0.53]) {
          let seg = runs(v, t, 1, 8);
          for (let i = 0; i < seg.length - 3; i++) {
            let [start, end] = seg[i],
              pitch = seg[i + 1][0] - start;
            if (pitch < 11 || pitch > W / 4 || end - start < pitch * 0.61)
              continue;
            let seq = [seg[i]];
            for (let q = i + 1; q < seg.length; q++) {
              let [a, b] = seg[q],
                n = seq.length;
              if (
                Math.abs(a - start - n * pitch) > 0.145 * pitch ||
                b - a < pitch * 0.6 ||
                b - a > pitch * 1.11
              )
                break;
              seq.push(seg[q]);
              pitch = (a - start) / n;
            }
            if (seq.length >= 5)
              seeds.push({
                l: start,
                r: seq.at(-1)[1],
                p: pitch,
                n: seq.length,
                w: median(seq.map(([x, y]) => y - x)),
              });
          }
        }
      }
    function edges(l, r, t, b) {
      let E = new Float32Array(W);
      for (let y = t; y < b; y++)
        for (let x = Math.max(1, l - 3); x < Math.min(W, r + 3); x++) {
          let i = (y * W + x) * 4;
          E[x] +=
            (Math.abs(rgba[i] - rgba[i - 4]) +
              Math.abs(rgba[i + 1] - rgba[i - 3]) +
              Math.abs(rgba[i + 2] - rgba[i - 2])) /
            (3 * (b - t));
        }
      return E;
    }
    function groups(bands, min, ratio, maxGap = Infinity) {
      let out = [];
      for (let i = 0; i < bands.length; i++) {
        let group = [bands[i]],
          ht = bands[i][1] - bands[i][0];
        for (let j = i + 1; j < bands.length; j++) {
          let [a, b] = bands[j],
            gap = a - group.at(-1)[1];
          if (gap > Math.min(0.29 * ht, maxGap) || Math.abs(b - a - ht) > ratio * ht) break;
          group.push(bands[j]);
        }
        if (group.length >= min) out.push(group);
      }
      return out;
    }
    let winner,
      seen = new Set();
    for (let seed of seeds.sort((a, b) => b.n - a.n)) {
      let key = [seed.l, seed.r, seed.n].join();
      if (seen.has(key)) continue;
      seen.add(key);
      let v = rows(seed.l, seed.r),
        p = seed.p;
      for (let th of [0.155, 0.215, 0.285]) {
        const bands = runs(
          v,
          th,
          Math.max(1, Math.floor(p * 0.023)),
          p * 0.68,
        ).filter(([a, b]) => b - a <= p * 1.7);
        const candidates = groups(bands, 2, 0.19);
        // A stretched editor window can make a row much taller than the
        // horizontal spacing. Confirm several rows and column gaps before
        // treating it as a narrow grid rather than overlapping cards.
        if (seed.n >= 7 && !candidates.some((group) => group.length >= 3)) {
          const tall = runs(v, th, Math.max(2, Math.round(p * 0.06)), p * 1.7)
            .filter(([a, b]) => b - a <= p * 3.4);
          candidates.push(...groups(tall, 3, 0.19, p * 0.45));
        }
        for (let group of candidates) {
          let ht = group[0][1] - group[0][0],
            channels = 0,
            yt = group[0][0],
            yb = group.at(-1)[1];
          for (let k = 1; k < seed.n; k++) {
            let x = seed.l + k * p,
              lowest = 1;
            for (
              let ix = Math.round(x - p * 0.18);
              ix <= Math.round(x + 0.03 * p);
              ix++
            )
              lowest = Math.min(lowest, area(ix, yt, ix + 1, yb));
            if (lowest < 0.29) channels++;
          }
          if (channels < (seed.n - 1) * 0.55) continue;
          let aspect = seed.w / ht,
            fit =
              mode === "EDOPro" ? 0.85 : mode === "YGO Omega" ? 0.69 : aspect,
            score =
              (1 - 0.45 * Math.abs(fit - aspect)) *
              seed.n *
              Math.min(5, group.length) *
              Math.sqrt(seed.r - seed.l) *
              (group.length >= 3 ? 1 : 0.75);
          if (!winner || score > winner.score)
            winner = { ...seed, group, score };
        }
      }
    }
    // When the cards overlap, use vertical gradient peaks across multiple rows instead of gaps.
    if (!winner)
      for (let [l, r] of spans.values()) {
        let len = r - l,
          yv = rows(l, r);
        for (let th of [0.16, 0.23]) {
          let ys = runs(
            yv,
            th,
            Math.max(1, Math.floor(len * 0.0025)),
            len * 0.061,
          ).filter(([t, b]) => b - t < len * 0.26);
          for (let group of groups(ys, 3, 0.16)) {
            let ht = group[0][1] - group[0][0],
              E = edges(l, r, group[0][0], group.at(-2)[1]),
              mean = E.reduce((x, y) => x + y, 0) / len;
            if (mean < 4) continue;
            for (let ratio of mode === "EDOPro"
              ? [0.87]
              : mode === "YGO Omega"
                ? [0.69]
                : [0.69, 0.87])
              for (let n = 7; n <= 16; n++)
                for (let offset = -2; offset <= 2; offset++)
                  for (let adj = -3; adj <= 3; adj++) {
                    let left = l + offset,
                      w = Math.round(ht * ratio) + adj,
                      p = (r - left - w) / (n - 1);
                    if (p < w * 0.48 || p > w * 1.04 || left < 0) continue;
                    let hit = 0,
                      power = 0;
                    for (let k = 1; k < n; k++) {
                      let j = Math.round(left + p * k),
                        v = Math.max(E[j], E[j - 1] * 0.85, E[j + 1] * 0.85);
                      hit += v > 1.27 * mean;
                      power += Math.min(3, v / mean);
                    }
                    if (hit < (n - 1) * 0.68) continue;
                    let score =
                      (power / (n - 1) + hit / (n - 1)) *
                      (1 - Math.abs(adj) * 0.022) *
                      Math.min(group.length, 5) *
                      Math.sqrt(len);
                    if (!winner || winner.score < score)
                      winner = {
                        l: left,
                        r,
                        p,
                        w,
                        n,
                        group,
                        score,
                        overlap: true,
                      };
                  }
          }
        }
      }
    if (!winner) return [null, null, null];
    let { l, r, p, w, group } = winner,
      ht = median(group.map(([a, b]) => b - a)),
      top = group[0][0],
      bottom = group.at(-1)[1];
    let v = cols(top, bottom),
      s0 = median(group.map(([a, b]) => area(l, a, r, b)));
    let seg = runs(
        v,
        clamp(s0 * 0.54, 0.18, 0.43),
        Math.max(1, Math.floor(p * 0.023)),
        p * 0.6,
      ).filter(([a, b]) => b - a <= p * 1.12),
      run = seg.filter(([a, b]) => a >= l - 0.23 * p && a <= r + 0.18 * p);
    if (run.length && !winner.overlap) {
      while (true) {
        let z = seg.find(([a]) => Math.abs(a - run[0][0] + p) < p * 0.16);
        if (!z) break;
        run.unshift(z);
      }
      while (true) {
        let z = seg.find(([a]) => Math.abs(a - run.at(-1)[0] - p) < p * 0.16);
        if (!z) break;
        run.push(z);
      }
      if (run.length >= winner.n - 1) {
        l = run[0][0];
        r = run.at(-1)[1];
        w = median(run.map(([a, b]) => b - a));
      }
    }
    let n = Math.round((r - l - w) / p) + 1;
    p = (r - l - w) / (n - 1);
    const card = (x, y, width, height, visible = width) => ({
      x: Math.round(x / scale),
      y: Math.round(y / scale),
      w: Math.round(width / scale),
      h: Math.round(height / scale),
      v: Math.round(Math.min(visible, width) / scale),
    });
    const narrow = ht > p * 1.7;
    let bands = runs(
      rows(l, r),
      0.145,
      Math.max(1, Math.floor((narrow ? ht : p) * 0.026)),
      ht * 0.67,
    ).filter(
      ([a, b]) =>
        b - a < ht * 1.24 && a >= bottom - ht * 0.23 && a < bottom + ht * 5.9,
    );
    function regular(ys) {
      let a = [];
      for (let [t, b] of ys)
        for (let k = 0; k < n; k++) {
          let x = l + k * p;
          if (
            area(
              x + 0.07 * w,
              t + 0.09 * ht,
              x + Math.min(w, p) * 0.93,
              b - 0.06 * ht,
            ) < 0.205
          )
            continue;
          if (
            p < w * 0.96 &&
            k &&
            area(
              x + w - p * 0.31,
              t + 0.06 * ht,
              x + w - 0.03 * p,
              b - 0.05 * ht,
            ) < 0.125
          )
            continue;
          let hidden = 0;
          if (ys !== group && w > 55)
            for (let j = 0; j <= Math.ceil(ht * 0.024) && !hidden; j++) {
              let hits = 0;
              for (
                let xx = Math.round(x + w * 0.8);
                xx < Math.round(x + w);
                xx++
              ) {
                let off = ((t + j) * W + xx) * 4;
                if (
                  rgba[off] > 218 &&
                  rgba[off + 1] > 148 &&
                  rgba[off + 2] < 143
                )
                  hits++;
              }
              if (hits > w * 0.135) hidden = Math.round(w * 0.26);
            }
          if (
            p < w * 0.96 &&
            k < n - 1 &&
            area(
              x + p + w - 0.31 * p,
              t + 0.06 * ht,
              x + p + w - 0.03 * p,
              b - 0.05 * ht,
            ) > 0.18
          )
            hidden = w - p;
          a.push(
            card(
              x,
              t,
              w,
              Math.abs((b - t) / ht - 1) > 0.07 ? Math.min(ht, H - t) : b - t,
              w - hidden,
            ),
          );
        }
      return a;
    }
    function section(a, columns) {
      if (!a.length) return null;
      return {
        x: a[0].x,
        y: a[0].y,
        w: Math.max(...a.map((k) => k.x + k.w)) - a[0].x,
        h: Math.max(...a.map((k) => k.y + k.h)) - a[0].y,
        n: a.length,
        cols: columns,
        ratio: a[0].w / a[0].h,
        items: a,
      };
    }
    let result = [section(regular(group), n), null, null],
      clusters = [];
    // Section headers may stay short when only the cards are stretched.
    const rowGap = narrow ? Math.min(0.3 * ht, p * 0.45) : 0.3 * ht;
    for (let q of bands) {
      let a = clusters.at(-1);
      if (a && q[0] - a.at(-1)[1] < rowGap) a.push(q);
      else clusters.push([q]);
    }
    function strip([t, b]) {
      let h = b - t,
        line = cols(t, b),
        pad = Math.ceil(0.29 * p),
        from = Math.max(0, l - pad),
        to = Math.min(W, r + pad);
      let spans = runs(
        line.slice(from, to),
        0.24,
        Math.max(1, Math.floor(p * 0.027)),
        w * 0.35,
      ).map(([x, z]) => [x + from, z + from]);
      if (!spans.length) return null;
      let a = spans[0][0],
        end = spans.at(-1)[1],
        len = end - a;
      if (
        spans.length <= 15 &&
        spans.every(([x, z]) => z - x < w * 1.22 && z - x > w * 0.61)
      )
        return section(
          spans.map(([x, z]) => card(x, t, z - x, h)),
          spans.length,
        );
      let E = edges(a, end, t, b),
        best = { score: -1 };
      for (
        let count = Math.max(2, Math.floor(len / (w * 1.11)));
        count <= 15;
        count++
      )
        for (let start = a - 2; start <= a + 2; start++)
          for (let last = w * 0.95; last <= w * 1.055; last += 0.65) {
            let step = (end - last - start) / (count - 1);
            if (step > w * 1.13 || step < w * 0.38) continue;
            let score = 0;
            for (let j = 1; j < count; j++) {
              let x = Math.round(start + step * j);
              score +=
                Math.max(E[x], 0.83 * E[x - 1], 0.83 * E[x + 1]) +
                0.26 * (E[x - 1] + E[x + 1]);
            }
            score /= count - 1;
            score *= 1 - 0.85 * Math.abs(last / w - 1);
            if (score > best.score) best = { count, step, start, score };
          }
      if (!best.count) return null;
      let { count, step, start } = best;
      return section(
        Array.from({ length: count }, (_, k) =>
          card(
            start + k * step,
            t,
            w,
            h,
            k === count - 1 ? w : Math.min(w, step),
          ),
        ),
        count,
      );
    }
    for (let [i, ys] of clusters.slice(0, 2).entries()) {
      let index = i + 1;
      if (!i && ys[0][0] - bottom > ht * (narrow ? 1.4 : 1.67)) index = 2;
      let z = ys.length > 1 ? section(regular(ys), n) : strip(ys[0]);
      if (z && z.n <= 15) result[index] = z;
    }
    return result;
  }
  function boxes(r) {
    if (!r || !r.n) return [];
    if (r.items) return r.items;
    let rows = Math.ceil(r.n / r.cols),
      h = r.h / (rows + (rows - 1) * r.gy),
      w = Math.min(h * r.ratio, r.w),
      step = r.cols > 1 ? (r.w - w) / (r.cols - 1) : 0;
    return Array.from({ length: r.n }, (_, i) => ({
      x: Math.round(r.x + (i % r.cols) * step),
      y: Math.round(r.y + Math.floor(i / r.cols) * (1 + r.gy) * h),
      w: Math.round(w),
      h: Math.round(h),
      v: Math.round(
        i % r.cols === r.cols - 1 || i === r.n - 1 ? w : Math.min(w, step),
      ),
    }));
  }
  return { detect, boxes };
})();
