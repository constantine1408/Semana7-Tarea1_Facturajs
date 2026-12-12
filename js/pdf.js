/*
 * Genera el PDF de la factura con jsPDF.
 * Recibe la clase jsPDF como parámetro: en el navegador es window.jspdf.jsPDF y en Node
 * (pruebas y script de ejemplo) es require('jspdf').jsPDF. Así el mismo código corre en los dos.
 */
(function (raiz, fabrica) {
  const api = fabrica(typeof module === 'object' && module.exports ? require('./calculos.js') : raiz.Calculos);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.PDFFactura = api;
})(typeof self !== 'undefined' ? self : this, function (Calculos) {
  'use strict';

  const { dinero } = Calculos;

  const COLOR_PRINCIPAL = [15, 76, 92];
  const COLOR_FONDO = [238, 244, 246];
  const COLOR_TEXTO = [34, 34, 34];
  const MARGEN = 15;
  const ANCHO = 180;
  const LIMITE_INFERIOR = 272;

  function fechaLegible(iso) {
    const [anio, mes, dia] = iso.substring(0, 10).split('-');
    return `${dia}/${mes}/${anio}`;
  }

  function generar(JsPDF, f) {
    const doc = new JsPDF({ unit: 'mm', format: 'a4' });
    let y = 15;

    doc.setDrawColor(190, 200, 205);
    doc.setLineWidth(0.2);

    const nuevaPaginaSiHaceFalta = (alto) => {
      if (y + alto > LIMITE_INFERIOR) {
        doc.addPage();
        y = 15;
        return true;
      }
      return false;
    };

    const texto = (valor, x, yy, opciones) => doc.text(String(valor ?? ''), x, yy, opciones);

    const subtitulo = (titulo) => {
      nuevaPaginaSiHaceFalta(30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...COLOR_PRINCIPAL);
      texto(titulo, MARGEN, y);
      y += 4;
    };

    const cabeceraTabla = (columnas) => {
      doc.setFillColor(...COLOR_PRINCIPAL);
      doc.rect(MARGEN, y, ANCHO, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      let x = MARGEN;
      for (const c of columnas) {
        texto(c.titulo, x + c.ancho / 2, y + 5.3, { align: 'center' });
        x += c.ancho;
      }
      y += 8;
    };

    /** Tabla que parte en otra página (repitiendo la cabecera) y ajusta el alto de la fila al texto largo. */
    const tabla = (columnas, filas) => {
      nuevaPaginaSiHaceFalta(8 + 8);
      cabeceraTabla(columnas);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      for (const fila of filas) {
        const lineas = fila.map((celda, i) => doc.splitTextToSize(String(celda), columnas[i].ancho - 4));
        const alto = Math.max(7.5, Math.max(...lineas.map((l) => l.length)) * 4 + 3.5);

        if (nuevaPaginaSiHaceFalta(alto)) cabeceraTabla(columnas);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...COLOR_TEXTO);

        let x = MARGEN;
        lineas.forEach((partes, i) => {
          const c = columnas[i];
          const alinear = c.alinear || 'center';
          const tx = alinear === 'left' ? x + 2 : alinear === 'right' ? x + c.ancho - 2 : x + c.ancho / 2;
          texto(partes, tx, y + 5, { align: alinear });
          doc.rect(x, y, c.ancho, alto);
          x += c.ancho;
        });
        y += alto;
      }
      y += 6;
    };

    // ---------- 1. Encabezado: empresa a la izquierda, datos de la factura a la derecha ----------
    doc.rect(MARGEN, y, 90, 50);
    doc.rect(MARGEN + 90, y, 90, 50);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...COLOR_PRINCIPAL);
    texto(f.empresa.nombreComercial, MARGEN + 5, y + 9);

    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_TEXTO);
    texto(f.empresa.razonSocial, MARGEN + 5, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const direccion = doc.splitTextToSize('Dirección: ' + f.empresa.direccion, 80);
    texto(direccion, MARGEN + 5, y + 22);
    const bajada = (direccion.length - 1) * 4;
    texto('Teléfono: ' + f.empresa.telefono, MARGEN + 5, y + 27 + bajada);
    texto('Correo: ' + f.empresa.correo, MARGEN + 5, y + 32 + bajada);
    texto('Obligado a llevar contabilidad: ' + f.empresa.obligadoContabilidad, MARGEN + 5, y + 37 + bajada);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...COLOR_PRINCIPAL);
    texto('FACTURA', MARGEN + 95, y + 9);

    const datos = [
      ['RUC:', f.empresa.ruc],
      ['No.:', f.numero],
      ['Emisión:', fechaLegible(f.fechaEmision)],
      ['Ambiente:', f.empresa.ambiente],
      ['Tipo emisión:', f.empresa.tipoEmision],
      ['Estado:', f.estado],
    ];
    let yd = y + 16;
    doc.setFontSize(9);
    doc.setTextColor(...COLOR_TEXTO);
    for (const [etiqueta, valor] of datos) {
      doc.setFont('helvetica', 'bold');
      texto(etiqueta, MARGEN + 95, yd);
      doc.setFont('helvetica', 'normal');
      texto(valor, MARGEN + 125, yd);
      yd += 5;
    }
    y += 58;

    // ---------- 2. Cliente ----------
    subtitulo('Datos del cliente');

    const celda = (etiqueta, valor, x, ancho) => {
      doc.setFillColor(...COLOR_FONDO);
      doc.rect(x, y, 28, 8, 'FD');
      doc.rect(x + 28, y, ancho - 28, 8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLOR_TEXTO);
      texto(etiqueta, x + 2, y + 5.3);
      doc.setFont('helvetica', 'normal');
      const recortado = doc.splitTextToSize(String(valor || '-'), ancho - 32)[0];
      texto(recortado, x + 30, y + 5.3);
    };

    celda('Cliente:', f.cliente.nombre, MARGEN, 90);
    celda('Identificación:', f.cliente.identificacion, MARGEN + 90, 90);
    y += 8;
    celda('Dirección:', f.cliente.direccion, MARGEN, 90);
    celda('Teléfono:', f.cliente.telefono, MARGEN + 90, 90);
    y += 8;
    celda('Correo:', f.cliente.correo, MARGEN, 180);
    y += 14;

    // ---------- 3. Detalle ----------
    subtitulo('Detalle de factura');
    tabla(
      [
        { titulo: 'Código', ancho: 18 },
        { titulo: 'Descripción', ancho: 62, alinear: 'left' },
        { titulo: 'Cant.', ancho: 16 },
        { titulo: 'P. unitario', ancho: 26, alinear: 'right' },
        { titulo: 'Descuento', ancho: 26, alinear: 'right' },
        { titulo: 'Subtotal', ancho: 32, alinear: 'right' },
      ],
      f.totales.detalle.map((d) => [d.codigo, d.descripcion, String(d.cantidad), dinero(d.precioUnitario), dinero(d.descuento), dinero(d.subtotal)])
    );

    // ---------- 4. Totales ----------
    const filasTotales = [];
    for (const imp of f.totales.impuestos) filasTotales.push([`Subtotal IVA ${imp.porcentaje}%`, dinero(imp.base)]);
    filasTotales.push(['Subtotal IVA 0%', dinero(f.totales.subtotal0)]);
    filasTotales.push(['Subtotal sin impuestos', dinero(f.totales.subtotal)]);
    filasTotales.push(['Descuento', dinero(f.totales.descuento)]);
    for (const imp of f.totales.impuestos) filasTotales.push([`IVA ${imp.porcentaje}%`, dinero(imp.valor)]);
    filasTotales.push(['Propina', dinero(f.totales.propina)]);

    nuevaPaginaSiHaceFalta(filasTotales.length * 7 + 14);
    const xt = MARGEN + ANCHO - 85;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_TEXTO);
    for (const [etiqueta, valor] of filasTotales) {
      doc.rect(xt, y, 85, 7);
      texto(etiqueta, xt + 2, y + 4.8);
      texto(valor, xt + 83, y + 4.8, { align: 'right' });
      y += 7;
    }
    doc.setFillColor(...COLOR_PRINCIPAL);
    doc.rect(xt, y, 85, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    texto('VALOR TOTAL', xt + 2, y + 5.5);
    texto(dinero(f.totales.total), xt + 83, y + 5.5, { align: 'right' });
    y += 20;

    // ---------- 5. Forma de pago ----------
    subtitulo('Forma de pago');
    tabla(
      [
        { titulo: 'Forma de pago', ancho: 100, alinear: 'left' },
        { titulo: 'Valor', ancho: 40, alinear: 'right' },
        { titulo: 'Plazo', ancho: 40 },
      ],
      [[f.pago.descripcion, dinero(f.totales.total), `${f.pago.plazo} ${f.pago.unidad}`]]
    );

    // ---------- 6. Pie en todas las páginas ----------
    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      texto('Gracias por su compra. Documento de prueba sin validez tributaria.', 105, 285, { align: 'center' });
      texto(`Página ${p} de ${paginas}`, MARGEN + ANCHO, 290, { align: 'right' });
    }

    return doc;
  }

  return { generar, fechaLegible };
});
