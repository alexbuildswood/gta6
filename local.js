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
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  return { db, assets, url: id => urls[id] || '', backup, restore, count: () => Object.keys(data).length };
})();
const useCap = name => Promise.resolve(LOCAL ? LOCAL[name] ?? null : window.claude.use(name));
