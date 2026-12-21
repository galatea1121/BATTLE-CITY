"use strict";
let direct = null;
const fallback =
  "같은 네트워크에서 다시 시도하거나 DPK 또는 Drive를 사용하세요.";
async function library(file, name) {
  if (window[name]) return;
  await new Promise((ok, no) => {
    let s = node("script");
    s.src = file;
    s.onload = ok;
    s.onerror = () => no(Error("QR 기능을 불러오지 못했습니다."));
    document.head.append(s);
  });
}
async function zipBytes(a, open = false) {
  let stream = new Blob([a])
    .stream()
    .pipeThrough(
      open
        ? new DecompressionStream("deflate")
        : new CompressionStream("deflate"),
    );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function signalText(x) {
  let data = encoder.encode(JSON.stringify(x));
  return (
    "DP3" +
    (typeof CompressionStream === "function"
      ? "Z" + b64(await zipBytes(data))
      : "T" + b64(data))
  );
}
async function readSignal(text) {
  let a = text.trim();
  check(/^DP3[ZT]/.test(a) && a.length < 16000, "연결 정보가 아닙니다.");
  let raw = un64(a.slice(4));
  if (a[3] === "Z") raw = await zipBytes(raw, true);
  let x = JSON.parse(decoder.decode(raw));
  check(
    x.exp > Date.now() && x.exp <= Date.now() + 240000,
    "만료된 연결입니다.",
  );
  check(
    /^[a-f0-9-]{36}$/.test(x.id) &&
      ["offer", "answer"].includes(x.type) &&
      typeof x.sdp === "string" &&
      x.sdp.length < 16000 &&
      x.sdp.includes("m=application") &&
      !/m=(audio|video)/.test(x.sdp),
    "연결 형식을 확인하세요.",
  );
  return x;
}
async function qrCanvas(value) {
  await library("qr-code.js", "qrcode");
  let qr = qrcode(0, "M");
  qr.addData(value, "Byte");
  qr.make();
  let n = qr.getModuleCount(),
    s = Math.max(4, Math.ceil(580 / (n + 8))),
    c = canvas((n + 8) * s, (n + 8) * s),
    g = c.getContext("2d");
  c.className = "qr";
  g.fillStyle = "white";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "black";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
  return c;
}
function endScan(d) {
  d.stream?.getTracks().forEach((t) => t.stop());
  d.stream = null;
  clearTimeout(d.scanTimer);
  d.video.remove();
}
function stopPeer(msg) {
  let d = direct;
  if (!d) return;
  direct = null;
  endScan(d);
  clearTimeout(d.expiry);
  clearTimeout(d.fail);
  d.ch?.close();
  d.pc?.close();
  d.area.replaceChildren();
  d.status.textContent = msg || "직접 연결을 종료했습니다.";
  d.showStart();
  if (d.locked) busy = false;
}
function failed(e) {
  stopPeer((e?.message || "연결 오류") + "  " + fallback);
}
async function scanQR(d, receive) {
  await library("qr-read.js", "jsQR");
  let stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
    audio: false,
  });
  if (d !== direct) {
    stream.getTracks().forEach((x) => x.stop());
    return;
  }
  d.stream = stream;
  let v = d.video;
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  d.area.prepend(v);
  await v.play();
  let c = canvas(1, 1),
    g = c.getContext("2d", { willReadFrequently: true });
  function loop() {
    if (d !== direct || !d.stream) return;
    if (v.videoWidth) {
      let z = Math.min(1, 1280 / v.videoWidth);
      c.width = v.videoWidth * z;
      c.height = v.videoHeight * z;
      g.drawImage(v, 0, 0, c.width, c.height);
      let code = jsQR(
        g.getImageData(0, 0, c.width, c.height).data,
        c.width,
        c.height,
        { inversionAttempts: "dontInvert" },
      );
      if (code?.data.startsWith("DP3")) {
        endScan(d);
        receive(code.data).catch(failed);
        return;
      }
    }
    d.scanTimer = setTimeout(loop, 190);
  }
  loop();
}
async function gather(pc, desc) {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== "complete")
    await new Promise((ok) => {
      let t = setTimeout(ok, 5000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(t);
          ok();
        }
      };
    });
  check(
    /^a=candidate:/m.test(pc.localDescription.sdp),
    "직접 연결에 사용할 네트워크 주소가 없습니다.",
  );
  return pc.localDescription.sdp;
}
async function sendPacket(d) {
  let a = encoder.encode(await pack(docs, "sync"));
  check(a.length <= 33554432, "대용량 전적은 DPK를 사용하세요.");
  if (d.compress) a = await zipBytes(a);
  d.ch.send(String(a.length));
  for (let i = 0; i < a.length; i += 16384) {
    check(d === direct && d.ch.readyState === "open", fallback);
    while (d.ch.bufferedAmount > 262144) {
      await sleep(25);
      check(d === direct, "전송 취소");
    }
    d.ch.send(a.slice(i, i + 16384));
    d.bar.value = Math.min(1, (i + 16384) / a.length);
  }
  d.ch.send("END");
}
async function exchange(d) {
  if (!d.accept || !d.other || d.sent) return;
  check(!busy, "다른 전송이 진행 중입니다.");
  d.sent = busy = d.locked = true;
  d.status.textContent = "승인 완료 · 전적 교환 중";
  await reload();
  await snapshot();
  if (!d.host) await sendPacket(d);
}
async function receiveChunk(d, v) {
  check(d === direct, "연결 종료");
  if (v === "ACCEPT") {
    d.other = true;
    return exchange(d);
  }
  check(d.sent && d.other && d.accept, "승인되지 않은 전송");
  if (v === "OK" && d.host && d.responded) {
    d.ch.send("DONE");
    d.complete = true;
    await log("직접 연결 · 양방향 병합 완료");
    d.status.textContent = "양방향 병합 완료";
    setTimeout(() => {
      if (d === direct) stopPeer("양방향 병합 완료 · 연결 종료");
    }, 800);
    return;
  }
  if (v === "DONE" && !d.host) {
    d.complete = true;
    await log("직접 연결 · 양방향 병합 완료");
    stopPeer("양방향 병합 완료 · 연결 종료");
    return;
  }
  if (v === "END") {
    check(d.received === d.size && d.size > 0 && !d.applied, "수신 길이 오류");
    d.applied = true;
    let buf = new Uint8Array(await new Blob(d.parts).arrayBuffer());
    if (d.compress) buf = await zipBytes(buf, true);
    let p = await unpack(decoder.decode(buf), true);
    check(
      d === direct && p.scope === "sync" && !Object.keys(p.images).length,
      "전송 형식 오류",
    );
    let updates = reconcile(docs, p.docs).updates;
    check(d === direct, "전송 취소");
    await commit(updates);
    if (d.host) {
      d.responded = true;
      await sendPacket(d);
    } else d.ch.send("OK");
    return;
  }
  if (typeof v === "string") {
    check(!d.size && Number.isSafeInteger(+v) && +v > 0 && +v <= 33554432);
    d.size = +v;
    d.received = 0;
    d.parts = [];
    return;
  }
  check(
    d.size && v instanceof ArrayBuffer && d.received + v.byteLength <= d.size,
  );
  d.received += v.byteLength;
  d.parts.push(v);
  d.bar.value = d.received / d.size;
}
function bind(d, ch) {
  d.ch = ch;
  ch.binaryType = "arraybuffer";
  let queue = Promise.resolve();
  ch.onmessage = (e) => {
    queue = queue
      .then(() => receiveChunk(d, e.data))
      .catch((e) => {
        if (d === direct) failed(e);
      });
  };
  ch.onerror = () => {
    if (d === direct && !d.complete) failed();
  };
  ch.onclose = () => {
    if (d === direct)
      stopPeer(d.complete ? "양방향 병합 완료 · 연결 종료" : fallback);
  };
  ch.onopen = async () => {
    if (d.opened || d !== direct) return;
    d.opened = true;
    clearTimeout(d.fail);
    endScan(d);
    let pin = (await hash(d.offer + "|" + d.answer)).slice(0, 8).toUpperCase();
    if (d !== direct) return;
    d.status.textContent = "두 화면의 확인 문자를 비교하세요.";
    d.area.replaceChildren(
      h("연결 확인  " + pin),
      hint(
        "양쪽이 승인하면 전적, 복기, 덱과 프로필 텍스트가 병합됩니다. 사진과 증빙은 보내지 않습니다.",
      ),
      btn(
        "전송 승인",
        async () => {
          if (d.accept) return;
          d.accept = true;
          d.ch.send("ACCEPT");
          d.status.textContent = "상대 기기 승인 대기";
          try {
            await exchange(d);
          } catch (e) {
            failed(e);
          }
        },
        "primary",
      ),
    );
  };
  if (ch.readyState === "open") ch.onopen();
}
function peerPanel() {
  let area = stack(),
    status = hint("중계 서버 없이 연결합니다. 같은 Wi-Fi 사용을 권장합니다."),
    bar = node("progress"),
    start = row(),
    open = btn("연결 만들기", () => launch(true), "primary"),
    join = btn("QR로 참여", () => launch(false)),
    cancel = btn(
      "연결 취소",
      () => stopPeer("직접 연결을 취소했습니다."),
      "danger",
    );
  bar.max = 1;
  bar.value = 0;
  cleanup = () => stopPeer();
  function showStart() {
    start.replaceChildren(open, join);
  }
  async function launch(host) {
    if (direct) stopPeer();
    let d = {
      host,
      area,
      status,
      bar,
      showStart,
      video: node("video"),
      id: uid(),
      exp: Date.now() + 180000,
      compress:
        typeof CompressionStream === "function" &&
        typeof DecompressionStream === "function",
    };
    direct = d;
    start.replaceChildren(cancel);
    bar.value = 0;
    function timeout() {
      clearTimeout(d.expiry);
      d.expiry = setTimeout(
        () => {
          if (d === direct) stopPeer("연결 만료 · " + fallback);
        },
        Math.max(1, d.exp - Date.now()),
      );
    }
    async function display(t) {
      let n = node("textarea");
      n.readOnly = true;
      n.value = t;
      let q;
      try {
        q = await qrCanvas(t);
      } catch (e) {
        q = hint("QR 용량 초과 · 연결 정보를 복사하세요.");
      }
      if (d === direct && d.ch?.readyState !== "open")
        area.append(
          q,
          details(
            "연결 정보 · 수동 전달",
            n,
            btn("복사", async () => {
              await navigator.clipboard.writeText(t);
              toast("복사했습니다.");
            }),
          ),
        );
    }
    async function receive(text) {
      let x = await readSignal(text);
      check(
        d === direct &&
          x.type === (host ? "answer" : "offer") &&
          (!host || x.id === d.id),
        "맞지 않는 연결입니다.",
      );
      endScan(d);
      area.replaceChildren();
      let desc = { type: x.type, sdp: x.sdp };
      if (host) {
        d.answer = text.trim();
        d.compress = d.compress && !!x.compress;
        await d.pc.setRemoteDescription(desc);
        status.textContent = "연결 중";
        d.fail = setTimeout(() => {
          if (d === direct && d.ch.readyState !== "open") failed();
        }, 25000);
      } else {
        d.offer = text.trim();
        d.id = x.id;
        d.exp = x.exp;
        d.compress = d.compress && !!x.compress;
        timeout();
        await d.pc.setRemoteDescription(desc);
        let sdp = await gather(d.pc, await d.pc.createAnswer());
        d.answer = await signalText({
          type: "answer",
          id: d.id,
          exp: d.exp,
          sdp,
          compress: d.compress,
        });
        status.textContent = "두 번째 QR을 연결을 만든 기기에서 스캔하세요.";
        await display(d.answer);
      }
    }
    d.receive = receive;
    try {
      check(
        typeof RTCPeerConnection === "function",
        "WebRTC 지원이 필요합니다.",
      );
      d.pc = new RTCPeerConnection({ iceServers: [] });
      d.pc.onconnectionstatechange = () => {
        if (d === direct && d.pc.connectionState === "failed") failed();
      };
      timeout();
      if (host) {
        status.textContent = "연결 정보 생성 중";
        bind(d, d.pc.createDataChannel("duel-pocket"));
        let sdp = await gather(d.pc, await d.pc.createOffer());
        d.offer = await signalText({
          id: d.id,
          type: "offer",
          exp: d.exp,
          sdp,
          compress: d.compress,
        });
        if (d !== direct) return;
        status.textContent =
          "첫 번째 QR을 상대 기기에서 스캔하세요. 유효 시간은 3분입니다.";
        await display(d.offer);
      } else {
        status.textContent = "연결을 만든 기기의 QR을 스캔하세요.";
        d.pc.ondatachannel = (e) => bind(d, e.channel);
      }
      let v = {};
      if (d === direct)
        area.append(
          btn(host ? "응답 QR 스캔" : "첫 번째 QR 스캔", async () => {
            try {
              endScan(d);
              await scanQR(d, receive);
            } catch (e) {
              status.textContent =
                "카메라 사용 불가 · 아래 연결 정보를 이용하세요.";
            }
          }),
          details(
            "텍스트로 연결",
            field(v, "value", "받은 연결 정보", "memo"),
            btn("연결 정보 적용", () => receive(v.value || "").catch(failed)),
          ),
        );
    } catch (e) {
      if (d === direct) failed(e);
    }
  }
  showStart();
  return box(
    h("PC · 모바일 직접 연결"),
    status,
    bar,
    start,
    area,
    hint(
      "첫 QR과 응답 QR을 교환한 뒤 확인 문자가 같을 때만 승인하세요. 실패 시 DPK 또는 Drive를 이용하세요.",
    ),
  );
}
window.addEventListener("pagehide", () => stopPeer());
