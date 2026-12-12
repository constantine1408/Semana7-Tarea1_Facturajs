/*
 * Datos de ejemplo: la empresa emisora, el catálogo de productos y las formas de pago.
 * Los precios están en dólares; calculos.js los convierte a centavos.
 * Los códigos de forma de pago son los de la tabla del SRI.
 * La tarifa general de IVA se define una sola vez para cambiarla en un solo lugar.
 */
(function (raiz, fabrica) {
  const api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Datos = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IVA_GENERAL = 15;

  const empresa = {
    nombreComercial: 'LIBRERÍA EL SABER',
    razonSocial: 'Distribuidora El Saber Cía. Ltda.',
    ruc: '1790000000001',
    direccion: 'Av. Cevallos y Mera, Ambato - Ecuador',
    telefono: '032 500 100',
    correo: 'ventas@elsaber.example',
    obligadoContabilidad: 'SÍ',
    ambiente: 'PRUEBAS',
    tipoEmision: 'NORMAL',
    establecimiento: '001',
    puntoEmision: '001',
  };

  const productos = [
    { id: 1, codigo: 'P001', descripcion: 'Cuaderno universitario 100 hojas', precio: 2.5, ivaPorcentaje: IVA_GENERAL },
    { id: 2, codigo: 'P002', descripcion: 'Resma de papel A4 (500 hojas)', precio: 4.8, ivaPorcentaje: IVA_GENERAL },
    { id: 3, codigo: 'P003', descripcion: 'Esferos azules (caja de 12)', precio: 3.6, ivaPorcentaje: IVA_GENERAL },
    { id: 4, codigo: 'P004', descripcion: 'Calculadora científica', precio: 18.9, ivaPorcentaje: IVA_GENERAL },
    { id: 5, codigo: 'P005', descripcion: 'Mochila escolar', precio: 24.5, ivaPorcentaje: IVA_GENERAL },
    { id: 6, codigo: 'P006', descripcion: 'Libro: Introducción a la programación', precio: 28, ivaPorcentaje: 0 },
    { id: 7, codigo: 'P007', descripcion: 'Libro: Matemáticas de bachillerato', precio: 22, ivaPorcentaje: 0 },
  ];

  const formasPago = [
    { codigo: '01', descripcion: 'Sin utilización del sistema financiero' },
    { codigo: '16', descripcion: 'Tarjeta de débito' },
    { codigo: '19', descripcion: 'Tarjeta de crédito' },
    { codigo: '20', descripcion: 'Otros con utilización del sistema financiero (transferencia)' },
  ];

  return { IVA_GENERAL, empresa, productos, formasPago };
});
