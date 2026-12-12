/*
 * Cálculos y validaciones de la factura.
 * Todo el dinero se maneja en centavos (enteros) para no arrastrar errores de coma flotante:
 * en JavaScript 0.1 + 0.2 da 0.30000000000000004, y una factura no puede tener esa diferencia.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Calculos = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Redondea al entero más cercano (mitades hacia arriba), corrigiendo el ruido de la coma flotante. */
  function redondear(numero) {
    return Math.round(parseFloat(Number(numero).toPrecision(12)));
  }

  function aCentavos(dolares) {
    return redondear(Number(dolares) * 100);
  }

  function dinero(centavos) {
    const negativo = centavos < 0;
    const texto = (Math.abs(centavos) / 100).toFixed(2);
    return (negativo ? '-$' : '$') + texto;
  }

  function numeroFactura(establecimiento, puntoEmision, secuencial) {
    return `${establecimiento}-${puntoEmision}-${String(secuencial).padStart(9, '0')}`;
  }

  /** Valor de una línea: cantidad × precio unitario, menos el descuento. Todo en centavos. */
  function calcularLinea(linea) {
    const bruto = redondear(linea.cantidad * linea.precioUnitario);
    const subtotal = bruto - linea.descuento;
    return { ...linea, bruto, subtotal };
  }

  /**
   * Totales de la factura. El IVA se calcula sobre la base de cada tarifa y no línea por línea,
   * que es como lo declara el SRI y evita diferencias de centavos al sumar redondeos.
   */
  function calcularTotales(lineas, propina = 0) {
    const detalle = lineas.map(calcularLinea);
    const basePorTarifa = new Map();
    let descuento = 0;

    for (const l of detalle) {
      descuento += l.descuento;
      basePorTarifa.set(l.ivaPorcentaje, (basePorTarifa.get(l.ivaPorcentaje) || 0) + l.subtotal);
    }

    const subtotal = detalle.reduce((suma, l) => suma + l.subtotal, 0);
    const subtotal0 = basePorTarifa.get(0) || 0;

    const impuestos = [...basePorTarifa.entries()]
      .filter(([porcentaje]) => porcentaje > 0)
      .sort((a, b) => a[0] - b[0])
      .map(([porcentaje, base]) => ({ porcentaje, base, valor: redondear((base * porcentaje) / 100) }));

    const iva = impuestos.reduce((suma, i) => suma + i.valor, 0);
    const total = subtotal + iva + propina;

    return { detalle, subtotal, subtotal0, impuestos, iva, descuento, propina, total };
  }

  /** Cédula (10 dígitos) con el algoritmo módulo 10 del Registro Civil. */
  function cedulaValida(cedula) {
    if (!/^\d{10}$/.test(cedula)) return false;
    const provincia = Number(cedula.slice(0, 2));
    if (!((provincia >= 1 && provincia <= 24) || provincia === 30)) return false;
    if (Number(cedula[2]) > 5) return false;

    let suma = 0;
    for (let i = 0; i < 9; i++) {
      let valor = Number(cedula[i]) * (i % 2 === 0 ? 2 : 1);
      if (valor > 9) valor -= 9;
      suma += valor;
    }
    const verificador = (10 - (suma % 10)) % 10;
    return verificador === Number(cedula[9]);
  }

  /** Acepta cédula, RUC de persona natural (cédula + 001) y consumidor final. */
  function identificacionValida(valor) {
    if (valor === '9999999999999') return true;
    if (/^\d{10}$/.test(valor)) return cedulaValida(valor);
    if (/^\d{13}$/.test(valor)) return cedulaValida(valor.slice(0, 10)) && /^\d{3}$/.test(valor.slice(10)) && valor.slice(10) !== '000';
    return false;
  }

  function correoValido(valor) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor);
  }

  /** Devuelve una lista de mensajes de error; vacía si la factura se puede emitir. */
  function validarFactura(borrador) {
    const errores = [];
    const c = borrador.cliente;

    if (!c.nombre.trim()) errores.push({ campo: 'nombre', mensaje: 'Ingrese el nombre o razón social del cliente.' });
    if (!c.identificacion.trim()) {
      errores.push({ campo: 'identificacion', mensaje: 'Ingrese la cédula o el RUC del cliente.' });
    } else if (!identificacionValida(c.identificacion.trim())) {
      errores.push({ campo: 'identificacion', mensaje: 'La cédula o el RUC no es válido. Revise los dígitos.' });
    }
    if (c.correo.trim() && !correoValido(c.correo.trim())) {
      errores.push({ campo: 'correo', mensaje: 'El correo no tiene un formato válido.' });
    }
    if (c.telefono.trim() && !/^[0-9+\s()-]{7,15}$/.test(c.telefono.trim())) {
      errores.push({ campo: 'telefono', mensaje: 'El teléfono solo puede llevar números, espacios, + y guiones (7 a 15 caracteres).' });
    }

    if (borrador.lineas.length === 0) {
      errores.push({ campo: 'lineas', mensaje: 'Agregue al menos un producto a la factura.' });
    }
    borrador.lineas.forEach((l, i) => {
      const n = i + 1;
      if (!(l.cantidad > 0) || !Number.isInteger(l.cantidad)) {
        errores.push({ campo: 'lineas', mensaje: `Línea ${n}: la cantidad debe ser un número entero mayor que cero.` });
      }
      if (!Number.isFinite(l.descuento) || l.descuento < 0) {
        errores.push({ campo: 'lineas', mensaje: `Línea ${n}: el descuento debe ser un valor de cero en adelante.` });
      } else if (l.descuento > redondear(l.cantidad * l.precioUnitario)) {
        errores.push({ campo: 'lineas', mensaje: `Línea ${n}: el descuento no puede superar el valor de la línea.` });
      }
    });

    if (!Number.isFinite(borrador.propina) || borrador.propina < 0) errores.push({ campo: 'propina', mensaje: 'La propina debe ser un valor de cero en adelante.' });
    if (!Number.isInteger(borrador.pago.plazo) || borrador.pago.plazo < 0) errores.push({ campo: 'plazo', mensaje: 'El plazo debe ser un número entero de días, desde cero.' });

    return errores;
  }

  return { redondear, aCentavos, dinero, numeroFactura, calcularLinea, calcularTotales, cedulaValida, identificacionValida, correoValido, validarFactura };
});
