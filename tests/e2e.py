"""Prueba de extremo a extremo con Playwright: abre index.html como archivo y recorre el flujo completo.
Uso: python tests/e2e.py   (requiere: pip install playwright && playwright install chromium, y pdftotext)"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, sys, re, tempfile

RAIZ = Path(__file__).resolve().parent.parent
URL = (RAIZ / "index.html").as_uri()
CAP = RAIZ / "docs" / "capturas"
CAP.mkdir(parents=True, exist_ok=True)
TMP = Path(tempfile.mkdtemp())
ok, fallos = 0, []


def check(nombre, condicion):
    global ok
    if condicion:
        ok += 1
        print("OK   ", nombre)
    else:
        fallos.append(nombre)
        print("FALLO", nombre)


def texto_pdf(ruta):
    return subprocess.run(["pdftotext", "-layout", str(ruta), "-"], capture_output=True, text=True).stdout


def descargar(pg, accion, nombre):
    with pg.expect_download() as d:
        accion()
    ruta = TMP / nombre
    d.value.save_as(ruta)
    return d.value.suggested_filename, ruta


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    pg = ctx.new_page()
    errores_js = []
    pg.on("pageerror", lambda e: errores_js.append(str(e)))
    pg.on("console", lambda m: errores_js.append(m.text) if m.type == "error" else None)
    dialogos = []
    pg.on("dialog", lambda d: (dialogos.append(d.message), d.dismiss()))

    pg.goto(URL)
    pg.wait_for_selector("#vista-factura table")

    # --- estado inicial
    check("al abrir hay una línea de producto y la vista previa dice Borrador", pg.locator("#lineas tr").count() == 1 and "Borrador" in pg.inner_text("#vista-factura"))
    check("el número previsto es 001-001-000000001", "001-001-000000001" in pg.inner_text("#vista-factura"))
    check("sin facturas emitidas se muestra el aviso y no la tabla", pg.is_visible("#historial-vacio") and not pg.is_visible("#tabla-historial"))
    check("los campos tienen etiqueta asociada", all(pg.locator(f"label[for={i}]").count() == 1 for i in ["nombre", "identificacion", "direccion", "telefono", "correo", "forma-pago", "plazo", "propina"]))
    pg.screenshot(path=str(CAP / "01-inicio.png"))

    # --- validación
    pg.click("#btn-generar")
    pg.wait_for_selector("#errores:not([hidden])")
    check("formulario vacío: pide nombre e identificación", "nombre o la razón social" in pg.inner_text("#errores") or "nombre o razón social" in pg.inner_text("#errores"))
    check("...y marca los campos con aria-invalid", pg.get_attribute("#nombre", "aria-invalid") == "true" and pg.get_attribute("#identificacion", "aria-invalid") == "true")
    check("...y deja el foco en el primer campo con error", pg.evaluate("document.activeElement.id") == "nombre")
    pg.fill("#nombre", "Ana"); pg.fill("#identificacion", "1710034066")
    pg.click("#btn-generar")
    check("cédula con dígito verificador mal: mensaje claro", "no es válido" in pg.inner_text("#errores"))
    pg.fill("#identificacion", "1710034065"); pg.fill("#correo", "sin-arroba"); pg.fill("#telefono", "abc")
    pg.click("#btn-generar")
    check("correo y teléfono inválidos se avisan", "correo" in pg.inner_text("#errores").lower() and "teléfono" in pg.inner_text("#errores").lower())
    pg.screenshot(path=str(CAP / "02-validacion.png"))
    check("no se generó ninguna factura con datos inválidos", not pg.is_visible("#tabla-historial"))

    # --- cantidades y descuentos mal escritos
    pg.fill("#correo", ""); pg.fill("#telefono", "")
    pg.fill("#lineas tr:first-child [data-campo=cantidad]", "1.5")
    pg.fill("#lineas tr:first-child [data-campo=descuento]", "999")
    pg.click("#btn-generar")
    msg = pg.inner_text("#errores")
    check("cantidad decimal y descuento mayor al valor se rechazan", "cantidad debe ser un número entero" in msg and "descuento no puede superar" in msg)
    check("...y se marcan en la propia línea", pg.get_attribute("#lineas tr:first-child [data-campo=cantidad]", "aria-invalid") == "true")
    check("escribir cantidades a medias no rompe la vista previa (sin NaN)", "NaN" not in pg.inner_text("#vista-factura"))

    # --- datos de ejemplo y totales en vivo
    pg.click("#btn-ejemplo")
    vista = pg.inner_text("#vista-factura")
    check("ejemplo: 4 líneas en el detalle", pg.locator("#lineas tr").count() == 4)
    check("ejemplo: subtotal IVA 15% = $44.70", re.search(r"Subtotal IVA 15%\s+\$44\.70", vista) is not None)
    check("ejemplo: subtotal IVA 0% = $51.00 con el descuento aplicado", re.search(r"Subtotal IVA 0%\s+\$51\.00", vista) is not None)
    check("ejemplo: IVA 15% = $6.71 (6.705 redondeado hacia arriba)", re.search(r"\nIVA 15%\s+\$6\.71", vista) is not None)
    check("ejemplo: total = $102.41", re.search(r"VALOR TOTAL\s+\$102\.41", vista) is not None)
    check("los errores anteriores desaparecen al cargar datos correctos", not pg.is_visible("#errores"))

    pg.fill("#lineas tr:first-child [data-campo=cantidad]", "10")
    check("cambiar una cantidad recalcula la vista al instante (10 × $2.50)", "$25.00" in pg.inner_text("#lineas tr:first-child") and re.search(r"Subtotal IVA 15%\s+\$54\.70", pg.inner_text("#vista-factura")) is not None)
    pg.fill("#lineas tr:first-child [data-campo=cantidad]", "6")
    pg.fill("#propina", "2.50")
    check("la propina suma al total sin pagar IVA", re.search(r"VALOR TOTAL\s+\$104\.91", pg.inner_text("#vista-factura")) is not None)
    pg.fill("#propina", "0")
    pg.screenshot(path=str(CAP / "03-formulario-lleno.png"), full_page=True)

    # --- generar PDF
    nombre, ruta = descargar(pg, lambda: pg.click("#btn-generar"), "f1.pdf")
    check("se descarga Factura-001-001-000000001.pdf", nombre == "Factura-001-001-000000001.pdf")
    t = texto_pdf(ruta)
    check("el PDF contiene número, cliente y cédula", "001-001-000000001" in t and "María Fernanda Salazar" in t and "1710034065" in t)
    check("el PDF contiene los totales correctos", re.search(r"VALOR TOTAL\s+\$102\.41", t) is not None and re.search(r"Subtotal IVA 15%\s+\$44\.70", t) is not None)
    check("el PDF contiene las 4 líneas del detalle", all(x in t for x in ["Cuaderno universitario", "Calculadora científica", "Libro: Introducción", "Esferos azules"]))
    check("tras generar: mensaje de éxito y formulario limpio", "001-001-000000001" in pg.inner_text("#exito") and pg.input_value("#nombre") == "")
    check("la factura queda en el historial con su total", pg.locator("#historial tr").count() == 1 and "$102.41" in pg.inner_text("#historial"))
    check("la siguiente factura se prevé como 000000002", "001-001-000000002" in pg.inner_text("#vista-factura"))
    pg.screenshot(path=str(CAP / "04-factura-generada.png"), full_page=True)

    # --- historial persiste y permite volver a descargar
    pg.reload(); pg.wait_for_selector("#vista-factura table")
    check("tras recargar, el historial se conserva", pg.locator("#historial tr").count() == 1)
    check("...y la numeración continúa en 000000002", "001-001-000000002" in pg.inner_text("#vista-factura"))
    nombre2, ruta2 = descargar(pg, lambda: pg.click("#historial button:has-text('Descargar PDF')"), "f1b.pdf")
    check("descargar de nuevo desde el historial da la misma factura", nombre2 == nombre and re.search(r"VALOR TOTAL\s+\$102\.41", texto_pdf(ruta2)) is not None)

    # --- segunda factura, sin productos y con texto malicioso
    pg.fill("#nombre", "<img src=x onerror=alert(1)>"); pg.fill("#identificacion", "1710034065001")
    pg.click("#lineas tr:first-child button:has-text('Quitar')")
    pg.click("#btn-generar")
    check("sin productos no se puede facturar", "al menos un producto" in pg.inner_text("#errores"))
    pg.click("#btn-agregar")
    check("agregar producto vuelve a dejar una línea", pg.locator("#lineas tr").count() == 1)
    pg.select_option("#lineas tr:first-child select", "6")
    pg.select_option("#forma-pago", "19"); pg.fill("#plazo", "30")
    check("el texto con HTML se muestra como texto, no se ejecuta", pg.locator("#vista-factura img").count() == 0 and "<img src=x" in pg.inner_text("#vista-factura"))
    nombre3, ruta3 = descargar(pg, lambda: pg.click("#btn-generar"), "f2.pdf")
    t3 = texto_pdf(ruta3)
    check("RUC de persona natural y plazo de 30 días van al PDF", nombre3 == "Factura-001-001-000000002.pdf" and "30 días" in t3 and "Tarjeta de crédito" in t3)
    check("libro sin IVA: total = $28.00 y sin línea de IVA 15%", re.search(r"VALOR TOTAL\s+\$28\.00", t3) is not None and "IVA 15%" not in t3)
    check("sin elementos HTML inyectados en el historial", pg.locator("#historial img").count() == 0 and pg.locator("#historial tr").count() == 2)
    check("el historial muestra la más reciente primero", pg.locator("#historial tr").first.inner_text().startswith("001-001-000000002"))

    # --- eliminar con confirmación en dos pasos
    pg.click("#historial tr:first-child button:has-text('Eliminar')")
    check("el primer clic en Eliminar solo pide confirmar", pg.locator("#historial tr").count() == 2 and "¿Seguro?" in pg.inner_text("#historial tr:first-child"))
    pg.click("#historial tr:first-child button:has-text('Seguro')")
    check("el segundo clic elimina", pg.locator("#historial tr").count() == 1)

    # --- impresión: el CSS de impresión deja solo la factura
    pg.click("#btn-ejemplo")
    ruta_print = TMP / "imprimir.pdf"
    pg.emulate_media(media="print")
    pg.pdf(path=str(ruta_print))
    pg.emulate_media(media="screen")
    tp = texto_pdf(ruta_print)
    check("impresión: sale la factura", "FACTURA" in tp and "VALOR TOTAL" in tp)
    check("impresión: no salen formulario, botones ni historial", "Nueva factura" not in tp and "Generar factura" not in tp and "Facturas emitidas" not in tp)
    pg.click("#btn-limpiar"); pg.click("#btn-imprimir")
    check("...imprimir sin datos muestra los errores en vez de abrir el diálogo", pg.is_visible("#errores"))

    # --- móvil
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
    m.goto(URL); m.wait_for_selector("#vista-factura table"); m.click("#btn-ejemplo")
    m.screenshot(path=str(CAP / "05-movil.png"), full_page=True)
    check("móvil: la página no tiene scroll horizontal", m.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"))

    check("sin errores de JavaScript en consola", errores_js == [])
    if errores_js:
        print("consola:", errores_js)
    check("la aplicación nunca abrió alert/confirm", dialogos == [])
    b.close()

print(f"\n{ok} correctas, {len(fallos)} fallidas", fallos)
sys.exit(1 if fallos else 0)
