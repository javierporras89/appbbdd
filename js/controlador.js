'use strict';

/* Controlador: recibe los eventos del usuario y coordina Modelo y Vista. */
const Controlador = (() => {
  const { $ } = Vista;
  let seccion = 'panel';
  let idEdicion = null;
  let idEliminar = null;
  let ocupado = false;

  const entidad = () => Modelo.ENTIDADES[seccion];

  function refrescarTabla() {
    const texto = $('buscador').value;
    Vista.tabla(entidad(), Modelo.buscar(seccion, texto), Boolean(texto.trim()));
  }

  function mostrar(nueva) {
    seccion = nueva;
    document.body.classList.remove('menu-abierto');
    Vista.menu(Modelo.ENTIDADES, seccion);
    if (seccion === 'panel') {
      Vista.panel(Modelo.estadisticas());
    } else {
      Vista.listado(entidad());
      refrescarTabla();
    }
  }

  /* Repinta la sección actual conservando la búsqueda */
  function actualizar() {
    const texto = $('buscador')?.value || '';
    mostrar(seccion);
    if (seccion !== 'panel' && texto) {
      $('buscador').value = texto;
      refrescarTabla();
    }
  }

  function abrirFormulario(id = null) {
    idEdicion = id;
    const actual = id === null ? {} : Modelo.obtener(seccion, id);
    if (!actual) throw new Error('El registro ya no existe.');
    if (id === null && seccion === 'ventas') {
      const ahora = new Date();
      actual.fecha_venta = new Date(ahora - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    }
    const listas = {};
    entidad().campos.filter((c) => c.tipo === 'relacion')
      .forEach((c) => { listas[c.nombre] = Modelo.opciones(c.tabla); });
    Vista.formulario(entidad(), actual, listas, id !== null);
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (ocupado) return;
    ocupado = true;
    const datos = Object.fromEntries(new FormData($('formulario')));
    try {
      if (idEdicion === null) await Modelo.crear(seccion, datos);
      else await Modelo.modificar(seccion, idEdicion, datos);
      $('dialogoFormulario').close();
      Vista.aviso(idEdicion === null ? 'Registro creado correctamente.' : 'Registro modificado correctamente.');
      actualizar();
    } catch (error) {
      console.error(error);
      Vista.errores(error.message, error.errores);
      if (!error.errores) actualizar();
    } finally {
      ocupado = false;
    }
  }

  function pedirConfirmacion(id) {
    const fila = Modelo.listar(seccion).find((f) => f.id === id);
    if (!fila) throw new Error('El registro ya no existe.');
    idEliminar = id;
    const nombre = seccion === 'ventas' ? `la venta n.º ${id} de ${fila.cliente}` : `«${fila.nombre}»`;
    $('textoConfirmar').textContent = `¿Seguro que quieres eliminar ${nombre}? Esta acción no se puede deshacer.`;
    $('dialogoConfirmar').showModal();
  }

  async function eliminar() {
    if (ocupado) return;
    ocupado = true;
    try {
      await Modelo.eliminar(seccion, idEliminar);
      Vista.aviso('Registro eliminado.');
    } catch (error) {
      console.error(error);
      Vista.aviso(error.message, 'fallo');
    } finally {
      $('dialogoConfirmar').close();
      ocupado = false;
      actualizar();
    }
  }

  async function alPulsar(evento) {
    const boton = evento.target.closest('button');
    if (!boton) return;
    const { seccion: destino, accion, id } = boton.dataset;
    try {
      if (destino) mostrar(destino);
      else if (accion === 'nuevo') abrirFormulario();
      else if (accion === 'editar') abrirFormulario(Number(id));
      else if (accion === 'eliminar') pedirConfirmacion(Number(id));
      else if (accion === 'ejemplos') {
        boton.disabled = true;
        await Modelo.cargarEjemplos();
        Vista.aviso('Datos de ejemplo cargados.');
        actualizar();
      }
    } catch (error) {
      console.error(error);
      Vista.aviso(error.message, 'fallo');
      actualizar();
    }
  }

  function iniciar() {
    document.addEventListener('click', alPulsar);
    document.addEventListener('input', (e) => {
      if (e.target.id === 'buscador') refrescarTabla();
    });
    // Al elegir un producto en una venta se propone su precio actual
    $('formulario').addEventListener('change', (e) => {
      if (seccion === 'ventas' && e.target.name === 'producto_id' && e.target.value) {
        const producto = Modelo.obtener('productos', Number(e.target.value));
        $('c_precio_unitario').value = String(producto.precio).replace('.', ',');
      }
    });
    $('formulario').addEventListener('submit', guardar);
    document.querySelector('[data-cerrar]').addEventListener('click', () => $('dialogoFormulario').close());
    $('noEliminar').addEventListener('click', () => $('dialogoConfirmar').close());
    $('siEliminar').addEventListener('click', eliminar);
    $('abrirMenu').addEventListener('click', () => document.body.classList.toggle('menu-abierto'));
    $('velo').addEventListener('click', () => document.body.classList.remove('menu-abierto'));
    mostrar('panel');
  }

  return { iniciar };
})();
