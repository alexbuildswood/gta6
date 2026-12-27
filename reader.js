// Reads the words shown in a video or screenshot on the phone itself: no account, nothing sent anywhere.
// Two small open-source models do it (PaddleOCR): one finds lines of text in a picture, one reads a line.
const Reader = (() => {
  const LIB = 'ocr/';
  let find = null, scan = null, table = null, dict = null, common = new Set(); const extra = new Set();
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no({ code: 'offline' }); document.head.append(s); });
  const get = async (u, how) => { let r; try { r = await fetch(LIB + u); if (!r.ok) throw 0; return await r[how](); } catch { throw { code: 'offline' }; } };
  async function start(onStep) {
    if (find && scan) return;
    onStep?.('Getting the text reader ready. The first time takes a little longer.');
    if (!dict) {                                      // everyday words first, a blank line, then the rarer ones
      const [a, b = ''] = (await get('words.txt', 'text')).split('\n\n');
      common = new Set(a.split('\n')); dict = new Set([...common, ...b.split('\n')]);
    }
    if (!table) table = (await get('m/letters.txt', 'text')).split('\n');
    if (!window.ort) await load(`${LIB}ort.wasm.min.js`);
    const [a, b] = await Promise.all(['m/find.onnx', 'm/read.onnx'].map(u => get(u, 'arrayBuffer')));
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL(LIB, document.baseURI).href;
    try { find = await ort.InferenceSession.create(a, { executionProviders: ['wasm'] }); scan = await ort.InferenceSession.create(b, { executionProviders: ['wasm'] }); }
    catch (e) { find = scan = null; throw { code: 'reader', why: String(e?.message || e) }; }
  }

  // ---------- finding and reading lines ----------
  const board = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [fc, fg] = board(32, 32), [rc, rg] = board(32, 48);
  // every line of text inside a box of the picture, in the picture's own pixels
  async function boxes(src, bx, by, bw, bh, most) {
    const k = Math.min(1.5, most / Math.max(bw, bh)), W = Math.max(32, Math.round(bw * k / 32) * 32), H = Math.max(32, Math.round(bh * k / 32) * 32), n = W * H;
    fc.width = W; fc.height = H; fg.imageSmoothingQuality = 'high'; fg.drawImage(src, bx, by, bw, bh, 0, 0, W, H);
    const d = fg.getImageData(0, 0, W, H).data, x = new Float32Array(n * 3);
    for (let i = 0, p = 0; i < n; i++, p += 4) { x[i] = (d[p] / 255 - .485) / .229; x[n + i] = (d[p + 1] / 255 - .456) / .224; x[2 * n + i] = (d[p + 2] / 255 - .406) / .225; }
    const out = await find.run({ [find.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), m = out[find.outputNames[0]].data;
    const seen = new Uint8Array(n), stack = new Int32Array(n), res = [];
    for (let s = 0; s < n; s++) {
      if (seen[s] || m[s] <= .3) continue;
      let top = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, a = 0, sum = 0; stack[top++] = s; seen[s] = 1;
      while (top) {
        const q = stack[--top], X = q % W, Y = (q / W) | 0; a++; sum += m[q];
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = X + dx, v = Y + dy, z = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !seen[z] && m[z] > .3) { seen[z] = 1; stack[top++] = z; } }
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 5 || h < 4 || sum / a < .5) continue;
      const e = a * 1.6 / (2 * (w + h)), X0 = Math.max(0, x0 - e), Y0 = Math.max(0, y0 - e);
      res.push({ x0: bx + X0 * bw / W, y0: by + Y0 * bh / H, x1: bx + Math.min(W, x1 + 1 + e) * bw / W, y1: by + Math.min(H, y1 + 1 + e) * bh / H });
    }
    return res;
  }
  async function line(src, b) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0, w1 = Math.max(16, Math.min(2400, Math.ceil(48 * w / h))), W = Math.max(160, Math.ceil(w1 / 32) * 32), n = W * 48;
    rc.width = w1; rc.height = 48; rg.imageSmoothingQuality = 'high'; rg.drawImage(src, b.x0, b.y0, w, h, 0, 0, w1, 48);
    const d = rg.getImageData(0, 0, w1, 48).data, x = new Float32Array(n * 3);
    for (let y = 0, p = 0; y < 48; y++) for (let u = 0; u < w1; u++, p += 4) { const i = y * W + u; x[i] = d[p + 2] / 127.5 - 1; x[n + i] = d[p + 1] / 127.5 - 1; x[2 * n + i] = d[p] / 127.5 - 1; }
    const out = await scan.run({ [scan.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 48, W]) }), o = out[scan.outputNames[0]], [, T, C] = o.dims, q = o.data;
    let text = '', sum = 0, cnt = 0, was = 0;
    for (let t = 0; t < T; t++) { let best = 0, top = -1; for (let c = 0, i = t * C; c < C; c++, i++) if (q[i] > top) { top = q[i]; best = c; } if (best && best !== was) { text += table[best]; sum += top; cnt++; } was = best; }
    return { ...b, h, text: text.replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim(), conf: cnt ? sum / cnt * 100 : 0 };
  }

  // ---------- is it really a word? ----------
  const bare = w => w.toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/g, '');
  const one = b => /^gta\d?$/.test(b) || /^\$?\d[\d,.]*(k|m|x|%|st|nd|rd|th|s)?$/.test(b) || b === 'a' || b === 'i' || b.length > 1 && (dict.has(b) || extra.has(b)) || b.endsWith("'s") && dict.has(b.slice(0, -2));
  const real = w => { const b = bare(w); return !!b && (one(b) || /[-/&+]/.test(b) && b.split(/[-/&+]/).every(p => !p || one(p))); };
  const cased = (w, f) => /^[^a-z]*[A-Z][^a-z]*[A-Z][^a-z]*$/.test(w) ? f.toUpperCase() : /^[A-Z]/.test(w) ? f[0].toUpperCase() + f.slice(1) : f;
  const SWAP = [['0', 'o'], ['1', 'l'], ['1', 'i'], ['5', 's'], ['rn', 'm'], ['vv', 'w']];
  // words that ran together ("identifyyou"), and the odd letter read as a number
  const mend = text => text.split(/\s+/).filter(Boolean).flatMap(w => {
    if (real(w)) return [w];
    const a = bare(w), i = w.toLowerCase().indexOf(a), pre = w.slice(0, i), post = w.slice(i + a.length), mid = w.slice(i, i + a.length);
    const fix = SWAP.map(([x, y]) => a.replaceAll(x, y)).find(x => x !== a && one(x)); if (fix) return [pre + cased(mid, fix) + post];
    const m = mid.match(/^([A-Za-z']+[.,!?])([A-Za-z']+)$/); if (m && real(m[1]) && real(m[2])) return [pre + m[1], m[2] + post];
    if (a.length > 3 && /^[a-z']+$/.test(a)) {
      const ok = p => p.length > 2 ? common.has(p) || extra.has(p) : /^(a|i|to|of|in|on|at|it|is|go|do|up|by|if|or|my|me|we|he|no|so|as|an|be)$/.test(p);
      const cut = (s, n) => { if (ok(s)) return [s]; if (n) for (let k = s.length - 1; k > 0; k--) if (ok(s.slice(0, k))) { const r = cut(s.slice(k), n - 1); if (r) return [s.slice(0, k), ...r]; } return null; };
      const p = cut(a, 3); if (p) { let k = 0; const o = p.map(x => mid.slice(k, k += x.length)); o[0] = pre + o[0]; o[o.length - 1] += post; return o; }
    }
    return [w];
  });
  // a line worth keeping is mostly real words; stray misreads inside it go
  const score = text => { const w = text.split(/\s+/).filter(Boolean), n = w.reduce((t, x) => t + Math.max(1, bare(x).length), 0); return n ? w.filter(real).reduce((t, x) => t + bare(x).length, 0) / n : 0; };
  function clean(text) {
    const w = mend(text.replace(/[|_~=<>{}\\[\]«»®©°•]+/g, ' ')), t = w.filter(x => real(x) || bare(x).length > 2 && !/^[^aeiouy\d]+$/.test(bare(x))).join(' ');
    return score(w.join(' ')) < .65 ? '' : t.replace(/\s+([.,!?])/g, '$1').replace(/^[^A-Za-z0-9$"'(]+/, '').trim();
  }
  // the phone's clock, a player's timer: out, unless the tip itself is about a time ("before 4:00")
  const TIME = /(\b(?:at|until|till|before|after|by|between|from|to|and|around|past)\s+)?\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\b\.?)?(?:\s*\/\s*\d{1,2}:\d{2})?/gi;
  const noTimes = t => t.replace(TIME, (m, lead) => lead ? m : ' ').replace(/\s+/g, ' ').trim();


  // ---------- what belongs to the phone or the app, not the tip ----------
  const APP = /^(@|#)|^\S*(gta|\w)[._]\w+\S*$|^(reels?|for you|follow(ing)?|friends|reply|share|send|save|more|see (more|less|translation)|original (audio|sound).*|add (a )?comment.*|view (all )?.*(comment|repl).*|liked by.*|edited.*|suggested( for you)?|sponsored|\d+ ?(s|m|h|d|w|sec|min|hours?|days?|weeks?)( ago)?|[\d.,]+ ?[km]?( (likes?|comments?|views?|shares?|plays?))?|\d{1,2}:\d\d|\d{1,3} ?%)$/i;
  const CHAT = /^(thanks?( you)?( (so much )?for watching)?|(please )?(like|follow|subscribe|share|comment)\b.*\b(more|follow|subscribe|share|below|channel|page|part \d+)|follow( me| us)?|subscribe|(please )?(follow|subscribe|like and|comment)( (me|us|along|my page|and \w+|\w+ and \w+))* (for|to get|to see|below)\b.*|save this( (video|reel|post))?( for later)?|link in bio.*|(wait|watch) (for|till|until) (it|the end)|part \d+)[.!]*$/i;
  function mine(lines, W, H) {
    const tall = H / W > 1.95, cy = l => (l.y0 + l.y1) / 2;
    let out = lines.filter(l => l.conf >= 60 && /[A-Za-z0-9]/.test(l.text) && !(tall && (cy(l) < H * .075 || cy(l) > H * .93 || l.x0 > W * .84)) && !(l.x0 > W * .74 && /^[\d.,]+ ?[km]?$/i.test(l.text)));
    // the poster's name sits beside a Follow button, and their own caption under it. A closed one is cut short, so only an opened one counts.
    const f = tall && out.find(l => /(^|\s|\W)follow(ing)?$/i.test(l.text) && l.text.split(' ').length < 5 && cy(l) > H * .3);
    if (f) {
      const under = out.filter(l => cy(l) > cy(f) + f.h * .6), open = under.filter(l => !APP.test(l.text)).map(l => l.text).join(' ');
      out = out.filter(l => cy(l) < cy(f) - f.h * .6).concat(open.split(' ').length >= 14 && !/(\.\.\.|…) ?more$/i.test(open) ? under.map(l => ({ ...l, post: true })) : []);
    } else if (tall) out = out.filter(l => cy(l) < H * .84);
    return out.map(l => ({ ...l, text: l.text.split(' ').filter(w => !/^[#@]\w/.test(w)).join(' ') })).filter(l => l.text && !APP.test(l.text));
  }
  const NUM = /^(\d{1,2}[.):]|[-•*–])\s?(?=\D)/;
  // lines that sit together are one caption; a numbered line starts its own
  function blocks(lines) {
    const rows = [];                                   // pieces of the same row first, left to right
    for (const l of [...lines].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
      const r = rows.find(r => Math.abs((r.y0 + r.y1) / 2 - (l.y0 + l.y1) / 2) < Math.min(r.h, l.h) * .5 && Math.min(Math.abs(l.x0 - r.x1), Math.abs(r.x0 - l.x1)) < r.h * 2.5 && l.h < r.h * 1.7 && l.h > r.h * .55);
      if (r) { r.parts.push(l); r.x0 = Math.min(r.x0, l.x0); r.x1 = Math.max(r.x1, l.x1); r.y0 = Math.min(r.y0, l.y0); r.y1 = Math.max(r.y1, l.y1); } else rows.push({ ...l, parts: [l] });
    }
    const out = [];
    for (const r of rows) {
      r.parts.sort((a, b) => a.x0 - b.x0); const n = r.parts.reduce((t, p) => t + p.text.length, 0);
      r.text = r.parts.map(p => p.text).join(' '); r.conf = r.parts.reduce((t, p) => t + p.conf * p.text.length, 0) / n;
      const b = !NUM.test(r.text) && out.find(b => r.y0 - b.y1 < b.h * .8 && r.y0 > b.y0 && r.h < b.h * 1.45 && r.h > b.h * .65 && r.x0 < b.x1 && r.x1 > b.x0 && !!b.post === !!r.post && !(b.rows > 1 && /[.!?]$/.test(b.text) && r.y0 - b.y1 > b.gap + b.h * .35));
      if (b) { b.gap = Math.max(b.gap ?? -9, r.y0 - b.y1); b.conf = (b.conf * b.text.length + r.conf * n) / (b.text.length + n); b.text += ` ${r.text}`; b.y1 = r.y1; b.x0 = Math.min(b.x0, r.x0); b.x1 = Math.max(b.x1, r.x1); b.rows++; } else out.push({ ...r, rows: 1, gap: -9 });
    }
    return out.map(b => ({ ...b, parts: null, text: mend(b.text).join(' ') })).map(b => ({ ...b, v: b.text.split(' ').filter(real).reduce((t, w) => t + bare(w).length, 0) * b.conf }));
  }
  const norm = s => s.toLowerCase().replace(/[^a-z0-9$ ]/g, '').replace(/\s+/g, ' ').trim();
  function like(a, b) {                              // 0 to 1, by letters
    a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return 1 - p[b.length] / Math.max(a.length, b.length);
  }

  const inside = (a, b) => { a = norm(a).split(' '); b = norm(b).split(' '); const n = t => t.join('').length; return n(a.filter(x => b.some(y => x === y || x.length > 3 && (like(x, y) > .75 || y.includes(x)) || x.length > 1 && y.length > x.length + 1 && (y.startsWith(x) || y.endsWith(x))))) >= n(a) * .72; };
  // draw(t) puts the moment t on a canvas and returns it. dur is the video's length in seconds.
  async function read({ dur, draw, signal, onStep }) {
    await start(onStep);
    const step = Math.max(.45, dur / 170), n = Math.max(3, Math.ceil(dur / step)), looks = []; let floor = 0;
    const say = p => onStep?.(`Reading the words on screen. ${Math.min(99, Math.round(p * 100))}% done.`);
    const look = async (t, box, full) => {
      if (signal?.aborted) throw { code: 'cancelled' };
      const c = await draw(t), W = c.width, H = c.height, tall = H / W > 1.95, lines = [];
      const [x, y, w, h] = box ? [0, Math.max(0, box[0]), W, Math.min(H, box[1]) - Math.max(0, box[0])] : tall ? [0, H * .07, W, (full || !floor ? H * .94 : floor) - H * .07] : [0, 0, W, H];
      for (const b of await boxes(c, x, y, w, h, 960 * (box ? w / Math.max(W, H) * Math.max(1, h / w) : 1))) if (b.y1 - b.y0 > H * .009 && !(tall && (b.x0 > W * .84 || b.x0 > W * .74 && b.x1 - b.x0 < W * .14))) lines.push(await line(c, b));
      const o = { t, W, H, b: blocks(mine(lines, W, H)) };
      if (full && tall) { const f = lines.find(l => /(^|\s|\W)follow(ing)?$/i.test(l.text) && l.y0 > H * .3); floor = o.b.some(b => b.post) ? 0 : f ? f.y0 - f.h * .3 : H * .84; }
      return o;
    };
    for (let i = 0; i < n; i++) { say(i / n * .6); looks.push(await look((i + .5) / n * dur, null, i % 6 === 0)); }
    // quick captions change between looks, so go back and look closer wherever one changed
    const same = (a, b) => { a = a.filter(x => x.v > 400); b = b.filter(x => x.v > 400); return a.every(x => b.some(y => like(x.text, y.text) > .8 || inside(x.text, y.text))) || b.every(x => a.some(y => like(x.text, y.text) > .8 || inside(x.text, y.text))) && b.length > 0; }, more = [];
    const closer = async (a, b, d) => {
      if (b.t - a.t < .2 || d > 2 || same(a.b, b.b)) return;
      const all = [...a.b, ...b.b].filter(x => !x.post); if (!all.length) return;
      const m = await look((a.t + b.t) / 2, [Math.min(...all.map(x => x.y0 - x.h * 1.5)), Math.max(...all.map(x => x.y1 + x.h * 1.5))]); more.push(m);
      await closer(a, m, d + 1); await closer(m, b, d + 1);
    };
    for (let i = 1; i < n; i++) { say(.6 + i / n * .25); await closer(looks[i - 1], looks[i], 1); }
    // the same caption over several looks is one piece
    const segs = [];
    for (const o of [...looks, ...more].sort((a, b) => a.t - b.t)) for (const b of o.b) {
      if (norm(b.text).length < 1) continue;
      const pre = (a, c) => (a = norm(a), c = norm(c), a && c.startsWith(a + ' '));
      const s = segs.findLast(s => o.t - s.last < step * 2.2 && Math.abs(s.y - (b.y0 + b.y1) / 2) < o.H * (b.post ? .5 : .09) && (like(s.text, b.text) > .6 || pre(s.text, b.text) || pre(b.text, s.text) || inside(b.v < s.v ? b.text : s.text, b.v < s.v ? s.text : b.text)));
      const got = { text: b.text, conf: b.conf, v: b.v }, y = (b.y0 + b.y1) / 2, x = (b.x0 + b.x1) / 2;
      if (s) { s.moved += Math.hypot(y - s.y, (x - s.x) * .7) > o.H * .02 && like(s.text, b.text) > .85 ? 1 : 0; s.last = o.t; s.y = y; s.x = x; s.top = Math.min(s.top, b.y0 - b.h); s.end = Math.max(s.end, b.y1 + b.h); s.seen++; s.all.push(got); if (b.v > s.v) Object.assign(s, { v: b.v, text: b.text, conf: b.conf, h: b.h, rows: b.rows }); }
      else segs.push({ ...got, first: o.t, last: o.t, seen: 1, moved: 0, y, x, y0: b.y0, top: b.y0 - b.h, end: b.y1 + b.h, h: b.h, rows: b.rows, post: b.post, H: o.H, W: o.W, all: [got] });
    }
    // Readings that disagree: lay several moments of the caption over each other. The footage moves and drops out, the words stay.
    const shaky = segs.filter(s => !s.post && s.seen > 2 && s.v > 500 && s.all.filter(a => like(a.text, s.text) > .97).length < s.seen * .75);
    for (const [k, s] of shaky.entries()) {
      say(.85 + k / shaky.length * .15);
      const y = Math.max(0, Math.round(s.top - s.h * .8)), h = Math.min(s.H, Math.round(s.end + s.h * .8)) - y, layers = [board(s.W, h), board(s.W, h)], m = 6;
      for (let i = 0; i < m; i++) { if (signal?.aborted) throw { code: 'cancelled' }; const c = await draw(s.first + (s.last - s.first) * (i + .5) / m); layers.forEach(([, g], j) => { g.globalCompositeOperation = !i ? 'source-over' : j ? 'lighten' : 'darken'; g.drawImage(c, 0, y, s.W, h, 0, 0, s.W, h); }); }
      let top = null;
      for (const [c] of layers) {
        const l = []; for (const b of await boxes(c, 0, 0, s.W, h, 960 * Math.max(s.W, h) / Math.max(s.W, s.H))) if (b.y1 - b.y0 > s.H * .009 && !(s.H / s.W > 1.95 && b.x0 > s.W * .78)) l.push(await line(c, b));
        for (const b of blocks(l.filter(l => l.conf >= 60).map(l => ({ ...l, y0: l.y0 + y, y1: l.y1 + y })))) if (Math.abs((b.y0 + b.y1) / 2 - s.y) < s.H * .06 && (!top || b.v > top.v)) top = b;
      }
      if (top && top.v > s.v * .93 && (inside(s.text, top.text) || like(s.text, top.text) > .6)) Object.assign(s, { sure: top.text, text: top.text, conf: top.conf, v: Math.max(s.v, top.v), rows: top.rows });
    }
    return Object.assign(segs, { dur, step });
  }
  // The same caption gets read several times over different footage, so let the readings vote word by word
  function vote(s) {
    if (s.sure) return s.sure;
    const top = Math.max(...s.all.map(a => a.v)), voters = s.all.filter(a => a.v >= top * .8);   // half-hidden readings don't get a say
    if (voters.length < 3) return s.text;                // too few to vote: the fullest one wins
    const base = voters.map(a => ({ a, v: voters.reduce((t, b) => t + like(a.text, b.text) * b.conf, 0) })).sort((x, y) => y.v - x.v)[0].a.text.split(' ');
    const slots = base.map(() => ({})), gaps = Array.from({ length: base.length + 1 }, () => ({}));
    for (const { text, conf } of voters) {
      const w = text.split(' '), A = base.length, B = w.length, d = Array.from({ length: A + 1 }, (_, i) => Array.from({ length: B + 1 }, (_, j) => i ? j ? 0 : i : j));
      const cost = (i, j) => { const k = like(base[i], w[j]); return k > .45 ? 1 - k : 1.4; };
      for (let i = 1; i <= A; i++) for (let j = 1; j <= B; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(i - 1, j - 1));
      for (let i = A, j = B; i || j;) {
        if (i && j && d[i][j] === d[i - 1][j - 1] + cost(i - 1, j - 1)) { i--; j--; slots[i][w[j]] = (slots[i][w[j]] || 0) + conf; }
        else if (i && d[i][j] === d[i - 1][j] + 1) { i--; slots[i][''] = (slots[i][''] || 0) + conf * .6; }
        else { j--; gaps[i][w[j]] = (gaps[i][w[j]] || 0) + conf; }
      }
    }
    const all = voters.reduce((t, a) => t + a.conf, 0), best = o => Object.entries(o).sort((x, y) => y[1] - x[1])[0], out = [];
    const whole = o => { const [w, n] = best(o), b = bare(w); return b ? Object.entries(o).filter(([x, k]) => k >= n * .2 && real(x) && bare(x).length > b.length && bare(x).length < b.length + 3 && (bare(x).endsWith(b) || bare(x).startsWith(b) && !real(w))).sort((x, y) => y[1] - x[1])[0]?.[0] || w : w; };
    for (let i = 0; i <= base.length; i++) { const g = best(gaps[i]); if (g && g[1] > all * .5) out.push(g[0]); if (i < base.length) out.push(whole(slots[i])); }
    return out.filter(Boolean).join(' ');
  }
  const GO = /^(go|then|next|now|once|when|if|after|before|first|second|third|finally|last|also|take|grab|get|use|make|buy|sell|steal|rob|head|drive|find|look|just|do|don['’]?t|this|there|step|number|you|the|your|and then|wait|hide|swap|switch|open|leave|press|hold|call|save|scan|follow|start|keep|stay|run|shoot|pick|put|turn|try|works?|break|be|blow|climb|jump|walk|enter|exit|check|come|talk|meet|search|collect|sneak|avoid|watch|remember|never|always|it|they|he|she|we|step|equip|craft|dive|fly|land|park|lose|kill|pay|spend|save|unlock|complete|finish|return|visit|bring|change|listen|ask|tell|set|add|equip|select|choose|tap)\b/i;
  const DO = /^(then|next|after that|and then|once|finally|instead|go|take|grab|get|use|make|buy|sell|steal|rob|head|drive|find|do|don'?t|wait|hide|swap|switch|open|leave|press|hold|call|save|scan|start|keep|stay|run|shoot|pick|put|turn|break|blow|climb|jump|walk|enter|exit|check|talk|meet|search|collect|sneak|avoid|watch|remember|never|always|equip|craft|dive|fly|land|park|wear|disable|hack|tie|bring|craft|return|visit|unlock|kill|pay)\b/i;
  // one tip: pieces of the same caption run on, and a new spot on screen or a new step starts a new line
  function toPoints(segs) {
    const { dur = 1, step = .5 } = segs, long = s => s.last - s.first + step, words = s => norm(s.text).split(' ').filter(Boolean);
    // the size most of the words are in is the caption's; much smaller print is the game's own
    const sized = segs.filter(s => !s.post).map(s => [s.h, s.v * Math.min(8, s.seen)]).sort((a, b) => a[0] - b[0]), half = sized.reduce((t, x) => t + x[1], 0) / 2; let run = 0; const main = (sized.find(x => (run += x[1]) >= half) || [0])[0];
    let keep = [];
    for (const s of segs) {
      const w = words(s), rest = segs.filter(k => k !== s && !k.post && k.h > s.h * .6);
      if (!w.length || s.conf < (s.seen < 2 ? 92 : 84)) continue;
      if (!s.post && s.h < main * .6 && s.rows < 3) continue;
      if (!s.post && s.seen > 2 && s.moved > s.seen * .5) continue;                                   // a sign in the game slides by
      if (long(s) > dur * .7 && dur > 6 && (w.length < 3 || w.length < 10 && !NUM.test(s.text) && rest.filter(k => words(k).length > 2 && long(k) < dur * .5).length > 2)) continue;   // a watermark or title that never leaves
      // a half-hidden reading of a caption that was read in full right beside it
      if (segs.some(k => k !== s && k.v > s.v * 1.15 && k.seen >= Math.min(2, s.seen) && Math.abs(k.y - s.y) < s.H * .09 && (s.first >= k.first && s.last <= k.last && (inside(s.text, k.text) || Math.abs(k.y - s.y) < s.h * .8 || s.seen < 2 && !(s.conf > 95 && w.every(real) && w.join('').length > 2)) || k.first - s.last < step * 1.5 && s.first - k.last < step * 1.5 && (inside(s.text, k.text) || s.seen < 2 && w.some(x => x.length > 3 && words(k).some(y => y.startsWith(x))))))) continue;
      const text = vote(s), m = norm(text).split(' ');
      if (!text || m.length > 1 && keep.some(k => like(k.text, text) > .8 && (m.length > 2 || s.first - k.last < 2) || m.length > 3 && m.filter(x => norm(k.text).split(' ').includes(x)).length > m.length * .8 && Math.abs(k.first - s.first) < 6)) continue;
      const pair = !NUM.test(text) && keep.find(k => !k.post && !s.post && (Math.abs(k.first - s.first) <= step && Math.abs(k.last - s.last) <= step || !k.sure && s.first >= k.first - .1 && s.last <= k.last + .1) && s.y0 > k.y && s.y - k.y < s.H * .1 && s.h < k.h * 1.4 && s.h > k.h * .7);
      if (pair) { pair.text += ` ${text}`; pair.y = s.y; } else keep.push({ ...s, text });
    }
    const mixed = keep.some(s => /^[a-z]/.test(s.text)), fresh = t => { const w = t.split(' '); return /^[A-Z][a-z]*\b/.test(t) && !/^I\b/.test(t) && !extra.has(bare(w[0])) && (w.length > 1 ? w.slice(1).filter(x => /^[^A-Za-z]*[a-z]/.test(x)).length >= (w.length - 1) / 2 : mixed); }, points = []; let last = null;     // some captions start small: then a capital means a new sentence
    for (const s of keep) {
      let text = clean(noTimes(s.text)); if (!text || CHAT.test(text) || !/[a-z]{2}/i.test(text)) continue;
      const cur = points.at(-1) || '', quick = k => k.last - k.first < 2.2 && !k.post;
      const small = /^(and|or|but|so|because|to|the|a|an|of|for|with|in|on|at|from|by|that|which|where|while|until|till|than|as|into|onto|over|it's|is|are)$/i;
      const on = last && !NUM.test(text) && Math.abs(last.y - s.y) < s.H * .07 && quick(last) && quick(s) && !/[.!?:]$/.test(cur) && s.first - last.last <= Math.max(.8, step * 1.6)
        && !(fresh(text) && !small.test(cur.split(' ').at(-1)))
        && !(cur.split(' ').length >= 4 && (mixed ? cur.split(' ').length >= 8 ? DO : /^(then|next|after that|and then|once|finally)\b/i : GO).test(text) && !small.test(cur.split(' ').at(-1)) && (mixed || !small.test(text.split(' ')[0]))) && (cur.split(' ').length < 26 || small.test(cur.split(' ').at(-1)) && cur.split(' ').length < 34);
      if (on) points[points.length - 1] = `${cur.replace(/[!,;:]$/, '')} ${text}`; else points.push(...(s.post || s.rows > 2 ? text.split(/(?<=[a-z0-9)]{2}[.!?])\s+(?=[A-Z0-9])/) : [text]));
      last = s;
    }
    return sound(points.filter(p => !CHAT.test(p)).map(p => /[a-z]/.test(p) ? p[0].toUpperCase() + p.slice(1) : p));
  }
  // better no tip than a wrong one: what's left has to be real words
  const sound = p => { p = p.filter(x => x.split(/\s+/).filter(real).length > 1 || bare(x).length > 5 && real(x)); const all = p.join(' '); return all.split(/\s+/).filter(real).length >= 3 && score(all) >= .8 ? p : []; };

  // a screenshot of a post, or of one moment in a video
  async function readPicture(canvas, onStep) {
    await start(onStep);
    onStep?.('Reading the words in your screenshot.');
    const W = canvas.width, H = canvas.height, lines = [];
    for (const b of await boxes(canvas, 0, 0, W, H, 1600)) lines.push(await line(canvas, b));
    const b = blocks(mine(lines, W, H)), half = [...b].sort((x, y) => x.h - y.h); let run = 0; const sum = b.reduce((t, x) => t + x.v, 0) / 2, main = (half.find(x => (run += x.v) >= sum) || { h: 0 }).h;
    return sound(b.filter(x => x.conf > 70 && (x.h > main * .6 || x.rows > 2)).map(x => clean(noTimes(x.text))).filter(t => t && !CHAT.test(t)));
  }
  return { read, readPicture, toPoints, noTimes, know: list => list.forEach(t => t.toLowerCase().replace(/’/g, "'").split(/\s+/).forEach(w => extra.add(bare(w)))) };
})();
