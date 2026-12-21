"use strict";
if (!crypto.randomUUID)
  crypto.randomUUID = function () {
    let b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return Array.from(
      b,
      (n, i) =>
        ([4, 6, 8, 10].includes(i) ? "-" : "") +
        n.toString(16).padStart(2, "0"),
    ).join("");
  };
if (!Array.prototype.at)
  Object.defineProperty(Array.prototype, "at", {
    value: function (i) {
      return this[i < 0 ? this.length + i : i];
    },
  });
// Old Android WebViews need this for the deck preview and card merging.
if (!Array.prototype.flatMap)
  Object.defineProperty(Array.prototype, "flatMap", {
    configurable: true,
    writable: true,
    value: function (map, thisArg) {
      if (typeof map !== "function") throw new TypeError("Expected a function");
      const result = [];
      this.forEach((item, i) => {
        const part = map.call(thisArg, item, i, this);
        if (Array.isArray(part)) part.forEach((x) => result.push(x));
        else result.push(part);
      });
      return result;
    },
  });
if (!Object.hasOwn)
  Object.hasOwn = (a, k) => Object.prototype.hasOwnProperty.call(a, k);
if (!String.prototype.replaceAll)
  String.prototype.replaceAll = function (x, y) {
    return this.split(x).join(y);
  };
if (!Blob.prototype.arrayBuffer)
  Blob.prototype.arrayBuffer = function () {
    return new Response(this).arrayBuffer();
  };
if (!Blob.prototype.text)
  Blob.prototype.text = function () {
    return new Response(this).text();
  };
if (!CanvasRenderingContext2D.prototype.roundRect)
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
if (!AbortSignal.timeout)
  AbortSignal.timeout = function (ms) {
    let a = new AbortController();
    setTimeout(() => a.abort(), ms);
    return a.signal;
  };
// Android WebView prior to Chromium 86.
if (!Element.prototype.replaceChildren)
  Element.prototype.replaceChildren = function (...nodes) {
    this.textContent = "";
    this.append(...nodes);
  };
if (!Object.fromEntries)
  Object.fromEntries = (pairs) => {
    const obj = {};
    for (const [key, val] of pairs)
      Object.defineProperty(obj, key, {value: val, enumerable: true, configurable: true, writable: true});
    return obj;
  };
