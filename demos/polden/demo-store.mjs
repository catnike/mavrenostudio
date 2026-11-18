const databaseName = 'mavreno-polden-demo'
const table = 'state'
const record = 'demo'

export class DemoStorageError extends Error {
 constructor(cause) {
  super('Не удалось сохранить или прочитать пробные записи в этом браузере.', {cause})
  this.code = 'demo_storage'
 }
}

function legacyState() {
 const bookings = JSON.parse(localStorage.getItem('polden_demo_v2') ?? 'null')
 const salon = JSON.parse(localStorage.getItem('polden_demo_salon') ?? 'null')
 if (bookings && (!Array.isArray(bookings.items) || !Array.isArray(bookings.off))) {
  throw new Error('Invalid legacy booking data')
 }
 if (salon && (!Array.isArray(salon.services) || !Array.isArray(salon.masters))) {
  throw new Error('Invalid legacy catalog')
 }
 if (bookings) {
  const used = [...bookings.items, ...bookings.off].map(item => Number(item.id)).filter(Number.isSafeInteger)
  const next = Number(bookings.next)
  bookings.next = Math.max(1000, Number.isSafeInteger(next) ? next : 1000, ...used.map(id => id + 1))
 }
 return {bookings, salon, nextId:1000}
}

export function createDemoStore({
 indexedDB = globalThis.indexedDB,
 name = databaseName,
 readLegacy = legacyState,
 channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(databaseName) : null,
} = {}) {
 let opening

 function open() {
  return opening ??= new Promise((resolve, reject) => {
   let request
   let settled = false
   const fail = error => {
    settled = true
    reject(new DemoStorageError(error))
   }
   try {
    request = indexedDB.open(name, 1)
   } catch (error) {
    fail(error)
    return
   }
   request.onupgradeneeded = () => request.result.createObjectStore(table)
   request.onerror = () => fail(request.error)
   request.onblocked = () => fail(new Error('Another tab is blocking the database upgrade'))
   request.onsuccess = () => {
    const db = request.result
    if (settled) return db.close()
    db.onversionchange = () => { db.close(); opening = undefined }
    resolve(db)
   }
  }).catch(error => {
   opening = undefined
   throw error
  })
 }

 async function transact(mode, apply) {
  const db = await open()
  return new Promise((resolve, reject) => {
   let tx
   try {
    tx = db.transaction(table, mode)
   } catch (error) {
    reject(new DemoStorageError(error))
    return
   }
   let result
   let failed
   const store = tx.objectStore(table)
   const request = store.get(record)
   tx.oncomplete = () => resolve(result)
   tx.onabort = () => reject(failed ?? new DemoStorageError(tx.error))
   request.onsuccess = () => {
    let state = request.result
    try {
     if (state === undefined) state = readLegacy()
    } catch (error) {
     failed = new DemoStorageError(error)
     tx.abort()
     return
    }
    try {
     result = apply(state)
    } catch (error) {
     failed = error
     tx.abort()
     return
    }
    if (mode === 'readwrite') {
     try { store.put(state, record) }
     catch (error) { failed = new DemoStorageError(error); tx.abort() }
    }
   }
  })
 }

 let migrated
 function initialize() {
  // The migration and first write use the same store as normal writes.
  return migrated ??= transact('readwrite', () => {}).catch(error => {
   migrated = undefined
   throw error
  })
 }

 return {
  async run(write, apply) {
   await initialize()
   const result = await transact(write ? 'readwrite' : 'readonly', apply)
   if (write) {
    try { channel?.postMessage('changed') } catch { /* Refresh is optional after a committed write. */ }
   }
   return result
  },
  subscribe(refresh) {
   channel?.addEventListener('message', refresh)
  },
 }
}

export function createDemoApi(context, methods, store, coreFactory) {
 return Object.fromEntries(Object.entries(methods).map(([name, method]) => {
  const write = typeof method === 'object'
  const invoke = write ? method.change : method
  return [name, (...args) => store.run(write, state => invoke(coreFactory({...context, state}), ...args))]
 }))
}
