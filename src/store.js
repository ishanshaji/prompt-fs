'use strict';
// Saved session for the side panel: the linked folder's handle, what was last
// shared, and undo history. Kept in IndexedDB on the extension's own origin,
// so chat sites can never read it.
(() => {
  const promptFs = globalThis.promptFs = globalThis.promptFs || {};
  if (promptFs.store) return; // Tests provide their own.
  let dbPromise = null;
  const open = () => dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('prompt-fs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode), request = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = tx.onabort = () => reject(tx.error || request?.error);
    });
  };
  promptFs.store = {
    get: key => run('readonly', s => s.get(key)),
    set: (key, value) => run('readwrite', s => s.put(value, key)),
    delete: key => run('readwrite', s => s.delete(key))
  };
})();
