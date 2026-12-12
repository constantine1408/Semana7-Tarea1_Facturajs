const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calculos.js');

const linea = (cantidad, precio, descuento = 0, iva = 15) => ({
  descripcion: 'x', cantidad, precioUnitario: C.aCentavos(precio), descuento: C.aCentavos(descuento), ivaPorcentaje: iva,
});

test('dinero en centavos: 0.1 + 0.2 no arrastra decimales', () => {
  assert.equal(C.aCentavos(0.1) + C.aCentavos(0.2), 30);
  assert.equal(C.dinero(30), '$0.30');
  assert.equal(C.dinero(0), '$0.00');
  assert.equal(C.dinero(123456), '$1234.56');
});

test('aCentavos redondea bien casos clásicos de coma flotante', () => {
  assert.equal(C.aCentavos(1.005), 101);
  assert.equal(C.aCentavos(19.99), 1999);
  assert.equal(C.aCentavos(4.35), 435);
});

test('totales con IVA 15%, base 0% y descuento', () => {
  // 4 cuadernos a 2.50 (IVA 15) = 10.00; 1 libro a 28.00 con 5.00 de descuento (IVA 0) = 23.00
  const t = C.calcularTotales([linea(4, 2.5), linea(1, 28, 5, 0)]);
  assert.equal(t.subtotal, 3300);
  assert.equal(t.subtotal0, 2300);
  assert.equal(t.descuento, 500);
  assert.deepEqual(t.impuestos, [{ porcentaje: 15, base: 1000, valor: 150 }]);
  assert.equal(t.iva, 150);
  assert.equal(t.total, 3450);
});

test('el total incluye la propina y no paga IVA sobre ella', () => {
  const t = C.calcularTotales([linea(1, 100)], C.aCentavos(5));
  assert.equal(t.iva, 1500);
  assert.equal(t.total, 10000 + 1500 + 500);
});

test('el IVA se calcula sobre la base de la tarifa, no línea por línea', () => {
  // Tres líneas de 0.10: por línea cada IVA daría 2 centavos (suma 6); sobre la base 0.30 son 4.5 → 5.
  const t = C.calcularTotales([linea(1, 0.1), linea(1, 0.1), linea(1, 0.1)]);
  assert.equal(t.subtotal, 30);
  assert.equal(t.iva, 5);
  assert.equal(t.total, 35);
});

test('redondeo de mitades hacia arriba', () => {
  assert.equal(C.calcularTotales([linea(1, 0.1)]).iva, 2); // 1.5 centavos → 2
  assert.equal(C.calcularTotales([linea(3, 0.33)]).iva, 15); // 0.99 × 15 % = 14.85 → 15
});

test('varias tarifas generan un impuesto por cada una', () => {
  const t = C.calcularTotales([linea(1, 100, 0, 15), linea(1, 200, 0, 5), linea(1, 50, 0, 0)]);
  assert.deepEqual(t.impuestos.map((i) => i.porcentaje), [5, 15]);
  assert.equal(t.iva, 1000 + 1500);
  assert.equal(t.total, 35000 + 2500);
});

test('factura vacía da todo en cero', () => {
  const t = C.calcularTotales([]);
  assert.equal(t.total, 0);
  assert.equal(t.iva, 0);
});

test('número de factura con secuencial de nueve dígitos', () => {
  assert.equal(C.numeroFactura('001', '001', 7), '001-001-000000007');
  assert.equal(C.numeroFactura('001', '002', 123456789), '001-002-123456789');
});

test('cédulas: válidas e inválidas', () => {
  assert.equal(C.cedulaValida('1710034065'), true); // cédula de ejemplo ampliamente usada en pruebas
  assert.equal(C.cedulaValida('1710034066'), false); // dígito verificador alterado
  assert.equal(C.cedulaValida('9910034065'), false); // provincia inexistente
  assert.equal(C.cedulaValida('171003406'), false); // nueve dígitos
  assert.equal(C.cedulaValida('17100340a5'), false);
});

test('identificación: RUC de persona natural y consumidor final', () => {
  assert.equal(C.identificacionValida('1710034065001'), true);
  assert.equal(C.identificacionValida('1710034065000'), false);
  assert.equal(C.identificacionValida('9999999999999'), true);
  assert.equal(C.identificacionValida('123'), false);
});

test('validarFactura detecta cada problema con su campo', () => {
  const borrador = {
    cliente: { nombre: ' ', identificacion: '123', correo: 'sin-arroba', telefono: 'abc' },
    lineas: [{ cantidad: 0, precioUnitario: 1000, descuento: 0, ivaPorcentaje: 15 }, { cantidad: 1, precioUnitario: 1000, descuento: 5000, ivaPorcentaje: 0 }],
    propina: -1,
    pago: { plazo: 0 },
  };
  const campos = C.validarFactura(borrador).map((e) => e.campo);
  assert.deepEqual([...new Set(campos)].sort(), ['correo', 'identificacion', 'lineas', 'nombre', 'propina', 'telefono']);
});

test('validarFactura acepta una factura correcta', () => {
  const borrador = {
    cliente: { nombre: 'Ana Pérez', identificacion: '1710034065', correo: 'ana@correo.com', telefono: '0999999999' },
    lineas: [linea(1, 10)],
    propina: 0,
    pago: { plazo: 0 },
  };
  assert.deepEqual(C.validarFactura(borrador), []);
});

test('validarFactura exige al menos un producto', () => {
  const borrador = { cliente: { nombre: 'Ana', identificacion: '1710034065', correo: '', telefono: '' }, lineas: [], propina: 0, pago: { plazo: 0 } };
  assert.equal(C.validarFactura(borrador)[0].campo, 'lineas');
});

test('validarFactura rechaza cantidades con decimales y valores que no son número', () => {
  const base = { cliente: { nombre: 'Ana', identificacion: '1710034065', correo: '', telefono: '' }, propina: 0, pago: { plazo: 0 } };
  const conCantidad = (cantidad) => C.validarFactura({ ...base, lineas: [{ cantidad, precioUnitario: 100, descuento: 0, ivaPorcentaje: 15 }] });
  assert.equal(conCantidad(1.5).length, 1);
  assert.equal(conCantidad(NaN).length, 1);
  const conDescuento = (descuento) => C.validarFactura({ ...base, lineas: [{ cantidad: 1, precioUnitario: 100, descuento, ivaPorcentaje: 15 }] });
  assert.equal(conDescuento(NaN).length, 1);
  assert.equal(C.validarFactura({ ...base, propina: NaN, lineas: [{ cantidad: 1, precioUnitario: 100, descuento: 0, ivaPorcentaje: 15 }] })[0].campo, 'propina');
  assert.equal(C.validarFactura({ ...base, pago: { plazo: 1.5 }, lineas: [{ cantidad: 1, precioUnitario: 100, descuento: 0, ivaPorcentaje: 15 }] })[0].campo, 'plazo');
});
