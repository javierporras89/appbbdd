'use strict';

/* Acceso a SQLite (sql.js) y persistencia en IndexedDB. */
const Database = (() => {
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
  const NOMBRE_IDB = 'gestionTienda';
  const ALMACEN = 'sqlite';
  const CLAVE = 'principal';

  /* Adaptación del esquema original a SQLite:
     - bigint ... identity  -> INTEGER PRIMARY KEY AUTOINCREMENT
     - numeric(10,2)        -> NUMERIC + CHECK de rango y 2 decimales
     - timestamp            -> TEXT 'AAAA-MM-DD HH:MM:SS' + CHECK de fecha válida */
  const ESQUEMA = `
    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo_electronico TEXT UNIQUE NOT NULL,
      telefono TEXT
    );
    CREATE TABLE IF NOT EXISTS proveedores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      telefono TEXT
    );
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      precio NUMERIC(10,2) NOT NULL
        CHECK (typeof(precio) IN ('integer','real') AND precio >= 0
               AND precio <= 99999999.99 AND precio = round(precio, 2)),
      unidades_disponibles INTEGER NOT NULL
        CHECK (typeof(unidades_disponibles) = 'integer' AND unidades_disponibles >= 0),
      proveedor_id INTEGER NOT NULL,
      FOREIGN KEY (proveedor_id) REFERENCES proveedores (id) ON DELETE RESTRICT
    );
    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fecha_venta TEXT NOT NULL
        CHECK (datetime(fecha_venta) IS NOT NULL AND datetime(fecha_venta) = fecha_venta),
      cliente_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL
        CHECK (typeof(cantidad) = 'integer' AND cantidad > 0),
      precio_unitario NUMERIC(10,2) NOT NULL
        CHECK (typeof(precio_unitario) IN ('integer','real') AND precio_unitario >= 0
               AND precio_unitario <= 99999999.99 AND precio_unitario = round(precio_unitario, 2)),
      FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE RESTRICT,
      FOREIGN KEY (producto_id) REFERENCES productos (id) ON DELETE RESTRICT
    );`;

  let SQL, db, idb;
  let guardado = null;   // últimos bytes guardados con éxito
  let version = 0;       // detecta cambios hechos desde otra pestaña
  let cola = Promise.resolve();

  function abrirIndexedDB() {
    return new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(NOMBRE_IDB, 1);
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(ALMACEN);
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
  }

  function leer() {
    return new Promise((resolver, rechazar) => {
      const peticion = idb.transaction(ALMACEN, 'readonly').objectStore(ALMACEN).get(CLAVE);
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
  }

  function escribir(bytes) {
    return new Promise((resolver, rechazar) => {
      const tx = idb.transaction(ALMACEN, 'readwrite');
      const almacen = tx.objectStore(ALMACEN);
      let conflicto = null;
      const peticion = almacen.get(CLAVE);
      peticion.onsuccess = () => {
        const actual = peticion.result;
        if (actual && actual.version !== version) {
          conflicto = actual;
          return;
        }
        almacen.put({ bytes, version: version + 1 }, CLAVE);
      };
      tx.oncomplete = () => resolver(conflicto);
      tx.onabort = tx.onerror = () => rechazar(tx.error || new Error('No se pudo guardar'));
    });
  }

  function conectar(bytes) {
    if (db) db.close();
    db = bytes ? new SQL.Database(bytes) : new SQL.Database();
    db.run('PRAGMA foreign_keys = ON;');
  }

  function exportar() {
    const bytes = db.export();
    // export() cierra y reabre la conexión: hay que reactivar las claves ajenas
    db.run('PRAGMA foreign_keys = ON;');
    return bytes;
  }

  async function guardar() {
    const bytes = exportar();
    const conflicto = await escribir(bytes);
    if (conflicto) {
      guardado = conflicto.bytes;
      version = conflicto.version;
      throw new Error('Los datos se han cambiado en otra pestaña. Se han recargado: repite la operación.');
    }
    guardado = bytes;
    version += 1;
  }

  async function iniciar() {
    if (typeof initSqlJs !== 'function') {
      throw new Error('No se ha podido cargar sql.js. Comprueba tu conexión a Internet.');
    }
    SQL = await initSqlJs({ locateFile: (archivo) => CDN + archivo });
    idb = await abrirIndexedDB();
    const registro = await leer();
    if (registro) {
      guardado = registro.bytes;
      version = registro.version;
    }
    conectar(guardado);
    db.run(ESQUEMA);
    if (!registro) await guardar();
  }

  function consultar(sql, parametros = []) {
    const sentencia = db.prepare(sql);
    try {
      sentencia.bind(parametros);
      const filas = [];
      while (sentencia.step()) filas.push(sentencia.getAsObject());
      return filas;
    } finally {
      sentencia.free();
    }
  }

  /* Ejecuta una o varias escrituras en una transacción y las guarda.
     Las operaciones se encolan para que nunca se solapen. */
  function transaccion(operaciones) {
    const tarea = cola.then(async () => {
      try {
        db.run('BEGIN');
        operaciones((sql, parametros = []) => {
          db.run(sql, parametros);
          return db.getRowsModified();
        });
        db.run('COMMIT');
        await guardar();
      } catch (error) {
        conectar(guardado); // vuelve al último estado guardado
        throw error;
      }
    });
    cola = tarea.catch(() => {});
    return tarea;
  }

  return { iniciar, consultar, transaccion };
})();
