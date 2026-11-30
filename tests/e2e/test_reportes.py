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
    expect(page.locator('.dm-hoja-tabla')).to_be_visible()
    expect(page.locator('.dm-hoja-fichas')).to_be_hidden()
    expect(page.locator('.dm-semana-centro strong')).to_have_text('Semana 48 · 2026')
    capturar(page, 'reportes-escritorio')

    # PDF con texto real
    archivo, datos = descargar(page, 'PDF')
    assert archivo.endswith('.pdf') and datos[:4] == b'%PDF', archivo
    texto = '\n'.join(p.extract_text() for p in PdfReader(io.BytesIO(datos)).pages)
    for buscado in ('REPORTE DE EMPAQUE', nombre, f'{cajas:,}', 'Página 1 de 1'):
        assert buscado in texto, f'PDF sin "{buscado}"'

    # Excel con números reales y fila de totales
    archivo, datos = descargar(page, 'Excel')
    ws = load_workbook(io.BytesIO(datos)).active
    fila_total = next(r for r in ws.iter_rows() if r[0].value == 'TOTAL')
    valores = [c.value for c in fila_total]
    assert cajas in valores, f'Excel total {cajas} no encontrado en {valores}'
    assert isinstance(valores[1], (int, float)), 'Excel guarda números como texto'

    # CSV: totales coinciden
    archivo, datos = descargar(page, 'CSV')
    filas = list(csv.reader(io.StringIO(datos.decode('utf-8-sig'))))
    assert filas[-1][0] == 'TOTAL' and str(cajas) in filas[-1], filas[-1]
    assert len(filas) == len(rep['detalle_reporte']) + 2, f'CSV con {len(filas)} filas'

    # Imagen nítida (2.5x carta horizontal)
    archivo, datos = descargar(page, 'Imagen')
    img = Image.open(io.BytesIO(datos))
    assert img.format == 'PNG' and img.width == 1980 and img.height > 600, img.size
    if CAPTURAS:
        img.save(os.path.join(CAPTURAS, 'export-imagen.png'))

    # Cada exportación quedó auditada
    auditadas = [e for e in sim.escrituras if 'auditoria_eventos' in e[1]]
    assert len(auditadas) >= 4, f'auditoría: {sim.escrituras}'
    page.context.close()


def t_semana_y_vacio(browser):
    page, _ = arnes.abrir(browser, 'Operador', 1366, 900)
    ir_a_reportes(page)
    page.get_by_role('button', name='Semana anterior').click()
    expect(page.locator('.dm-semana-centro strong')).to_have_text('Semana 47 · 2026')
    page.get_by_role('button', name='Semana siguiente').click()
    page.get_by_role('button', name='Semana siguiente').click()
    expect(page.get_by_text('No hay capturas en esta semana')).to_be_visible()
    for b in page.locator('.dm-exportar-btn').all():
        assert b.is_disabled(), 'Botón de exportar activo sin datos'
    page.context.close()


def t_general(browser):
    page, _ = arnes.abrir(browser, 'Supervisor', 1366, 900)
    ir_a_reportes(page)
    page.get_by_role('radio', name='General semanal').click()
    filas_esperadas = arnes.reporte_general(48, 2026)
    expect(page.locator('.dm-hoja-tabla tbody tr')).to_have_count(len(filas_esperadas))
    total = sum(f['total_cajas_empacadas'] for f in filas_esperadas)
    expect(page.locator('.dm-hoja-tabla tfoot')).to_contain_text(f'{total:,}')
    archivo, datos = descargar(page, 'PDF')
    texto = '\n'.join(p.extract_text() for p in PdfReader(io.BytesIO(datos)).pages)
    assert 'REPORTE GENERAL SEMANAL' in texto and f'{total:,}' in texto
    capturar(page, 'reportes-general-escritorio')
    page.context.close()


def t_movil(browser, ancho, alto, tema):
    page, _ = arnes.abrir(browser, 'Operador', ancho, alto, tema=tema, movil=True)
    ir_a_reportes(page, movil=True)
    expect(page.locator('.dm-hoja-fichas')).to_be_visible()
    expect(page.locator('.dm-hoja-tabla-wrap')).to_be_hidden()
    barra = page.locator('.dm-exportar').bounding_box()
    nav = page.locator('.bottom-navigation-bar').bounding_box()
    assert barra and nav and barra['y'] + barra['height'] <= nav['y'] + 1, f'barra {barra} tapa nav {nav}'
    assert barra['x'] >= 0 and barra['x'] + barra['width'] <= ancho, 'barra fuera de pantalla'
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 1, 'scroll horizontal'
    # La última ficha queda visible por encima de la barra al hacer scroll hasta el final
    page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
    page.wait_for_timeout(300)
    ultima = page.locator('.dm-ficha').last.bounding_box()
    barra = page.locator('.dm-exportar').bounding_box()
    assert ultima['y'] + ultima['height'] <= barra['y'] + 2, 'la barra tapa la última ficha'
    page.evaluate('window.scrollTo(0, 0)')
    capturar(page, f'reportes-movil-{ancho}-{tema}')
    page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
    page.wait_for_timeout(200)
    capturar(page, f'reportes-movil-{ancho}-{tema}-final')
    page.context.close()


if __name__ == '__main__':
    srv = servir()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            caso('Reportes · escritorio: tabla formal y 4 formatos con datos correctos', t_escritorio_y_formatos, b)
            caso('Reportes · navegación de semanas y semana sin datos', t_semana_y_vacio, b)
            caso('Reportes · general semanal (Supervisor puede consultar y exportar)', t_general, b)
            for w, h in [(360, 800), (390, 844), (412, 915), (430, 932)]:
                caso(f'Reportes · móvil {w}x{h} claro: fichas + barra fija sin tapar nada', lambda br, w=w, h=h: t_movil(br, w, h, 'light'), b)
            caso('Reportes · móvil 390x844 oscuro: hoja legible (blanca)', lambda br: t_movil(br, 390, 844, 'dark'), b)
            b.close()
    finally:
        srv.shutdown()
    ok = sum(1 for _, r, _ in RESULTADOS if r)
    for n, r, e in RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {n}{'' if r else '  → ' + e}")
    print(f'\n{ok}/{len(RESULTADOS)} pruebas aprobadas')
    sys.exit(0 if ok == len(RESULTADOS) else 1)
