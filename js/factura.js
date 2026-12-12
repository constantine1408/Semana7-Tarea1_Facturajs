/*
 * Arma la factura final (el "snapshot") a partir del borrador que llena el usuario.
 * Guarda descripciones y precios tal como estaban al emitir, así un cambio posterior
 * en el catálogo no altera facturas ya generadas.
 */
(function (raiz, fabrica) {
  const api = fabrica(typeof module === 'object' && module.exports ? require('./calculos.js') : raiz.Calculos);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Factura = api;
})(typeof self !== 'undefined' ? self : this, function (Calculos) {
  'use strict';

  /**
   * borrador = { cliente, lineas: [{codigo, descripcion, cantidad, precioUnitario, descuento, ivaPorcentaje}],
   *              propina, pago: {codigo, descripcion, plazo, unidad} }
   * Los importes de las líneas y la propina vienen en centavos.
   */
  function armar(empresa, borrador, secuencial, fechaEmision) {
    const totales = Calculos.calcularTotales(borrador.lineas, borrador.propina);
    return {
      numero: Calculos.numeroFactura(empresa.establecimiento, empresa.puntoEmision, secuencial),
      secuencial,
      fechaEmision,
      estado: 'EMITIDA',
      empresa: { ...empresa },
      cliente: {
        nombre: borrador.cliente.nombre.trim(),
        identificacion: borrador.cliente.identificacion.trim(),
        direccion: borrador.cliente.direccion.trim(),
        telefono: borrador.cliente.telefono.trim(),
        correo: borrador.cliente.correo.trim(),
      },
      totales,
      pago: { ...borrador.pago },
    };
  }

  /** Fecha local en formato AAAA-MM-DD (toISOString usaría UTC y podría dar el día siguiente de noche). */
  function hoy(fecha = new Date()) {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }

  return { armar, hoy };
});
