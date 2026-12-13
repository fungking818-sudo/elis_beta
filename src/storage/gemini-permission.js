// @ts-check

// Stores only the requirement to explicitly enable Google AI again.
export const GEMINI_PERMISSION_DB_NAME = 'elis-google-ai-permission';
const STORE = 'permission';
const KEY = 'reenable';

export function createGeminiPermissionStore({
  indexedDB = globalThis.indexedDB,
  dbName = GEMINI_PERMISSION_DB_NAME,
} = {}) {
  /** @returns {Promise<IDBDatabase>} */
  function connect() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      let blocked = false;
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE);
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Google AI permission storage is blocked'));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(request.result);
      };
    });
  }

  /**
   * @param {IDBTransactionMode} mode
   * @param {(store: IDBObjectStore) => IDBRequest} run
   */
  async function transact(mode, run) {
    const db = await connect();
    try {
      return await new Promise((resolve, reject) => {
        const options = mode === 'readwrite' ? { durability: /** @type {const} */ ('strict') } : undefined;
        const tx = db.transaction(STORE, mode, options);
        const request = run(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error ?? new Error('Google AI permission storage transaction aborted'));
      });
    } finally {
      db.close();
    }
  }

  return {
    async needsEnable() {
      return await transact('readonly', store => store.get(KEY)) === true;
    },
    async markRevoked() {
      await transact('readwrite', store => store.put(true, KEY));
    },
    async clear() {
      await transact('readwrite', store => store.delete(KEY));
    },
  };
}
