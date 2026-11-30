"""
Pruebas de Reportes y exportaciones (PDF, Excel, imagen, CSV) contra la app compilada.
Sirve `dist/` temporalmente en http://localhost:5173 (no deja procesos abiertos).

  npm run build
  python tests/e2e/test_reportes.py [carpeta_capturas]
"""
import csv
import functools
import http.server
import io
import os
import sys
import threading

from openpyxl import load_workbook
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from pypdf import PdfReader

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import arnes  # noqa: E402

DIST = os.path.abspath(os.path.join(AQUI, '..', '..', 'dist'))
CAPTURAS = sys.argv[1] if len(sys.argv) > 1 else None
RESULTADOS = []


class SPA(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()

    def log_message(self, *a):
        pass


def servir():
    srv = http.server.ThreadingHTTPServer(('localhost', 5173), functools.partial(SPA, directory=DIST))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def caso(nombre, fn, browser):
    try:
        fn(browser)
        RESULTADOS.append((nombre, True, ''))
    except Exception as e:  # noqa: BLE001
        RESULTADOS.append((nombre, False, f'{type(e).__name__}: {str(e).splitlines()[0][:240]}'))


def esperado_productor(nombre, semana=48):
    pid = next(p['id'] for p in arnes.PRODUCTORES if p['nombre'] == nombre)
    rep = next(r for r in arnes.REPORTES if r['productor_id'] == pid and r['semana'] == semana)
    cajas = sum(sum(d[k] for k in ('americana_4', 'americana_5', 'americana_7', 'hindu_4', 'hindu_5', 'hindu_7')) for d in rep['detalle_reporte'])
    return rep, cajas


def ir_a_reportes(page, movil=False):
    page.wait_for_selector('.dm-dashboard', timeout=15000)
    if movil:
        page.get_by_role('button', name='Abrir menú').first.click()
        page.wait_for_timeout(350)
    page.locator('#menu-lateral .menu-item', has_text='Reportes ejecutivos').click()
    page.wait_for_selector('.dm-reportes', timeout=10000)
    page.wait_for_timeout(500)


def descargar(page, texto):
    with page.expect_download(timeout=20000) as info:
        page.locator('.dm-exportar-btn', has_text=texto).click()
    d = info.value
    ruta = d.path()
    with open(ruta, 'rb') as f:
        return d.suggested_filename, f.read()


def capturar(page, nombre):
    if CAPTURAS:
        os.makedirs(CAPTURAS, exist_ok=True)
        page.screenshot(path=os.path.join(CAPTURAS, f'{nombre}.png'))


# ----------------------------------------------------------------------------------
def t_escritorio_y_formatos(browser):
    page, sim = arnes.abrir(browser, 'Super Admin', 1366, 900)
    ir_a_reportes(page)
    nombre = page.locator('.dm-reporte-productor select option:checked').inner_text()
    rep, cajas = esperado_productor(nombre)
    # El cuadro mostrado es la hoja ORIGINAL "Reporte de empaque"
    hoja = page.locator('#reporte-empaque-productor')
    expect(hoja).to_be_visible()
    expect(hoja).to_contain_text('REPORTE DE EMPAQUE')
    expect(hoja.locator('.total-empacado-excel')).to_contain_text(f'{cajas:,}')
    expect(page.locator('.dm-semana-centro strong')).to_have_text('Semana 48 · 2026')
    capturar(page, 'reportes-escritorio')

    # PDF original (hoja capturada, A4 horizontal)
    archivo, datos = descargar(page, 'PDF')
    assert archivo == 'reporte-productor-2026-48.pdf' and datos[:4] == b'%PDF', archivo
    pdf = PdfReader(io.BytesIO(datos))
    assert len(pdf.pages) == 1 and float(pdf.pages[0].mediabox.width) > float(pdf.pages[0].mediabox.height), 'PDF no es A4 horizontal'

    # Excel original: encabezado DEEREMAX / PROD y fila TOTAL con el total de cajas
    archivo, datos = descargar(page, 'Excel')
    assert archivo == 'reporte-productor-2026-48.xlsx', archivo
    ws = load_workbook(io.BytesIO(datos)).active
    assert ws['C1'].value == 'DEEREMAX' and str(ws['C2'].value).startswith('PROD:'), (ws['C1'].value, ws['C2'].value)
    assert any(r[0].value == 'TOTAL' for r in ws.iter_rows()), 'sin fila TOTAL'
    assert any(c.value == cajas for r in ws.iter_rows() for c in r), 'Excel sin total de cajas'

    # CSV original: mismas columnas que antes
    archivo, datos = descargar(page, 'CSV')
    filas = list(csv.reader(io.StringIO(datos.decode('utf-8-sig'))))
    assert filas[0][:4] == ['Productor', 'Semana inicio', 'Semana fin', 'Fecha'] and filas[0][-1] == 'Estado', filas[0]
    assert len(filas) == len(rep['detalle_reporte']) + 1

    # PNG original (captura de la hoja)
    archivo, datos = descargar(page, 'PNG')
    img = Image.open(io.BytesIO(datos))
    assert archivo == 'reporte-productor-2026-48.png' and img.format == 'PNG' and img.width > 1000, (archivo, img.size)
    if CAPTURAS:
        img.save(os.path.join(CAPTURAS, 'export-imagen.png'))

    assert len([e for e in sim.escrituras if 'auditoria_eventos' in e[1]]) >= 4, 'exportaciones sin auditar'
    page.context.close()


def t_semana_y_vacio(browser):
    page, _ = arnes.abrir(browser, 'Operador', 1366, 900)
    ir_a_reportes(page)
    page.get_by_role('button', name='Semana anterior').click()
    expect(page.locator('.dm-semana-centro strong')).to_have_text('Semana 47 · 2026')
    page.get_by_role('button', name='Semana siguiente').click()
    page.get_by_role('button', name='Semana siguiente').click()
    expect(page.get_by_text('No hay datos registrados para esta semana')).to_be_visible()
    for b in page.locator('.dm-exportar-btn').all():
        assert b.is_disabled(), 'Botón de exportar activo sin datos'
    page.context.close()


def t_general(browser):
    page, _ = arnes.abrir(browser, 'Supervisor', 1366, 900)
    ir_a_reportes(page)
    page.get_by_role('radio', name='General semanal').click()
    filas_esperadas = arnes.reporte_general(48, 2026)
    cuadro = page.locator('#zona-reporte-general')
    expect(cuadro).to_contain_text('REPORTE GENERAL SEMANAL DE PRODUCTORES')
    expect(cuadro.locator('tbody tr')).to_have_count(len(filas_esperadas))
    total = sum(f['total_cajas_empacadas'] for f in filas_esperadas)
    expect(cuadro.locator('tfoot')).to_contain_text(f'{total:,}')
    archivo, datos = descargar(page, 'Excel')
    ws = load_workbook(io.BytesIO(datos)).active
    assert [c.value for c in ws[1]][:2] == ['Productor', 'TotalCestasAmericanasEnviadas'], [c.value for c in ws[1]]
    archivo, datos = descargar(page, 'PDF')
    assert archivo == 'reporte-general-2026-48.pdf' and datos[:4] == b'%PDF'
    capturar(page, 'reportes-general-escritorio')
    page.context.close()


def t_movil(browser, ancho, alto, tema):
    page, _ = arnes.abrir(browser, 'Operador', ancho, alto, tema=tema, movil=True)
    ir_a_reportes(page, movil=True)
    expect(page.locator('#reporte-empaque-productor')).to_be_visible()
    barra = page.locator('.dm-exportar').bounding_box()
    nav = page.locator('.bottom-navigation-bar').bounding_box()
    assert barra and nav and barra['y'] + barra['height'] <= nav['y'] + 1, f'barra {barra} tapa nav {nav}'
    assert barra['x'] >= 0 and barra['x'] + barra['width'] <= ancho, 'barra fuera de pantalla'
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 1, 'scroll horizontal de la página'
    page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
    page.wait_for_timeout(300)
    fin = page.locator('.dm-reporte-panel').bounding_box()
    barra = page.locator('.dm-exportar').bounding_box()
    assert fin['y'] + fin['height'] <= barra['y'] + 2, 'la barra tapa el final del reporte'
    page.evaluate('window.scrollTo(0, 0)')
    capturar(page, f'reportes-movil-{ancho}-{tema}')
    page.evaluate('window.scrollTo(0, 420)')
    page.wait_for_timeout(200)
    capturar(page, f'reportes-movil-{ancho}-{tema}-cuadro')
    page.context.close()


if __name__ == '__main__':
    srv = servir()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            caso('Reportes · escritorio: cuadro original y 4 formatos como antes', t_escritorio_y_formatos, b)
            caso('Reportes · navegación de semanas y semana sin datos', t_semana_y_vacio, b)
            caso('Reportes · general semanal (Supervisor puede consultar y exportar)', t_general, b)
            for w, h in [(360, 800), (390, 844), (412, 915), (430, 932)]:
                caso(f'Reportes · móvil {w}x{h} claro: cuadro original + barra fija sin tapar nada', lambda br, w=w, h=h: t_movil(br, w, h, 'light'), b)
            caso('Reportes · móvil 390x844 oscuro', lambda br: t_movil(br, 390, 844, 'dark'), b)
            b.close()
    finally:
        srv.shutdown()
    ok = sum(1 for _, r, _ in RESULTADOS if r)
    for n, r, e in RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {n}{'' if r else '  → ' + e}")
    print(f'\n{ok}/{len(RESULTADOS)} pruebas aprobadas')
    sys.exit(0 if ok == len(RESULTADOS) else 1)
