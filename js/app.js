/*
 * Interfaz del generador de facturas: lee el formulario, valida, muestra la vista previa,
 * genera el PDF y guarda el historial en localStorage.
 */
(function () {
  'use strict';

  const { Calculos, Datos, Factura, PDFFactura } = window;
  const { empresa, productos, formasPago } = Datos;
  const { dinero, aCentavos } = Calculos;

  const CLAVE_HISTORIAL = 'factura.historial';
  const CLAVE_SECUENCIAL = 'factura.secuencial';

  // ---------- Almacenamiento (con respaldo en memoria si localStorage no está disponible) ----------
  const memoria = {};

  function leer(clave, porDefecto) {
    try {
      const crudo = localStorage.getItem(clave);
      return crudo === null ? (clave in memoria ? memoria[clave] : porDefecto) : JSON.parse(crudo);
    } catch (e) {
      return clave in memoria ? memoria[clave] : porDefecto;
    }
  }

  function guardar(clave, valor) {
    memoria[clave] = valor;
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
    } catch (e) {
      /* sin almacenamiento: el historial dura solo mientras la página esté abierta */
    }
  }

  function siguienteSecuencial() {
    const n = Number(leer(CLAVE_SECUENCIAL, 1));
    return Number.isInteger(n) && n >= 1 ? n : 1;
  }

  // ---------- Utilidades de DOM (todo texto entra con textContent: nada de innerHTML con datos del usuario) ----------
  const $ = (selector) => document.querySelector(selector);

  function el(etiqueta, props = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(props)) {
      if (clave === 'class') nodo.className = valor;
      else if (clave === 'text') nodo.textContent = valor;
      else if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
      else if (valor === true) nodo.setAttribute(clave, '');
      else if (valor !== false && valor != null) nodo.setAttribute(clave, valor);
    }
    for (const hijo of hijos.flat()) nodo.append(hijo);
    return nodo;
  }

  // ---------- Estado del formulario ----------
  let lineas = [];
  const lineaNueva = () => ({ productoId: productos[0].id, cantidad: '1', descuento: '0' });
  const productoPorId = (id) => productos.find((p) => p.id === Number(id));

  const aNumero = (texto) => {
    const limpio = String(texto).trim().replace(',', '.');
    return limpio === '' ? 0 : Number(limpio);
  };

  function leerBorrador() {
    const forma = formasPago.find((f) => f.codigo === $('#forma-pago').value) || formasPago[0];
    return {
      cliente: {
        nombre: $('#nombre').value,
        identificacion: $('#identificacion').value,
        direccion: $('#direccion').value,
        telefono: $('#telefono').value,
        correo: $('#correo').value,
      },
      lineas: lineas.map((l) => {
        const p = productoPorId(l.productoId);
        return {
          codigo: p.codigo,
          descripcion: p.descripcion,
          cantidad: aNumero(l.cantidad),
          precioUnitario: aCentavos(p.precio),
          descuento: aCentavos(aNumero(l.descuento)),
          ivaPorcentaje: p.ivaPorcentaje,
        };
      }),
      propina: aCentavos(aNumero($('#propina').value)),
      pago: { codigo: forma.codigo, descripcion: forma.descripcion, plazo: aNumero($('#plazo').value), unidad: 'días' },
    };
  }

  /** Para la vista previa: un valor a medio escribir (vacío, con letras) cuenta como cero en lugar de romper los totales. */
  function sanear(borrador) {
    return {
      ...borrador,
      lineas: borrador.lineas.map((l) => {
        const cantidad = Number.isFinite(l.cantidad) && l.cantidad > 0 ? l.cantidad : 0;
        const bruto = Calculos.redondear(cantidad * l.precioUnitario);
        const descuento = Number.isFinite(l.descuento) && l.descuento >= 0 && l.descuento <= bruto ? l.descuento : 0;
        return { ...l, cantidad, descuento };
      }),
      propina: Number.isFinite(borrador.propina) && borrador.propina >= 0 ? borrador.propina : 0,
      pago: { ...borrador.pago, plazo: Number.isInteger(borrador.pago.plazo) && borrador.pago.plazo >= 0 ? borrador.pago.plazo : 0 },
    };
  }

  // ---------- Líneas de producto ----------
  function pintarLineas() {
    const cuerpo = $('#lineas');
    cuerpo.replaceChildren();
    lineas.forEach((linea, i) => {
      const celdaPrecio = el('td', { class: 'precio' });
      const celdaSubtotal = el('td', { class: 'subtotal' });

      const selector = el('select', { 'aria-label': `Producto de la línea ${i + 1}` },
        productos.map((p) => el('option', { value: p.id, text: `${p.descripcion} (${dinero(aCentavos(p.precio))}${p.ivaPorcentaje ? '' : ', sin IVA'})`, selected: p.id === linea.productoId })));
      selector.addEventListener('change', () => { linea.productoId = Number(selector.value); actualizarVista(); });

      const cantidad = el('input', { type: 'number', min: '1', step: '1', value: linea.cantidad, 'aria-label': `Cantidad de la línea ${i + 1}`, 'data-campo': 'cantidad' });
      cantidad.addEventListener('input', () => { linea.cantidad = cantidad.value; cantidad.removeAttribute('aria-invalid'); actualizarVista(); });

      const descuento = el('input', { type: 'number', min: '0', step: '0.01', value: linea.descuento, 'aria-label': `Descuento de la línea ${i + 1}`, 'data-campo': 'descuento' });
      descuento.addEventListener('input', () => { linea.descuento = descuento.value; descuento.removeAttribute('aria-invalid'); actualizarVista(); });

      const quitar = el('button', { type: 'button', class: 'boton boton--chico boton--peligro', text: 'Quitar', 'aria-label': `Quitar la línea ${i + 1}`,
        onclick: () => { lineas.splice(i, 1); pintarLineas(); actualizarVista(); } });

      celdaPrecio.setAttribute('data-label', 'P. unitario');
      celdaSubtotal.setAttribute('data-label', 'Subtotal');
      cuerpo.append(el('tr', {},
        el('td', { class: 'celda-producto' }, selector),
        el('td', { 'data-label': 'Cantidad' }, cantidad),
        celdaPrecio,
        el('td', { 'data-label': 'Descuento ($)' }, descuento),
        celdaSubtotal,
        el('td', { class: 'celda-quitar' }, quitar)));
    });
  }

  function actualizarCeldasDeLineas(borradorSano) {
    const filas = $('#lineas').children;
    borradorSano.lineas.forEach((l, i) => {
      if (!filas[i]) return;
      filas[i].querySelector('.precio').textContent = dinero(l.precioUnitario);
      filas[i].querySelector('.subtotal').textContent = dinero(Calculos.calcularLinea(l).subtotal);
    });
  }

  // ---------- Vista previa (es la misma que se imprime) ----------
  function vistaFactura(f, esBorrador) {
    const t = f.totales;
    const p = (texto) => el('p', { text: texto });
    const filaTotal = (etiqueta, valor, clase) => el('tr', { class: clase }, el('th', { scope: 'row', text: etiqueta }), el('td', { class: 'num', text: valor }));

    const filasTotales = [
      ...t.impuestos.map((i) => filaTotal(`Subtotal IVA ${i.porcentaje}%`, dinero(i.base))),
      filaTotal('Subtotal IVA 0%', dinero(t.subtotal0)),
      filaTotal('Subtotal sin impuestos', dinero(t.subtotal)),
      filaTotal('Descuento', dinero(t.descuento)),
      ...t.impuestos.map((i) => filaTotal(`IVA ${i.porcentaje}%`, dinero(i.valor))),
      filaTotal('Propina', dinero(t.propina)),
      filaTotal('VALOR TOTAL', dinero(t.total), 'total'),
    ];

    const detalle = t.detalle.length
      ? t.detalle.map((d) => el('tr', {},
          el('td', { text: d.codigo }), el('td', { text: d.descripcion }), el('td', { class: 'num', text: String(d.cantidad) }),
          el('td', { class: 'num', text: dinero(d.precioUnitario) }), el('td', { class: 'num', text: dinero(d.descuento) }), el('td', { class: 'num', text: dinero(d.subtotal) })))
      : [el('tr', {}, el('td', { colspan: '6', text: 'Sin productos todavía.' }))];

    return el('div', {},
      el('table', { class: 'encabezado' }, el('tbody', {}, el('tr', {},
        el('td', {}, el('h4', { text: f.empresa.nombreComercial }), el('p', {}, el('strong', { text: f.empresa.razonSocial })),
          p('Dirección: ' + f.empresa.direccion), p('Teléfono: ' + f.empresa.telefono), p('Correo: ' + f.empresa.correo),
          p('Obligado a llevar contabilidad: ' + f.empresa.obligadoContabilidad)),
        el('td', {}, el('h4', {}, 'FACTURA', esBorrador ? el('span', { class: 'borrador', text: 'Borrador' }) : ''),
          p('RUC: ' + f.empresa.ruc), p('No.: ' + f.numero), p('Emisión: ' + PDFFactura.fechaLegible(f.fechaEmision)),
          p('Ambiente: ' + f.empresa.ambiente), p('Tipo de emisión: ' + f.empresa.tipoEmision))))),
      el('h3', { text: 'Datos del cliente' }),
      el('table', { class: 'cliente' }, el('tbody', {},
        el('tr', {}, el('th', { text: 'Cliente' }), el('td', { text: f.cliente.nombre || '-' }), el('th', { text: 'Identificación' }), el('td', { text: f.cliente.identificacion || '-' })),
        el('tr', {}, el('th', { text: 'Dirección' }), el('td', { text: f.cliente.direccion || '-' }), el('th', { text: 'Teléfono' }), el('td', { text: f.cliente.telefono || '-' })),
        el('tr', {}, el('th', { text: 'Correo' }), el('td', { colspan: '3', text: f.cliente.correo || '-' })))),
      el('h3', { text: 'Detalle de factura' }),
      el('table', {},
        el('thead', {}, el('tr', {}, ['Código', 'Descripción', 'Cant.', 'P. unitario', 'Descuento', 'Subtotal'].map((c) => el('th', { scope: 'col', text: c })))),
        el('tbody', {}, detalle)),
      el('table', { class: 'totales' }, el('tbody', {}, filasTotales)),
      el('h3', { text: 'Forma de pago' }),
      el('table', {},
        el('thead', {}, el('tr', {}, ['Forma de pago', 'Valor', 'Plazo'].map((c) => el('th', { scope: 'col', text: c })))),
        el('tbody', {}, el('tr', {}, el('td', { text: f.pago.descripcion }), el('td', { class: 'num', text: dinero(t.total) }), el('td', { text: `${f.pago.plazo} ${f.pago.unidad}` })))),
      el('p', { class: 'pie', text: 'Gracias por su compra. Documento de prueba sin validez tributaria.' }));
  }

  function actualizarVista() {
    const sano = sanear(leerBorrador());
    const factura = Factura.armar(empresa, sano, siguienteSecuencial(), Factura.hoy());
    actualizarCeldasDeLineas(sano);
    $('#vista-factura').replaceChildren(vistaFactura(factura, true));
  }

  // ---------- Mensajes ----------
  const CAMPOS = { nombre: '#nombre', identificacion: '#identificacion', direccion: '#direccion', telefono: '#telefono', correo: '#correo', propina: '#propina', plazo: '#plazo' };

  function limpiarMarcas() {
    document.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
  }

  function mostrarErrores(errores) {
    limpiarMarcas();
    const caja = $('#errores');
    if (errores.length === 0) {
      caja.hidden = true;
      caja.replaceChildren();
      return;
    }
    $('#exito').hidden = true;
    caja.replaceChildren(el('strong', { text: 'Revise estos datos antes de generar la factura:' }), el('ul', {}, errores.map((e) => el('li', { text: e.mensaje }))));
    caja.hidden = false;

    let primero = null;
    for (const e of errores) {
      const nodo = CAMPOS[e.campo] && $(CAMPOS[e.campo]);
      if (nodo) { nodo.setAttribute('aria-invalid', 'true'); primero = primero || nodo; }
    }
    // Marca también las celdas de las líneas con problema
    errores.filter((e) => e.campo === 'lineas').forEach((e) => {
      const n = Number((/Línea (\d+)/.exec(e.mensaje) || [])[1]);
      const fila = $('#lineas').children[n - 1];
      if (!fila) return;
      const campo = /cantidad/.test(e.mensaje) ? 'cantidad' : 'descuento';
      const input = fila.querySelector(`[data-campo="${campo}"]`);
      input.setAttribute('aria-invalid', 'true');
      primero = primero || input;
    });
    (primero || caja).scrollIntoView?.({ block: 'center' });
    if (primero) primero.focus();
  }

  function mostrarExito(texto) {
    const caja = $('#exito');
    caja.textContent = texto;
    caja.hidden = false;
  }

  // ---------- Historial ----------
  function pintarHistorial() {
    const lista = leer(CLAVE_HISTORIAL, []).slice().reverse();
    $('#historial-vacio').hidden = lista.length > 0;
    $('#tabla-historial').hidden = lista.length === 0;

    $('#historial').replaceChildren(...lista.map((f) => {
      const eliminar = el('button', { type: 'button', class: 'boton boton--chico boton--peligro', text: 'Eliminar' });
      let armado = false;
      eliminar.addEventListener('click', () => {
        if (!armado) {
          armado = true;
          eliminar.textContent = '¿Seguro?';
          setTimeout(() => { armado = false; eliminar.textContent = 'Eliminar'; }, 3000);
          return;
        }
        guardar(CLAVE_HISTORIAL, leer(CLAVE_HISTORIAL, []).filter((x) => x.numero !== f.numero));
        pintarHistorial();
      });
      return el('tr', {},
        el('td', { text: f.numero }), el('td', { text: PDFFactura.fechaLegible(f.fechaEmision) }), el('td', { text: f.cliente.nombre }), el('td', { text: dinero(f.totales.total) }),
        el('td', {}, el('div', { class: 'acciones-fila' },
          el('button', { type: 'button', class: 'boton boton--chico', text: 'Descargar PDF', 'aria-label': `Descargar el PDF de la factura ${f.numero}`, onclick: () => descargar(f) }),
          eliminar)));
    }));
  }

  function descargar(factura) {
    const doc = PDFFactura.generar(window.jspdf.jsPDF, factura);
    doc.save(`Factura-${factura.numero}.pdf`);
  }

  // ---------- Acciones ----------
  function limpiarFormulario() {
    for (const id of ['#nombre', '#identificacion', '#direccion', '#telefono', '#correo']) $(id).value = '';
    $('#propina').value = '0';
    $('#plazo').value = '0';
    $('#forma-pago').selectedIndex = 0;
    lineas = [lineaNueva()];
    limpiarMarcas();
    pintarLineas();
    actualizarVista();
  }

  function cargarEjemplo() {
    $('#nombre').value = 'María Fernanda Salazar';
    $('#identificacion').value = '1710034065';
    $('#direccion').value = 'Calle Bolívar y Montalvo, Ambato';
    $('#telefono').value = '0991234567';
    $('#correo').value = 'maria.salazar@correo.example';
    $('#forma-pago').value = '20';
    $('#plazo').value = '0';
    $('#propina').value = '0';
    lineas = [
      { productoId: 1, cantidad: '6', descuento: '0' },
      { productoId: 4, cantidad: '1', descuento: '0' },
      { productoId: 6, cantidad: '2', descuento: '5' },
      { productoId: 3, cantidad: '3', descuento: '0' },
    ];
    mostrarErrores([]);
    pintarLineas();
    actualizarVista();
  }

  function generar(evento) {
    evento.preventDefault();
    const borrador = leerBorrador();
    const errores = Calculos.validarFactura(borrador);
    mostrarErrores(errores);
    if (errores.length > 0) return;

    const secuencial = siguienteSecuencial();
    const factura = Factura.armar(empresa, borrador, secuencial, Factura.hoy());

    try {
      descargar(factura);
    } catch (error) {
      console.error(error);
      mostrarErrores([{ campo: 'pdf', mensaje: 'No se pudo generar el PDF. Recargue la página e inténtelo de nuevo.' }]);
      return;
    }

    guardar(CLAVE_HISTORIAL, [...leer(CLAVE_HISTORIAL, []), factura]);
    guardar(CLAVE_SECUENCIAL, secuencial + 1);
    limpiarFormulario();
    pintarHistorial();
    mostrarExito(`Factura ${factura.numero} generada por ${dinero(factura.totales.total)}. El PDF se descargó y quedó en el historial.`);
  }

  function imprimir() {
    const errores = Calculos.validarFactura(leerBorrador());
    mostrarErrores(errores);
    if (errores.length === 0) window.print();
  }

  // ---------- Arranque ----------
  function iniciar() {
    $('#forma-pago').append(...formasPago.map((f) => el('option', { value: f.codigo, text: f.descripcion })));
    lineas = [lineaNueva()];

    $('#form-factura').addEventListener('submit', generar);
    $('#form-factura').addEventListener('input', (e) => {
      if (e.target.id) e.target.removeAttribute('aria-invalid');
      actualizarVista();
    });
    $('#btn-agregar').addEventListener('click', () => { lineas.push(lineaNueva()); pintarLineas(); actualizarVista(); });
    $('#btn-limpiar').addEventListener('click', () => { $('#exito').hidden = true; mostrarErrores([]); limpiarFormulario(); });
    $('#btn-ejemplo').addEventListener('click', cargarEjemplo);
    $('#btn-imprimir').addEventListener('click', imprimir);

    pintarLineas();
    actualizarVista();
    pintarHistorial();
  }

  iniciar();
})();
