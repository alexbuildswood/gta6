// When the page runs on its own (GitHub Pages, Home Screen) instead of inside Claude, this stands in for
// Claude's storage: notes in localStorage, map pictures in IndexedDB. Everything stays on this device.
const LOCAL = window.claude?.use ? null : (() => {
  const KEY = 'gta6-notebook-v1', subs = [], urls = {};
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  let data = load();
  const snap = c => ({
    docs: Object.keys(data).filter(k => k.startsWith(c + '/')).sort().map(k => ({ id: k.slice(c.length + 1), exists: true, data: () => ({ ...data[k] }) })),
    metadata: { fromCache: false },
  });
  const fire = c => subs.filter(s => !c || s.c === c).forEach(s => s.f(snap(s.c)));
  const change = async (path, value) => {
    const next = { ...data }; if (value === undefined) delete next[path]; else next[path] = value;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { throw { code: 'quota_exceeded' }; }
    data = next; fire(path.split('/')[0]);
  };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const doc = path => ({
    id: path.split('/').pop(),
    set: v => change(path, JSON.parse(JSON.stringify(v))),
    update: v => data[path] ? change(path, { ...data[path], ...JSON.parse(JSON.stringify(v)) }) : Promise.reject({ code: 'invalid_argument' }),
    delete: () => change(path),
  });
  const db = { doc, collection: c => ({ doc: id => doc(`${c}/${id || newId()}`), onSnapshot: f => { subs.push({ c, f }); queueMicrotask(() => f(snap(c))); } }) };
  addEventListener('storage', e => { if (e.key === KEY) { data = load(); fire(); } });

  // pictures
  const idb = new Promise((ok, no) => {
    const r = indexedDB.open('gta6-notebook', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pics');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const pics = async (mode, fn) => { const t = (await idb).transaction('pics', mode), q = fn(t.objectStore('pics')); return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no({ code: 'quota_or_state' }); }); };
  const show = (id, buf) => { urls[id] = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })); };
  const putPic = async (id, buf) => { await pics('readwrite', s => s.put(buf, id)); show(id, buf); };
  const ready = pics('readonly', s => s.getAllKeys()).then(async ids => { for (const id of ids) show(id, await pics('readonly', s => s.get(id))); }).catch(() => {});
  const assets = ready.then(() => ({ upload: async blob => { const id = newId(); await putPic(id, await blob.arrayBuffer()); return { id }; } }));

  // Reading reels: the player's own Claude API key, typed in on this phone. It goes only to Anthropic,
  // is never part of a backup, and is never in this code.
  const CK = 'gta6-claude-key', MODEL = 'claude-sonnet-5-6';
  const key = { get: () => { try { return localStorage.getItem(CK) || ''; } catch { return ''; } }, set: v => v ? localStorage.setItem(CK, v) : localStorage.removeItem(CK) };
  const asB64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = () => no({ code: 'image_rejected' }); f.readAsDataURL(blob); });
  const ask = async (k, body, signal) => {
    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: MODEL, ...body }),
      });
    } catch (e) { throw { code: e?.name === 'AbortError' ? 'cancelled' : 'offline' }; }
    const got = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = String(got.error?.message || '');
      throw { code: /CORS/i.test(why) ? 'org_blocked' : /credit|billing/i.test(why) ? 'no_credit' : r.status === 401 || r.status === 403 ? 'bad_key' : r.status === 429 ? 'rate_limited' : r.status === 413 ? 'image_rejected' : 'upstream_error', message: why };
    }
    return got;
  };
  // the smallest question there is, to see that a key works and has credit before it's saved
  key.check = k => ask(k, { max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] });
  const sample = {
    limits: async () => ({ images: { maxCount: 12 } }),
    json: async (prompt, { images = [], signal } = {}) => {
      if (!key.get()) throw { code: 'no_key' };
      const content = [];
      for (const b of images) content.push({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await asB64(b) } });
      content.push({ type: 'text', text: prompt });
      const got = await ask(key.get(), { max_tokens: 8000, messages: [{ role: 'user', content }] }, signal);
      const text = (got.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      const from = text.search(/[[{]/), to = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
      try { return JSON.parse(text.slice(from, to + 1)); } catch { throw { code: 'invalid_json' }; }
    },
  };

  // backup: one file with the notes and the pictures
  const b64 = buf => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(new Blob([buf])); });
  const backup = async () => {
    const out = { app: 'gta6-notebook', version: 1, saved: new Date().toISOString(), data, pics: {} };
    for (const id of await pics('readonly', s => s.getAllKeys())) out.pics[id] = await b64(await pics('readonly', s => s.get(id)));
    return JSON.stringify(out);
  };
  const restore = async text => {
    const b = JSON.parse(text); if (b.app !== 'gta6-notebook' || !b.data) throw { code: 'file' };
    for (const id in b.pics || {}) await putPic(id, Uint8Array.from(atob(b.pics[id]), c => c.charCodeAt(0)).buffer);
    localStorage.setItem(KEY, JSON.stringify(b.data)); data = b.data; fire();
  };
  navigator.storage?.persist?.().catch(() => {});
  // An app left open in the background would keep running the old version, so look for a new one each time it comes back
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const had = !!navigator.serviceWorker.controller, busy = () => document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || ''); let fresh = false;
    const swap = () => { if (fresh && !busy()) { fresh = false; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = had; swap(); });
    document.addEventListener('close', () => setTimeout(swap, 400), true);
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(g => document.addEventListener('visibilitychange', () => { if (document.hidden) return; swap(); g.update().catch(() => {}); })).catch(() => {});
  }
  return { db, assets, sample, key, url: id => urls[id] || '', backup, restore, count: () => Object.keys(data).length };
})();
const useCap = name => Promise.resolve(LOCAL ? LOCAL[name] ?? null : window.claude.use(name));
