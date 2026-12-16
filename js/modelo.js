'use strict';

/* Modelo: definición de las entidades, validación y operaciones CRUD. */
const Modelo = (() => {
  const ENTIDADES = {
    clientes: {
      titulo: 'Clientes', singular: 'cliente', icono: 'clientes',
      subtitulo: 'Personas que compran en la tienda',
      campos: [
        { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
        { nombre: 'correo_electronico', etiqueta: 'Correo electrónico', tipo: 'correo', requerido: true },
        { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'telefono' }
      ],
      columnas: [['id', 'ID'], ['nombre', 'Nombre'], ['correo_electronico', 'Correo'], ['telefono', 'Teléfono']],
      consulta: 'SELECT * FROM clientes ORDER BY id DESC'
    },
    proveedores: {
      titulo: 'Proveedores', singular: 'proveedor', icono: 'proveedores',
      subtitulo: 'Empresas que suministran los productos',
      campos: [
        { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
        { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'telefono' }
      ],
      columnas: [['id', 'ID'], ['nombre', 'Nombre'], ['telefono', 'Teléfono']],
      consulta: 'SELECT * FROM proveedores ORDER BY id DESC'
    },
    productos: {
      titulo: 'Productos', singular: 'producto', icono: 'productos',
      subtitulo: 'Catálogo y existencias',
      campos: [
        { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
        { nombre: 'precio', etiqueta: 'Precio (€)', tipo: 'dinero', requerido: true },
        { nombre: 'unidades_disponibles', etiqueta: 'Unidades disponibles', tipo: 'entero', minimo: 0, requerido: true },
        { nombre: 'proveedor_id', etiqueta: 'Proveedor', tipo: 'relacion', tabla: 'proveedores', requerido: true }
      ],
      columnas: [['id', 'ID'], ['nombre', 'Nombre'], ['precio', 'Precio', 'dinero'],
        ['unidades_disponibles', 'Unidades', 'stock'], ['proveedor', 'Proveedor']],
      consulta: `SELECT p.*, pr.nombre AS proveedor FROM productos p
                 JOIN proveedores pr ON pr.id = p.proveedor_id ORDER BY p.id DESC`
    },
    ventas: {
      titulo: 'Ventas', singular: 'venta', icono: 'ventas',
      subtitulo: 'Registro de operaciones',
      campos: [
        { nombre: 'fecha_venta', etiqueta: 'Fecha y hora', tipo: 'fechahora', requerido: true },
        { nombre: 'cliente_id', etiqueta: 'Cliente', tipo: 'relacion', tabla: 'clientes', requerido: true },
        { nombre: 'producto_id', etiqueta: 'Producto', tipo: 'relacion', tabla: 'productos', requerido: true },
        { nombre: 'cantidad', etiqueta: 'Cantidad', tipo: 'entero', minimo: 1, requerido: true },
        { nombre: 'precio_unitario', etiqueta: 'Precio unitario (€)', tipo: 'dinero', requerido: true }
      ],
      columnas: [['id', 'ID'], ['fecha_venta', 'Fecha', 'fecha'], ['cliente', 'Cliente'],
        ['producto', 'Producto'], ['cantidad', 'Cantidad'], ['precio_unitario', 'Precio ud.', 'dinero'],
        ['total', 'Total', 'dinero']],
      consulta: `SELECT v.*, c.nombre AS cliente, p.nombre AS producto,
                        v.cantidad * v.precio_unitario AS total
                 FROM ventas v
                 JOIN clientes c ON c.id = v.cliente_id
                 JOIN productos p ON p.id = v.producto_id
                 ORDER BY v.fecha_venta DESC, v.id DESC`
    }
  };

  class ErrorValidacion extends Error {
    constructor(errores) {
      super('Revisa los campos marcados.');
      this.errores = errores;
    }
  }

  function fechaValida(texto) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(texto);
    if (!m) return null;
    const [, a, mes, d, h, min, s = '00'] = m;
    const fecha = new Date(Date.UTC(+a, mes - 1, +d, +h, +min, +s));
    const iso = `${a}-${mes}-${d}T${h}:${min}:${s}`;
    if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 19) !== iso) return null;
    return iso.replace('T', ' ');
  }

  function validarCampo(campo, bruto) {
    const texto = String(bruto ?? '').trim();
    if (!texto) {
      if (campo.requerido) return { error: 'Este campo es obligatorio.' };
      return { valor: null };
    }
    switch (campo.tipo) {
      case 'correo':
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)
          ? { valor: texto } : { error: 'Escribe un correo válido (nombre@dominio.es).' };
      case 'telefono':
        return /^\+?[\d\s().-]{6,20}$/.test(texto) && texto.replace(/\D/g, '').length >= 6
          ? { valor: texto } : { error: 'Teléfono no válido (mínimo 6 dígitos).' };
      case 'dinero': {
        const normal = texto.replace(',', '.');
        return /^\d{1,8}(\.\d{1,2})?$/.test(normal)
          ? { valor: Number(normal) } : { error: 'Número positivo con 2 decimales como máximo.' };
      }
      case 'entero':
        return /^\d{1,9}$/.test(texto) && Number(texto) >= campo.minimo
          ? { valor: Number(texto) } : { error: `Número entero mayor o igual que ${campo.minimo}.` };
      case 'relacion':
        return Database.consultar(`SELECT 1 FROM ${campo.tabla} WHERE id = ?`, [Number(texto)]).length
          ? { valor: Number(texto) } : { error: 'Selecciona un elemento de la lista.' };
      case 'fechahora': {
        const fecha = fechaValida(texto);
        return fecha ? { valor: fecha } : { error: 'Fecha y hora no válidas.' };
      }
      default:
        return { valor: texto };
    }
  }

  function validar(entidad, datos, id) {
    const valores = {};
    const errores = {};
    for (const campo of ENTIDADES[entidad].campos) {
      const { valor, error } = validarCampo(campo, datos[campo.nombre]);
      if (error) errores[campo.nombre] = error;
      else valores[campo.nombre] = valor;
    }
    if (entidad === 'clientes' && valores.correo_electronico) {
      const repetido = Database.consultar(
        'SELECT id FROM clientes WHERE correo_electronico = ? AND id IS NOT ?',
        [valores.correo_electronico, id ?? null]);
      if (repetido.length) errores.correo_electronico = 'Ya existe un cliente con este correo.';
    }
    if (Object.keys(errores).length) throw new ErrorValidacion(errores);
    return valores;
  }

  /* ---------- CRUD ---------- */
  const listar = (entidad) => Database.consultar(ENTIDADES[entidad].consulta);

  const obtener = (entidad, id) =>
    Database.consultar(`SELECT * FROM ${entidad} WHERE id = ?`, [id])[0];

  async function crear(entidad, datos) {
    const valores = validar(entidad, datos);
    const nombres = Object.keys(valores);
    await Database.transaccion((ejecutar) => ejecutar(
      `INSERT INTO ${entidad} (${nombres.join(', ')}) VALUES (${nombres.map(() => '?').join(', ')})`,
      Object.values(valores)));
  }

  async function modificar(entidad, id, datos) {
    const valores = validar(entidad, datos, id);
    const asignaciones = Object.keys(valores).map((n) => `${n} = ?`).join(', ');
    await Database.transaccion((ejecutar) => {
      const filas = ejecutar(`UPDATE ${entidad} SET ${asignaciones} WHERE id = ?`,
        [...Object.values(valores), id]);
      if (!filas) throw new Error('El registro ya no existe.');
    });
  }

  async function eliminar(entidad, id) {
    const dependencias = {
      clientes: [['ventas', 'cliente_id', 'venta(s)']],
      proveedores: [['productos', 'proveedor_id', 'producto(s)']],
      productos: [['ventas', 'producto_id', 'venta(s)']]
    };
    for (const [tabla, columna, texto] of dependencias[entidad] || []) {
      const { n } = Database.consultar(`SELECT COUNT(*) AS n FROM ${tabla} WHERE ${columna} = ?`, [id])[0];
      if (n) throw new Error(`No se puede eliminar: tiene ${n} ${texto} asociado(s). Elimina o cambia antes esos registros.`);
    }
    await Database.transaccion((ejecutar) => {
      if (!ejecutar(`DELETE FROM ${entidad} WHERE id = ?`, [id])) throw new Error('El registro ya no existe.');
    });
  }

  /* Opciones de una lista desplegable (claves ajenas) */
  function opciones(tabla) {
    const etiqueta = tabla === 'clientes' ? "nombre || ' (' || correo_electronico || ')'" : 'nombre';
    return Database.consultar(`SELECT id, ${etiqueta} AS etiqueta FROM ${tabla} ORDER BY nombre COLLATE NOCASE`);
  }

  const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* Buscador: ignora mayúsculas y tildes, en todas las columnas visibles */
  function buscar(entidad, texto) {
    const filas = listar(entidad);
    const busqueda = sinTildes(texto.trim());
    if (!busqueda) return filas;
    return filas.filter((fila) => ENTIDADES[entidad].columnas.some(
      ([clave]) => sinTildes(fila[clave]).includes(busqueda)));
  }

  function estadisticas() {
    const uno = (sql) => Database.consultar(sql)[0].n;
    return {
      clientes: uno('SELECT COUNT(*) AS n FROM clientes'),
      proveedores: uno('SELECT COUNT(*) AS n FROM proveedores'),
      productos: uno('SELECT COUNT(*) AS n FROM productos'),
      ventas: uno('SELECT COUNT(*) AS n FROM ventas'),
      ingresos: uno('SELECT COALESCE(SUM(cantidad * precio_unitario), 0) AS n FROM ventas'),
      inventario: uno('SELECT COALESCE(SUM(precio * unidades_disponibles), 0) AS n FROM productos'),
      ultimas: listar('ventas').slice(0, 5),
      stockBajo: Database.consultar(
        'SELECT nombre, unidades_disponibles FROM productos WHERE unidades_disponibles <= 5 ORDER BY unidades_disponibles LIMIT 8'),
      masVendidos: Database.consultar(
        `SELECT p.nombre, SUM(v.cantidad) AS unidades FROM ventas v
         JOIN productos p ON p.id = v.producto_id
         GROUP BY p.id ORDER BY unidades DESC LIMIT 5`)
    };
  }

  async function cargarEjemplos() {
    const ahora = new Date();
    const hace = (dias) => {
      const f = new Date(ahora - dias * 86400000 - ahora.getTimezoneOffset() * 60000);
      return f.toISOString().slice(0, 19).replace('T', ' ');
    };
    await Database.transaccion((ejecutar) => {
      const { n } = Database.consultar(`SELECT (SELECT COUNT(*) FROM clientes) +
        (SELECT COUNT(*) FROM proveedores) AS n`)[0];
      if (n) throw new Error('Ya hay datos: no se cargan los ejemplos.');
      const insertar = (sql, valores) => {
        ejecutar(sql, valores);
        return Database.consultar('SELECT last_insert_rowid() AS id')[0].id;
      };
      const cliente = (v) => insertar('INSERT INTO clientes (nombre, correo_electronico, telefono) VALUES (?,?,?)', v);
      const proveedor = (v) => insertar('INSERT INTO proveedores (nombre, telefono) VALUES (?,?)', v);
      const producto = (v) => insertar('INSERT INTO productos (nombre, precio, unidades_disponibles, proveedor_id) VALUES (?,?,?,?)', v);
      const venta = (v) => insertar('INSERT INTO ventas (fecha_venta, cliente_id, producto_id, cantidad, precio_unitario) VALUES (?,?,?,?,?)', v);
      const c1 = cliente(['Lucía Martín', 'lucia@example.com', '600 111 222']);
      const c2 = cliente(['Diego Álvarez', 'diego@example.com', null]);
      const p1 = proveedor(['Distribuciones Centro', '910 000 001']);
      const p2 = proveedor(['TecnoSuministros', '910 000 002']);
      const a = producto(['Ratón inalámbrico', 14.95, 40, p2]);
      const b = producto(['Teclado mecánico', 49.9, 4, p2]);
      const c = producto(['Cuaderno A4', 2.5, 120, p1]);
      venta([hace(3), c1, a, 2, 14.95]);
      venta([hace(1), c2, b, 1, 49.9]);
      venta([hace(0), c1, c, 10, 2.5]);
    });
  }

  return { ENTIDADES, ErrorValidacion, listar, buscar, obtener, crear, modificar, eliminar,
    opciones, estadisticas, cargarEjemplos };
})();
