// Reads the words shown in a video on the phone itself: no account, nothing sent anywhere.
// Captions hold still while the footage behind them moves, so only pixels that stay put between
// two looks count as text. Then an open-source text reader (Tesseract) turns the shapes into words.
const Reader = (() => {
  const LIB = 'ocr/';
  let worker = null;
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no({ code: 'offline' }); document.head.append(s); });
  async function start(onStep) {
    if (worker) return worker;
    onStep?.('Getting the text reader ready. The first time takes a little longer.');
    if (!window.Tesseract) await load(`${LIB}tesseract.min.js`);
    const base = new URL(LIB, document.baseURI).href;
    try {
      worker = await Tesseract.createWorker('eng', 1, { workerPath: `${base}worker.min.js`, corePath: `${base}core`, langPath: `${base}lang`, workerBlobURL: false, errorHandler() {} });
      await worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '150', preserve_interword_spaces: '0' });
    } catch { worker = null; throw { code: 'offline' }; }
    return worker;
  }

  // two masks per look: light text (white, yellow) and dark text
  function masks(d, n) {
    const light = new Uint8Array(n), dark = new Uint8Array(n), lum = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const r = d[p], g = d[p + 1], b = d[p + 2], l = (r * 77 + g * 150 + b * 29) >> 8;
      lum[i] = l; if (l > 165 && Math.max(r, g, b) > 205) light[i] = 1; else if (l < 75) dark[i] = 1;
    }
    return { light, dark, lum };
  }
  // letter-shaped pieces of a mask that stand out from what is right around them
  function letters(m, lum, W, H, isLight) {
    const lab = new Int32Array(W * H), stack = new Int32Array(W * H), out = [];
    const minH = H * .011, maxH = H * .085, maxW = W * .4;
    for (let s = 0; s < m.length; s++) {
      if (!m[s] || lab[s]) continue;
      let top = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, area = 0, id = out.length + 1; stack[top++] = s; lab[s] = id; const px = [];
      while (top) {
        const q = stack[--top], x = q % W, y = (q / W) | 0; area++; if (px.length < 14000) px.push(q);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && m[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack[top++] = q - 1; }
        if (x < W - 1 && m[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack[top++] = q + 1; }
        if (y > 0 && m[q - W] && !lab[q - W]) { lab[q - W] = id; stack[top++] = q - W; }
        if (y < H - 1 && m[q + W] && !lab[q + W]) { lab[q + W] = id; stack[top++] = q + W; }
      }
      const c = { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, area, px };
      out.push(c); c.id = id;
      c.ok = c.h >= minH && c.h <= maxH && c.w <= maxW && area > 12 && area < 13000 && (c.w < W * .22 || area < c.w * c.h * .75);
      if (!c.ok) continue;
      let sum = 0, cnt = 0; const R = Math.max(3, Math.round(H * .004));
      for (let i = 0; i < px.length; i += 3) { const q = px[i], x = q % W, y = (q / W) | 0; for (const [dx, dy] of [[R, 0], [-R, 0], [0, R], [0, -R]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (lab[k] === id) continue; sum += lum[k]; cnt++; } }
      const ring = c.ring = cnt ? sum / cnt : 128; c.ok = isLight ? ring < 135 : ring > 170;
    }
    // keep pieces that sit in a row with others of about the same height
    const ok = out.filter(c => c.ok), rows = [];
    for (const c of ok.sort((a, b) => a.x0 - b.x0)) {
      const cy = (c.y0 + c.y1) / 2;
      const r = rows.find(r => Math.abs(r.cy - cy) < Math.max(r.h, c.h) * .45 && c.x0 - r.x1 < r.h * 1.9 && c.h < r.h * 1.8 && c.h > r.h * .5);
      if (r) { r.list.push(c); r.x1 = Math.max(r.x1, c.x1); r.h = Math.max(r.h * .7 + c.h * .3, r.h * .9); r.cy = r.cy * .7 + cy * .3; } else rows.push({ list: [c], x1: c.x1, h: c.h, cy });
    }
    const keep = rows.filter(r => r.list.length >= 3);
    // a short last word, such as AWAY, can be too few pieces to count as a row: keep it when it is centered under one
    for (const r of rows) if (r.list.length < 3 && r.list.every(c => isLight ? c.ring < 95 : c.ring > 205)) {
      const x0 = r.list[0].x0, up = keep.find(k => k.list.length >= 3 && Math.abs(k.cy - r.cy) > k.h * .9 && Math.abs(k.cy - r.cy) < k.h * 2.3 && r.h > k.h * .75 && r.h < k.h * 1.3 && Math.abs((x0 + r.x1) / 2 - (Math.min(...k.list.map(c => c.x0)) + k.x1) / 2) < W * .05);
      if (up && r.x1 - x0 > r.h * 1.2) keep.push(r);
    }
    // bring back letters missed inside a kept row, then dots and commas beside it
    for (const r of keep) { const l = Math.min(...r.list.map(c => c.x0)); for (const c of out) if (!c.ok && c.ring !== undefined && (isLight ? c.ring < 165 : c.ring > 140) && c.h < r.h * 1.5 && c.h > r.h * .55 && c.w < r.h * 1.6 && c.w > r.h * .3 && c.x0 > l && c.x1 < r.x1 && Math.abs((c.y0 + c.y1) / 2 - r.cy) < r.h * .3 && !r.list.some(k => k.x0 < c.x1 && k.x1 > c.x0)) { c.ok = true; r.list.push(c); } }
    for (const r of keep) for (const c of out) if (!c.ok && c.area > Math.max(6, r.h * r.h * .012) && c.area > c.w * c.h * .5 && c.h < r.h * .5 && c.w < r.h * .5 && c.x0 > r.list[0].x0 - r.h && c.x1 < r.x1 + r.h * .6 && Math.abs((c.y0 + c.y1) / 2 - r.cy) < r.h * .75) { c.ok = true; r.list.push(c); }
    return keep;
  }
  // black letters on white, one block of rows at a time
  function blocks(rows) {
    rows.sort((a, b) => a.cy - b.cy); const out = [];
    for (const r of rows) {
      const x0 = Math.min(...r.list.map(c => c.x0)), b = out.find(b => r.cy - b.last < Math.max(r.h, b.h) * 2.3 && r.h < b.h * 1.5 && r.h > b.h * .62 && x0 < b.x1 + r.h && r.x1 > b.x0 - r.h);
      if (b) { b.rows.push(r); b.last = r.cy; b.x0 = Math.min(b.x0, x0); b.x1 = Math.max(b.x1, r.x1); } else out.push({ rows: [r], last: r.cy, h: r.h, x0, x1: r.x1 });
    }
    return out;
  }
  function paint(b, W) {
    const cs = b.rows.flatMap(r => r.list), y0 = Math.min(...cs.map(c => c.y0)), y1 = Math.max(...cs.map(c => c.y1)), x0 = Math.min(...cs.map(c => c.x0)), x1 = Math.max(...cs.map(c => c.x1)), P = 14;
    const w = x1 - x0 + 1 + P * 2, h = y1 - y0 + 1 + P * 2, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), im = g.createImageData(w, h); im.data.fill(255);
    for (const k of cs) for (const q of k.px) { const p = (((q / W) | 0) - y0 + P) * w + (q % W) - x0 + P; im.data[p * 4] = im.data[p * 4 + 1] = im.data[p * 4 + 2] = 0; }
    g.putImageData(im, 0, 0);
    const s = Math.max(1, Math.min(3, 40 / b.h)), o = document.createElement('canvas'); o.width = Math.round(w * s); o.height = Math.round(h * s);
    const q = o.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, o.width, o.height); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, o.width, o.height);
    return { canvas: o, y: (y0 + y1) / 2, sig: cs.reduce((a, k) => a + k.area, 0), x0, x1, y0, y1 };
  }

  const norm = s => s.toLowerCase().replace(/[^a-z0-9$ ]/g, '').replace(/\s+/g, ' ').trim();
  function like(a, b) {                              // 0 to 1, by letters
    a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return 1 - p[b.length] / Math.max(a.length, b.length);
  }
  async function words(canvas) {
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
    const ws = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words)));
    const all = ws.map(w => ({ t: w.text.replace(/[|_~=<>{}\\[\]“”"«»®©°•]/g, '').replace(/^[^A-Za-z0-9$]+/, '').trim(), c: w.confidence })), sure = all.filter(w => w.c >= 70 && w.t.length > 1).length;
    // a shaky word still counts when it looks like a word and most of its caption was read clearly
    const good = all.filter(w => /[a-z0-9$]/i.test(w.t) && (w.c >= 45 || w.c >= 18 && sure >= 2 && sure >= all.length * .5 && /^[A-Za-z]{2,}['’]?[A-Za-z]*[.,!?]?$/.test(w.t)))
      .map(w => ({ ...w, t: /^[A-Z]{2,}['’][A-Z]{3,}$/.test(w.t) ? w.t.replace(/['’]/, ' ') : w.t }));
    if (!good.length) return null;
    const conf = good.reduce((a, w) => a + w.c * w.t.length, 0) / good.reduce((a, w) => a + w.t.length, 0);
    return { text: good.map(w => w.t).join(' '), conf, lost: ws.length - good.length };
  }

  // grab(i) draws look number i and gives back its pixels; n looks in all
  async function read({ n, grab, signal, onStep }) {
    await start(onStep);
    const segs = []; let prev = null, seen = [];
    for (let i = 0; i < n; i++) {
      if (signal?.aborted) throw { code: 'cancelled' };
      onStep?.(`Reading the words on screen. ${Math.round(i / n * 100)}% done.`);
      const { data, W, H } = await grab(i), cur = { ...masks(data, W * H), W, H };
      if (prev) {
        const found = [];
        for (const kind of ['light', 'dark']) {
          const a = prev[kind], b = cur[kind], m = new Uint8Array(W * H);
          for (let k = W; k < m.length - W; k++) if (a[k] && (b[k] || b[k - 1] || b[k + 1] || b[k - W] || b[k + W])) m[k] = 1;
          for (const bl of blocks(letters(m, prev.lum, W, H, kind === 'light'))) {
            const p = paint(bl, W);                  // the dark edge around light letters is the same caption again
            if (kind === 'light' || !found.some(f => Math.min(f.y1, p.y1) - Math.max(f.y0, p.y0) > (p.y1 - p.y0) * .4 && Math.min(f.x1, p.x1) > Math.max(f.x0, p.x0))) found.push(p);
          }
        }
        const now = [];
        for (const f of found.sort((a, b) => a.y - b.y)) {
          const same = seen.find(s => Math.abs(s.sig - f.sig) < s.sig * .06 && Math.abs(s.x0 - f.x0) < 12 && Math.abs(s.x1 - f.x1) < 12 && Math.abs(s.y0 - f.y0) < 12);
          const got = same ? same.got : await words(f.canvas);
          now.push({ ...f, canvas: null, got });
          if (!got || got.conf < 55 || norm(got.text).length < 2) continue;
          let s = segs.findLast(s => i - s.last <= 3 && (like(s.text, got.text) > .6 || norm(got.text).startsWith(norm(s.text)) || norm(s.text).startsWith(norm(got.text))));
          const v = got.conf * Math.sqrt(norm(got.text).length);
          if (s) { s.last = i; s.seen++; s.all.push(got); if (v > s.v) Object.assign(s, { v, text: got.text, conf: got.conf }); }
          else segs.push({ text: got.text, conf: got.conf, v, first: i, last: i, seen: 1, y: f.y, H, all: [got] });
        }
        seen = now;
      }
      prev = cur;
    }
    return segs;
  }
  // The same caption gets read several times over different footage, so let the readings vote word by word
  function vote(s) {
    if (s.all.length < 3) return s.text;
    const base = s.all.map(a => ({ a, v: s.all.reduce((t, b) => t + like(a.text, b.text) * b.conf, 0) })).sort((x, y) => y.v - x.v)[0].a.text.split(' ');
    const slots = base.map(() => ({})), gaps = Array.from({ length: base.length + 1 }, () => ({}));
    for (const { text, conf } of s.all) {
      const w = text.split(' '), A = base.length, B = w.length, d = Array.from({ length: A + 1 }, (_, i) => Array.from({ length: B + 1 }, (_, j) => i ? j ? 0 : i : j));
      const cost = (i, j) => { const k = like(base[i], w[j]); return k > .45 ? 1 - k : 1.4; };
      for (let i = 1; i <= A; i++) for (let j = 1; j <= B; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(i - 1, j - 1));
      for (let i = A, j = B; i || j;) {
        if (i && j && d[i][j] === d[i - 1][j - 1] + cost(i - 1, j - 1)) { i--; j--; slots[i][w[j]] = (slots[i][w[j]] || 0) + conf; }
        else if (i && d[i][j] === d[i - 1][j] + 1) { i--; slots[i][''] = (slots[i][''] || 0) + conf; }
        else { j--; gaps[i][w[j]] = (gaps[i][w[j]] || 0) + conf; }
      }
    }
    const all = s.all.reduce((t, a) => t + a.conf, 0), best = o => Object.entries(o).sort((x, y) => y[1] - x[1])[0], out = [];
    for (let i = 0; i <= base.length; i++) { const g = best(gaps[i]); if (g && g[1] > all * .5) out.push(g[0]); if (i < base.length) out.push(best(slots[i])[0]); }
    return out.filter(Boolean).join(' ');
  }
  // one tip: pieces of the same caption run on, and a new spot on screen or a finished sentence starts a new line
  function toText(segs, every = .4, n = 0) {
    const keep = [];
    for (const s of segs) {
      if (n > 8 && s.seen > n * .7 && s.text.split(' ').length < 3) continue;       // a name or counter that never leaves the screen
      const nt = norm(s.text), near = segs.filter(k => k !== s && Math.abs(k.first - s.first) < 6 && k.seen >= s.seen && norm(k.text).length > nt.length);
      if (s.seen < 2 ? s.conf < 88 || nt.length < 5 || near.some(k => nt.split(' ').every(w => norm(k.text).split(' ').some(x => like(x, w) > .7))) : s.conf < 62 || nt.length < 2) continue;
      const text = vote(s).replace(/^[^A-Za-z0-9$“"']+/, '').replace(/([A-Za-z])GTA\b/g, '$1 GTA');
      const mine = norm(text).split(' ');
      if (!text || keep.some(k => like(k.text, text) > .8 || mine.length > 2 && mine.filter(w => norm(k.text).split(' ').includes(w)).length > mine.length * .8)) continue;
      const pair = keep.find(k => Math.abs(k.first - s.first) <= 1 && Math.abs(k.last - s.last) <= 1 && s.y > k.y && s.y - k.y < s.H * .09);
      if (pair) { pair.text += ` ${text}`; pair.y = s.y; } else keep.push({ ...s, text });
    }
    let out = '', last = null;
    for (const s of keep) {
      const quick = k => (k.last - k.first + 2) * every < 2.3;
      const on = last && Math.abs(last.y - s.y) < s.H * .06 && quick(last) && quick(s) && !/[.!?:]$/.test(last.text) && s.first - last.last <= 3;
      out += (out ? on ? ' ' : '\n' : '') + s.text; last = s;
    }
    return out;
  }
  // a screenshot of a post: plain rows of text, minus the app's own bits
  const APP = /^(@|#)|^(reels?|follow(ing)?|reply|share|send|save|more|original audio|add a comment.*|view (all )?.*(comment|repl).*|liked by.*|see translation|edited.*|\d+ ?(s|m|h|d|w|sec|min|hours?|days?|weeks?)( ago)?|[\d.,]+ ?[km]?( (likes?|comments?|views?|shares?))?|\d{1,2}:\d\d)$/i;
  async function readPicture(canvas, onStep) {
    await start(onStep);
    onStep?.('Reading the words in your screenshot.');
    await worker.setParameters({ tessedit_pageseg_mode: '4' });
    try {
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false }), out = [];
      const lines = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).map(l => ({ t: l.words.filter(w => w.confidence >= 50 || w.confidence >= 25 && /^[A-Za-z0-9][A-Za-z0-9'’.,!?$%-]*$/.test(w.text)).map(w => w.text === '|' ? 'I' : w.text).filter(w => !/^#\w/.test(w)).join(' ').trim(), x: l.bbox.x0, x1: l.bbox.x1, y: l.bbox.y0, y1: l.bbox.y1, c: l.confidence }));
      const wide = Math.max(1, ...lines.map(l => l.x1));
      let last = null;
      for (const l of lines) {
        if (l.t.replace(/[^A-Za-z0-9]/g, '').length < 3 || l.c < 55 || APP.test(l.t) || (!/\s/.test(l.t) && /[._\d]/.test(l.t))) continue;
        const on = last && l.y - last.y1 < (l.y1 - l.y) * .75 && last.x1 > wide * .72 && !/^(\d+[.)]|[-•])/.test(l.t);
        if (on) out[out.length - 1] += ` ${l.t}`; else out.push(l.t);
        last = l;
      }
      return out.join('\n');
    } finally { await worker.setParameters({ tessedit_pageseg_mode: '6' }); }
  }
  return { read, readPicture, toText, start };
})();
