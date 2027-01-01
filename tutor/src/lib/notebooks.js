const store = 'notebooks';
let database;

function connect() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('fuji-voice', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Close other FujiVoice tabs and try again.'));
    }).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

async function operate(mode, operation) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = operation(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Notebook storage was interrupted.'));
  });
}

export function listNotebooks() {
  return operate('readonly', objectStore => objectStore.getAll());
}

export function saveNotebook(notebook) {
  return operate('readwrite', objectStore => objectStore.put(notebook));
}

export function deleteNotebook(id) {
  return operate('readwrite', objectStore => objectStore.delete(id));
}

export function createNotebook(title, options = {}) {
  return {
    id: crypto.randomUUID(),
    title,
    updatedAt: Date.now(),
    page: 1,
    pageCount: 1,
    ink: {},
    ...options,
  };
}
