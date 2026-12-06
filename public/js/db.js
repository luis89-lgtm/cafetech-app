/* Base de datos local (IndexedDB). Se usa desde la página y desde el Service Worker. */
(function (global) {
  "use strict";
  const NOMBRE = "cafetech";
  const VERSION = 1;
  let conexion;

  function abrir() {
    if (conexion) return conexion;
    conexion = new Promise((ok, error) => {
      const req = indexedDB.open(NOMBRE, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("menu");                                   // copia del menú remoto
        db.createObjectStore("pedidos", { keyPath: "folio" });          // historial de pedidos
        db.createObjectStore("pendientes", { keyPath: "id", autoIncrement: true }); // cola sin conexión
        db.createObjectStore("perfil");                                 // foto de perfil
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => error(req.error);
    });
    return conexion;
  }

  async function tx(store, modo, fn) {
    const db = await abrir();
    return new Promise((ok, error) => {
      const t = db.transaction(store, modo);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
      t.onerror = () => error(t.error);
    });
  }

  global.DB = {
    get: (store, key) => tx(store, "readonly", (s) => s.get(key)),
    put: (store, value, key) => tx(store, "readwrite", (s) => (key === undefined ? s.put(value) : s.put(value, key))),
    del: (store, key) => tx(store, "readwrite", (s) => s.delete(key)),
    all: (store) => tx(store, "readonly", (s) => s.getAll()),
    count: (store) => tx(store, "readonly", (s) => s.count())
  };
})(self);
