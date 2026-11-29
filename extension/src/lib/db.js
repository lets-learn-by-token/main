// 원본 기록 저장소. 확장의 IndexedDB 에 둔다.
// 확장 페이지(퀴즈, 설정)와 서비스 워커는 같은 origin 이라 같은 DB 를 본다.
//
// 기록은 추가만 한다: 이 모듈에는 수정/삭제 함수를 두지 않는다.

const DB_NAME = "lets-learn";
const DB_VERSION = 1;
const STORE = "log";

let dbPromise;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      store.createIndex("type", "type");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/** 이벤트를 기록에 추가하고 부여된 id 를 돌려준다. */
export async function appendEvent(event) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const req = tx.objectStore(STORE).add(event);
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** 해당 type 의 이벤트를 모두 (id 순으로) 돌려준다. */
export async function eventsByType(type) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).index("type").getAll(type);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function countByType(type) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).index("type").count(type);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
