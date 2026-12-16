'use strict';

/* Vista: todo lo relacionado con pintar el DOM. */
const Vista = (() => {
  const $ = (id) => document.getElementById(id);

  const TRAZOS = {
    panel: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    clientes: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8M18 15c2.500.7 4 2.800 4 6"/>',
    proveedores: '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    productos: '<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10"/>',
    ventas: '<circle cx="9" cy="20" r="1.500"/><circle cx="18" cy="20" r="1.500"/><path d="M2 3h3l3 13h11l3-9H6"/>',
    dinero: '<path d="M18 6a7.500 7.500 0 1 0 0 12M3 10h10M3 14h9"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
    borrar: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'
  };

  const icono = (n) => `<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[n]}</svg>`;

  const escapar = (v) => String(v ?? '').replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

  function formatear(valor, formato) {
    if (valor === null || valor === '') return '<span class="vacio">—</span>';
    if (formato === 'dinero') return euros.format(valor);
    if (formato === 'fecha') {
      const [fecha, hora] = valor.split(' ');
      return `${fecha.split('-').reverse().join('/')} ${hora.slice(0, 5)}`;
    }
    if (formato === 'stock') {
      const clase = valor === 0 ? 'rojo' : valor <= 5 ? 'ambar' : 'verde';
      return `<span class="etiqueta ${clase}">${valor}</span>`;
    }
    return escapar(valor);
  }

  function menu(entidades, activa) {
    const boton = (clave, titulo, nombreIcono) =>
      `<button type="button" data-seccion="${clave}" class="${clave === activa ? 'activo' : ''}"
        ${clave === activa ? 'aria-current="page"' : ''}>${icono(nombreIcono)}<span>${titulo}</span></button>`;
    $('menu').innerHTML = boton('panel', 'Panel', 'panel') +
      Object.entries(entidades).map(([k, e]) => boton(k, e.titulo, e.icono)).join('');
  }

  function cabecera(titulo, subtitulo, acciones = '') {
    $('titulo').textContent = titulo;
    $('subtitulo').textContent = subtitulo;
    $('acciones').innerHTML = acciones;
  }

  function panel(d) {
    cabecera('Panel', 'Resumen de tu tienda');
    const tarjeta = (titulo, valor, nombreIcono, color) =>
      `<article class="tarjeta ${color}"><div>${icono(nombreIcono)}</div><p>${titulo}</p><strong>${valor}</strong></article>`;
    const vacio = !d.clientes && !d.proveedores;
    const max = Math.max(1, ...d.masVendidos.map((p) => p.unidades));
    const bloque = (titulo, contenido) => `<article class="bloque"><h2>${titulo}</h2>${contenido}</article>`;
    const nada = (t) => `<p class="vacio">${t}</p>`;

    $('contenido').innerHTML = `
      ${vacio ? `<div class="bienvenida"><p><b>La base de datos está vacía.</b> Empieza creando un proveedor y un cliente, o carga datos de prueba.</p>
        <button type="button" class="boton" data-accion="ejemplos">Cargar datos de ejemplo</button></div>` : ''}
      <div class="tarjetas">
        ${tarjeta('Ingresos totales', euros.format(d.ingresos), 'dinero', 'verde')}
        ${tarjeta('Ventas', d.ventas, 'ventas', 'violeta')}
        ${tarjeta('Clientes', d.clientes, 'clientes', 'azul')}
        ${tarjeta('Productos', d.productos, 'productos', 'ambar')}
        ${tarjeta('Proveedores', d.proveedores, 'proveedores', 'rosa')}
        ${tarjeta('Valor del inventario', euros.format(d.inventario), 'dinero', 'azul')}
      </div>
      <div class="bloques">
        ${bloque('Productos más vendidos', d.masVendidos.length ? d.masVendidos.map((p) =>
          `<div class="barra"><div><span>${escapar(p.nombre)}</span><b>${p.unidades} ud.</b></div>
           <i style="width:${(p.unidades / max) * 100}%"></i></div>`).join('') : nada('Todavía no hay ventas.'))}
        ${bloque('Stock bajo (5 o menos)', d.stockBajo.length ? '<ul>' + d.stockBajo.map((p) =>
          `<li><span>${escapar(p.nombre)}</span>${formatear(p.unidades_disponibles, 'stock')}</li>`).join('') + '</ul>'
          : nada('No hay productos con poco stock.'))}
        ${bloque('Últimas ventas', d.ultimas.length ? '<ul>' + d.ultimas.map((v) =>
          `<li><span>${escapar(v.cliente)} · ${escapar(v.producto)}<small>${formatear(v.fecha_venta, 'fecha')}</small></span><b>${euros.format(v.total)}</b></li>`).join('') + '</ul>'
          : nada('Todavía no hay ventas.'))}
      </div>`;
  }

  function listado(entidad) {
    cabecera(entidad.titulo, entidad.subtitulo,
      `<button type="button" class="boton" data-accion="nuevo">+ Añadir ${entidad.singular}</button>`);
    $('contenido').innerHTML = `
      <div class="bloque">
        <div class="herramientas">
          <input type="search" id="buscador" placeholder="Buscar en ${entidad.titulo.toLowerCase()}…" aria-label="Buscar">
          <span id="recuento"></span>
        </div>
        <div id="tabla"></div>
      </div>`;
  }

  function tabla(entidad, filas, buscando) {
    $('recuento').textContent = `${filas.length} registro${filas.length === 1 ? '' : 's'}`;
    if (!filas.length) {
      $('tabla').innerHTML = `<p class="sin-datos">${buscando ? 'Ningún resultado para esa búsqueda.' : 'No hay registros todavía.'}</p>`;
      return;
    }
    $('tabla').innerHTML = `<div class="desplazable"><table>
      <thead><tr>${entidad.columnas.map(([, t]) => `<th>${t}</th>`).join('')}<th>Acciones</th></tr></thead>
      <tbody>${filas.map((f) => `<tr>
        ${entidad.columnas.map(([clave, titulo, formato]) => `<td data-titulo="${titulo}">${formatear(f[clave], formato)}</td>`).join('')}
        <td data-titulo="Acciones" class="acciones-fila">
          <button type="button" class="boton-icono" data-accion="editar" data-id="${f.id}" title="Modificar" aria-label="Modificar ${f.id}">${icono('editar')}</button>
          <button type="button" class="boton-icono peligro" data-accion="eliminar" data-id="${f.id}" title="Eliminar" aria-label="Eliminar ${f.id}">${icono('borrar')}</button>
        </td></tr>`).join('')}
      </tbody></table></div>`;
  }

  function formulario(entidad, valores, listas, esEdicion) {
    $('tituloFormulario').textContent = `${esEdicion ? 'Modificar' : 'Añadir'} ${entidad.singular}`;
    $('errorFormulario').hidden = true;
    $('campos').innerHTML = entidad.campos.map((c) => {
      const valor = valores[c.nombre] ?? '';
      const comun = `id="c_${c.nombre}" name="${c.nombre}" ${c.requerido ? 'required' : ''}`;
      let control;
      if (c.tipo === 'relacion') {
        control = `<select ${comun}><option value="">Selecciona…</option>${listas[c.nombre].map((o) =>
          `<option value="${o.id}" ${o.id === valor ? 'selected' : ''}>${escapar(o.etiqueta)}</option>`).join('')}</select>`;
        if (!listas[c.nombre].length) control += `<small class="nota">Primero debes crear registros en ${c.tabla}.</small>`;
      } else if (c.tipo === 'fechahora') {
        control = `<input type="datetime-local" step="1" ${comun} value="${escapar(String(valor).replace(' ', 'T'))}">`;
      } else {
        const tipo = { correo: 'email', telefono: 'tel' }[c.tipo] || 'text';
        const modo = { dinero: 'inputmode="decimal"', entero: 'inputmode="numeric"' }[c.tipo] || '';
        const texto = c.tipo === 'dinero' ? String(valor).replace('.', ',') : valor;
        control = `<input type="${tipo}" ${modo} ${comun} value="${escapar(texto)}" autocomplete="off">`;
      }
      return `<div class="campo"><label for="c_${c.nombre}">${c.etiqueta}${c.requerido ? ' *' : ''}</label>
        ${control}<span class="error" id="e_${c.nombre}"></span></div>`;
    }).join('');
    $('dialogoFormulario').showModal();
  }

  function errores(mensaje, porCampo = {}) {
    $('errorFormulario').textContent = mensaje;
    $('errorFormulario').hidden = false;
    document.querySelectorAll('#campos .campo').forEach((campo) => {
      const control = campo.querySelector('input, select');
      const texto = porCampo[control.name] || '';
      campo.querySelector('.error').textContent = texto;
      control.setAttribute('aria-invalid', texto ? 'true' : 'false');
    });
    document.querySelector('#campos [aria-invalid="true"]')?.focus();
  }

  function aviso(mensaje, tipo = 'exito') {
    const div = document.createElement('div');
    div.className = `aviso ${tipo}`;
    div.textContent = mensaje;
    $('avisos').appendChild(div);
    setTimeout(() => div.remove(), tipo === 'fallo' ? 7000 : 3000);
  }

  function errorGrave(mensaje) {
    cabecera('No se ha podido iniciar', '');
    $('contenido').innerHTML = `<div class="alerta">${escapar(mensaje)}</div>`;
  }

  return { $, menu, panel, listado, tabla, formulario, errores, aviso, errorGrave };
})();
