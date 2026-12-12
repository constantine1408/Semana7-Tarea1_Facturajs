# Generador de facturas en JavaScript

Semana 7, Tarea 1. Aplicación web que arma una factura, calcula sus totales y genera el reporte en PDF con JavaScript. Parte del ejercicio de clase (`Semana7` del repositorio de la materia), que mostraba facturas guardadas en MySQL y las descargaba en PDF con jsPDF. Esta versión cambia el enfoque: en lugar de leer facturas de una base de datos, permite emitir facturas nuevas desde un formulario, validarlas y guardarlas en el navegador.

![Vista general](docs/capturas/04-factura-generada.png)

## Qué hace

- Pide los datos del cliente y valida la cédula o el RUC con el algoritmo módulo 10 del Registro Civil, además del correo y el teléfono.
- Permite agregar y quitar productos del catálogo, con cantidad y descuento por línea.
- Calcula subtotales, IVA, propina y total, y los muestra en una vista previa que se actualiza mientras se escribe.
- Genera el PDF de la factura (`Factura-001-001-000000001.pdf`) con el mismo diseño de la vista previa: encabezado de la empresa, datos del cliente, detalle, totales y forma de pago.
- Si el detalle no cabe en una página, el PDF continúa en la siguiente y repite la cabecera de la tabla.
- Imprime la vista previa; la hoja de estilos de impresión oculta el formulario y deja solo la factura.
- Guarda las facturas emitidas en el historial del navegador (`localStorage`) y permite volver a descargar su PDF o eliminarlas.

## Cómo usarla

No hace falta servidor, base de datos ni internet. Abra `index.html` con doble clic en Chrome, Edge o Firefox.

1. Pulse "Cargar datos de ejemplo" o llene el formulario.
2. Revise la vista previa.
3. Pulse "Generar factura en PDF". El archivo se descarga y la factura queda en el historial.

La numeración sigue desde 001-001-000000001 y se guarda en el navegador. Si borra los datos del sitio, vuelve a empezar.

### Facturas de ejemplo

PDF generados con el mismo código de la aplicación (los datos de los clientes son ficticios):

- [Factura 001-001-000000001](docs/ejemplo/Factura-001-001-000000001.pdf): datos de ejemplo de la aplicación, pago por transferencia, total $102.41.
- [Factura 001-001-000000002](docs/ejemplo/Factura-001-001-000000002.pdf): cliente Edwin Sánchez, pago en efectivo, total $75.78.

## Cómo se calcula

El dinero se maneja en centavos enteros. En JavaScript `0.1 + 0.2` da `0.30000000000000004`, y una factura no puede arrastrar esa diferencia. Los precios se convierten a centavos al entrar y se vuelven a dólares solo al mostrarlos.

- Subtotal de una línea: cantidad × precio unitario − descuento.
- IVA: se calcula sobre la suma de las bases de cada tarifa, no línea por línea. Con tres líneas de $0.10 al 15 %, el cálculo por línea daría 6 centavos de IVA y el cálculo sobre la base da 5 (0.30 × 15 % = 4.5, que sube a 5). Sumar redondeos individuales produce diferencias de centavos con el total declarado.
- Los redondeos van de mitad hacia arriba: $44.70 × 15 % = $6.705 se factura como $6.71.
- La propina se suma al total y no paga IVA.
- Total: subtotal sin impuestos + IVA + propina.

La tarifa general de IVA está en `js/datos.js` (`IVA_GENERAL = 15`). Confirme que coincida con la tarifa vigente antes de usar otros valores.

## Estructura

```
index.html            página con el formulario, la vista previa y el historial
css/estilos.css       estilos, diseño para móvil y hoja de impresión
js/calculos.js        centavos, totales, IVA y validaciones (cédula, RUC, correo)
js/datos.js           empresa emisora, catálogo de productos y formas de pago
js/factura.js         arma la factura final a partir del borrador
js/pdf.js             dibuja el PDF con jsPDF
js/app.js             interfaz: formulario, vista previa, historial
lib/jspdf.umd.min.js  jsPDF 4.2.1 (licencia MIT), incluido para que funcione sin internet
tests/                pruebas unitarias, generador del PDF de ejemplo y prueba en navegador
docs/                 capturas y un PDF de ejemplo
```

Los módulos de `js/` no dependen del navegador. `pdf.js` recibe la clase jsPDF como parámetro, así que el mismo código genera el PDF en la página y en las pruebas con Node.

## Cambiar los datos

Todo lo que cambia de una empresa a otra está en `js/datos.js`: razón social, RUC, dirección, establecimiento, punto de emisión, productos con su precio y su IVA, y formas de pago. Los códigos de forma de pago son los de la tabla del SRI. Los datos de la empresa son ficticios y el PDF lleva la leyenda "Documento de prueba sin validez tributaria".

## Pruebas

Requisitos: Node 20 o superior para las pruebas unitarias. La prueba en navegador necesita además Python con Playwright y `pdftotext`.

```bash
npm install                    # solo para las pruebas; la aplicación no lo necesita
npm test                       # 20 pruebas unitarias
npm run ejemplo                # genera docs/ejemplo/Factura-001-001-000000001.pdf

pip install playwright && playwright install chromium
python tests/e2e.py            # 46 comprobaciones en un navegador real
```

Las pruebas unitarias cubren los redondeos, el IVA por tarifa, la propina, las cédulas válidas e inválidas, cada regla de validación, y la generación del PDF con una factura de 70 líneas que debe partirse en varias páginas.

La prueba en navegador abre `index.html` como archivo, recorre el flujo completo y lee el texto de los PDF descargados para comprobar números de factura, cliente y totales. También verifica que un nombre con HTML (`<img onerror=...>`) se muestre como texto, que el historial sobreviva a recargar la página, que la impresión deje solo la factura y que la página no tenga scroll horizontal en un móvil de 390 px.

### Qué se probó y qué no

Las pruebas corrieron en Chromium sobre Linux. No se probó en Windows, Edge ni Firefox; el código no usa nada específico de un navegador, pero conviene abrirla una vez en el equipo donde se va a presentar. La validación de la cédula sigue el algoritmo público, pero no consulta ningún registro, así que acepta cédulas con dígitos correctos aunque no pertenezcan a nadie.

## Límites

- No hay servidor: el historial vive en el navegador y no se comparte entre equipos.
- No hay firma electrónica ni autorización del SRI. Es un reporte de práctica, no un comprobante electrónico válido.
- La cantidad de cada producto es entera.

## Uso de inteligencia artificial

En este proyecto usé un asistente de IA (Claude Code, de Anthropic) como apoyo.

### Trabajo realizado por el estudiante (Edwin Sánchez)

Analicé el enunciado de la actividad y el ejercicio de clase de la Semana 7 (facturas guardadas en MySQL y descargadas en PDF con jsPDF) y definí los requisitos del sistema: emitir facturas nuevas desde un formulario, validar los datos del cliente, calcular el IVA y los totales, generar el PDF y guardar el historial en el navegador.

También probé el sistema desde el navegador. Antes de entregar revisé cómo funcionaba la aplicación y el resultado final.

### Actividades desarrolladas con apoyo de inteligencia artificial

La publicación del proyecto en GitHub y algunas pruebas que hicimos en conjunto: la ejecución de las pruebas unitarias en mi equipo y la generación de una factura de ejemplo con datos que yo proporcioné.

