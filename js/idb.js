/** IndexedDB에 사용자가 불러온 배경음악/축하 음원 파일을 저장 */
const DB = 'rummikub-media';
const STORE = 'files';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
  });
}

export const media = {
  async get(key) { try { return await tx('readonly', (s) => s.get(key)); } catch { return null; } },
  async put(key, file) {
    const rec = { blob: file, name: file.name, type: file.type, savedAt: Date.now() };
    await tx('readwrite', (s) => s.put(rec, key));
    return rec;
  },
  async remove(key) { try { await tx('readwrite', (s) => s.delete(key)); } catch { /* noop */ } },
};
