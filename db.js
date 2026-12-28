// Saves games and users to Supabase when SUPABASE_URL and SUPABASE_KEY are set, otherwise to local files.
const fs = require('fs'), path = require('path');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), KEY = process.env.SUPABASE_KEY || '';
const on = !!(URL_ && KEY), file = n => path.join(process.env.DATA_DIR || __dirname, n + '.json');
const saved = new Map(); // row key -> JSON already stored in Supabase
let queue = Promise.resolve();

async function rest(query, method, body) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' };
  if (KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + KEY; // older service_role keys
  const r = await fetch(URL_ + '/rest/v1/dd_store' + query, { method, headers, body, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error('Supabase ' + r.status + ': ' + await r.text());
  return method === 'GET' ? r.json() : null;
}
exports.load = async (name, into) => {
  if (!on) { try { Object.assign(into, JSON.parse(fs.readFileSync(file(name)))); } catch (e) {} return; }
  for (let offset = 0; ;) {
    const rows = await rest(`?key=like.${name}:*&order=key&limit=100&offset=${offset}`, 'GET');
    if (!rows.length) return;
    rows.forEach(r => { into[r.key.slice(name.length + 1)] = r.value; saved.set(r.key, JSON.stringify(r.value)); });
    offset += rows.length;
  }
};
exports.save = (name, all) => {
  if (!on) return fs.writeFileSync(file(name), JSON.stringify(all));
  queue = queue.then(async () => {
    for (const [id, v] of Object.entries(all)) {
      const key = name + ':' + id, json = JSON.stringify(v);
      if (saved.get(key) === json) continue;
      await rest('?on_conflict=key', 'POST', JSON.stringify({ key, value: JSON.parse(json) }));
      saved.set(key, json);
    }
    for (const key of [...saved.keys()]) {
      if (!key.startsWith(name + ':') || Object.hasOwn(all, key.slice(name.length + 1))) continue;
      await rest('?key=eq.' + encodeURIComponent(key), 'DELETE');
      saved.delete(key);
    }
  }).catch(e => console.error('Save failed, will retry on the next change.', e.message));
};
