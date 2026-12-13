// @ts-check

import { isValidDateKey } from '../study/review.js';
import { aggregateViewlogDay, mergeViewlogDayBatch } from '../study/viewlog.js';

/**
 * Dedicated IndexedDB storage for Viewlog (`elis-viewlog`, store `days`).
 * Strictly isolated from `elis-study` (video library, translations, review, notes).
 */

export const VIEWLOG_DB_NAME = 'elis-viewlog';
const STORE = 'days';

/** @param {{indexedDB?: IDBFactory, dbName?: string}} [options] */
export function createViewlogStorage({ indexedDB = globalThis.indexedDB, dbName = VIEWLOG_DB_NAME } = {}) {
  /** @returns {Promise<IDBDatabase>} */
  function connect() {
    if (!indexedDB || typeof indexedDB.open !== 'function') {
      return Promise.reject(new Error('Trình duyệt không hỗ trợ lưu Nhật ký học.'));
    }
    return new Promise((resolve, reject) => {
      let request;
      try {
        request = indexedDB.open(dbName, 1);
      } catch (error) {
        reject(error);
        return;
      }
      let blocked = false;
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'day' });
        }
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Nhật ký học đang được dùng bởi phiên bản khác.'));
      };
      request.onerror = () => reject(request.error ?? new Error('Không mở được cơ sở dữ liệu Nhật ký học.'));
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        if (!db.objectStoreNames.contains(STORE)) {
          db.close();
          reject(new Error('Kho lưu Nhật ký học chưa sẵn sàng.'));
          return;
        }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }

  /**
   * Atomically read-merge-write one or more day batches in a single IndexedDB transaction.
   * Retrying the exact same batchId is idempotent.
   * @param {Map<string, import('../study/viewlog.js').ViewlogBatch> | Record<string, import('../study/viewlog.js').ViewlogBatch>} dayBatches
   */
  async function writeDayBatches(dayBatches) {
    const entries = dayBatches instanceof Map ? [...dayBatches.entries()] : Object.entries(dayBatches ?? {});
    if (!entries.length) return;
    for (const [day] of entries) {
      if (!isValidDateKey(day)) throw new Error('Ngày nhật ký không hợp lệ.');
    }
    const db = await connect();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        tx.oncomplete = () => resolve(undefined);
        tx.onabort = () => reject(tx.error ?? new Error('Không thể lưu Nhật ký học.'));
        tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu Nhật ký học.'));

        for (const [day, batch] of entries) {
          const getReq = store.get(day);
          getReq.onsuccess = () => {
            try {
              const merged = mergeViewlogDayBatch(getReq.result, day, batch);
              store.put(merged);
            } catch (error) {
              tx.abort();
              reject(error);
            }
          };
          getReq.onerror = () => reject(getReq.error ?? new Error('Không đọc được Nhật ký học để gộp.'));
        }
      });
    } finally {
      db.close();
    }
  }

  /**
   * Read raw StoredViewlogDay for a given YYYY-MM-DD local date key.
   * @param {string} day
   * @returns {Promise<import('../study/viewlog.js').StoredViewlogDay | undefined>}
   */
  async function getDayRecord(day) {
    if (!isValidDateKey(day)) throw new Error('Ngày nhật ký không hợp lệ.');
    const db = await connect();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(day);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Không đọc được Nhật ký học.'));
      });
    } finally {
      db.close();
    }
  }

  /**
   * Read and aggregate summary for a given YYYY-MM-DD local date key.
   * @param {string} day
   */
  async function getDaySummary(day) {
    const record = await getDayRecord(day);
    return aggregateViewlogDay(record, day);
  }

  return { writeDayBatches, getDayRecord, getDaySummary };
}

export const {
  writeDayBatches,
  getDayRecord,
  getDaySummary,
} = createViewlogStorage();
