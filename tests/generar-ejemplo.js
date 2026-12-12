/* Genera docs/ejemplo/Factura-<numero>.pdf con datos de muestra: npm run ejemplo */
const fs = require('node:fs');
const path = require('node:path');
const { jsPDF } = require('jspdf');
const Calculos = require('../js/calculos.js');
const Datos = require('../js/datos.js');
const Factura = require('../js/factura.js');
const PDFFactura = require('../js/pdf.js');

function lineaDeCatalogo(id, cantidad, descuento = 0) {
  const p = Datos.productos.find((x) => x.id === id);
  return {
    codigo: p.codigo,
    descripcion: p.descripcion,
    cantidad,
    precioUnitario: Calculos.aCentavos(p.precio),
    descuento: Calculos.aCentavos(descuento),
    ivaPorcentaje: p.ivaPorcentaje,
  };
}

function facturaDeMuestra(secuencial = 1, fecha = '2026-12-11') {
  return Factura.armar(
    Datos.empresa,
    {
      cliente: {
        nombre: 'María Fernanda Salazar',
        identificacion: '1710034065',
        direccion: 'Calle Bolívar y Montalvo, Ambato',
        telefono: '0991234567',
        correo: 'maria.salazar@correo.example',
      },
      lineas: [lineaDeCatalogo(1, 6), lineaDeCatalogo(4, 1), lineaDeCatalogo(6, 2, 5), lineaDeCatalogo(3, 3)],
      propina: 0,
      pago: { codigo: '20', descripcion: 'Otros con utilización del sistema financiero (transferencia)', plazo: 0, unidad: 'días' },
    },
    secuencial,
    fecha
  );
}

module.exports = { facturaDeMuestra, lineaDeCatalogo };

if (require.main === module) {
  const f = facturaDeMuestra();
  const doc = PDFFactura.generar(jsPDF, f);
  const salida = path.join(__dirname, '..', 'docs', 'ejemplo', `Factura-${f.numero}.pdf`);
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  fs.writeFileSync(salida, Buffer.from(doc.output('arraybuffer')));
  console.log('PDF de ejemplo:', salida, '| total', Calculos.dinero(f.totales.total));
}
