const test = require('node:test');
const assert = require('node:assert/strict');
const { jsPDF } = require('jspdf');
const Calculos = require('../js/calculos.js');
const Datos = require('../js/datos.js');
const Factura = require('../js/factura.js');
const PDFFactura = require('../js/pdf.js');
const { facturaDeMuestra, lineaDeCatalogo } = require('./generar-ejemplo.js');

const bytes = (doc) => Buffer.from(doc.output('arraybuffer'));

test('la factura de muestra suma bien al centavo', () => {
  // 6×2.50 + 1×18.90 + 3×3.60 = 15.00 + 18.90 + 10.80 = 44.70 (IVA 15%); 2×28.00 − 5.00 = 51.00 (IVA 0%)
  const t = facturaDeMuestra().totales;
  assert.equal(t.impuestos[0].base, 4470);
  assert.equal(t.subtotal0, 5100);
  assert.equal(t.subtotal, 9570);
  assert.equal(t.iva, 671); // 44.70 × 15 % = 6.705 → 6.71
  assert.equal(t.total, 9570 + 671);
});

test('genera un PDF válido de una página con el número de factura', () => {
  const doc = PDFFactura.generar(jsPDF, facturaDeMuestra(7));
  const contenido = bytes(doc);
  assert.equal(contenido.subarray(0, 5).toString(), '%PDF-');
  assert.equal(doc.getNumberOfPages(), 1);
  assert.equal(facturaDeMuestra(7).numero, '001-001-000000007');
});

test('una factura larga se parte en varias páginas sin perder filas', () => {
  const lineas = Array.from({ length: 70 }, (_, i) => lineaDeCatalogo((i % 7) + 1, i + 1));
  const f = Factura.armar(Datos.empresa, {
    cliente: { nombre: 'Cliente de prueba', identificacion: '1710034065', direccion: '', telefono: '', correo: '' },
    lineas, propina: 0,
    pago: { codigo: '01', descripcion: 'Sin utilización del sistema financiero', plazo: 0, unidad: 'días' },
  }, 2, '2026-12-11');
  const doc = PDFFactura.generar(jsPDF, f);
  assert.ok(doc.getNumberOfPages() >= 2, 'debería ocupar más de una página');
  assert.equal(f.totales.detalle.length, 70);
});

test('una descripción larguísima no rompe el PDF', () => {
  const l = lineaDeCatalogo(1, 1);
  l.descripcion = 'Cuaderno universitario con espiral doble, tapa dura plastificada y hojas reciclables '.repeat(4);
  const f = Factura.armar(Datos.empresa, {
    cliente: { nombre: 'A'.repeat(200), identificacion: '1710034065', direccion: 'B'.repeat(200), telefono: '', correo: '' },
    lineas: [l], propina: 0,
    pago: { codigo: '01', descripcion: 'Sin utilización del sistema financiero', plazo: 0, unidad: 'días' },
  }, 3, '2026-12-11');
  const doc = PDFFactura.generar(jsPDF, f);
  assert.equal(bytes(doc).subarray(0, 5).toString(), '%PDF-');
});

test('fechaLegible y hoy', () => {
  assert.equal(PDFFactura.fechaLegible('2026-12-11'), '11/12/2026');
  assert.equal(Factura.hoy(new Date(2026, 11, 5, 23, 59)), '2026-12-05');
  assert.equal(Calculos.dinero(f0()), '$0.00');
  function f0() { return 0; }
});
