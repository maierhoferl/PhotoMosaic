// Keeps the session in IndexedDB, only while the switch in the panel is on.
// Pictures are stored as plain bytes, so what is in use never depends on a stored file that gets deleted.
// ponytail: one session per browser. With two tabs open the last change wins.
let db;
const done = r => new Promise((ok, fail) => { r.onsuccess = r.oncomplete = () => ok(r.result); r.onerror = r.onabort = () => fail(r.error); });
const open = () => db ??= (async () => {
  const r = indexedDB.open('PhotoMosaic', 1); // the origin is shared with other github.io projects
  r.onupgradeneeded = () => { r.result.createObjectStore('state'); r.result.createObjectStore('photos'); };
  return done(r);
})();
const begin = async mode => (await open()).transaction(['state', 'photos'], mode);

/** The stored state, or undefined. */
export const readState = async () => done((await begin('readonly')).objectStore('state').get('last'));
export const readStoredPhoto = async id => done((await begin('readonly')).objectStore('photos').get(id));

/** Stores state and exactly these photos ([{ id, name, blob }]), all or nothing. Only new photos are written. */
export async function writeSession(state, photos) {
  const known = new Set(await done((await begin('readonly')).objectStore('photos').getAllKeys())), added = [];
  for (const p of photos) if (!known.delete(p.id)) added.push([p.id, { name: p.name, bytes: await p.blob.arrayBuffer() }]);
  const tx = await begin('readwrite'), store = tx.objectStore('photos'), end = done(tx);
  for (const id of known) store.delete(id);
  for (const [id, p] of added) store.put(p, id);
  tx.objectStore('state').put(state, 'last');
  return end;
}

export async function forgetSession() {
  const tx = await begin('readwrite');
  tx.objectStore('state').clear(); tx.objectStore('photos').clear();
  return done(tx);
}
