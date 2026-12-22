"""
Lista de productores en PDF, con vista previa y menú de compartir (botón "Imprimir lista" de la vista Productores).

  npm run build
  python tests/e2e/test_lista_productores.py [carpeta_capturas]
"""
import io
import os
import sys

from playwright.sync_api import expect, sync_playwright
from pypdf import PdfReader

import test_reportes as base
from test_reportes import arnes, caso, capturar


def abrir_lista(page, movil=False):
    page.wait_for_selector('.dm-dashboard', timeout=15000)
    if movil:
        page.locator('.bottom-navigation-bar').get_by_text('Productores').click()
    else:
        page.locator('#menu-lateral .menu-item', has_text='Productores').first.click()
    page.wait_for_selector('.grid-productores', timeout=10000)
    page.wait_for_timeout(400)
    capturar(page, f"productores-{'movil' if movil else 'escritorio'}")
    page.get_by_role('button', name='Imprimir lista').click()
    expect(page.locator('.dm-lista-hoja').first).to_be_visible()
    page.wait_for_timeout(400)


def bajar(page):
    with page.expect_download(timeout=30000) as info:
        page.locator('.dm-lista-pdf').click()
    with open(info.value.path(), 'rb') as f:
        datos = f.read()
    return info.value.suggested_filename, datos


def texto_previa(page):
    return ' '.join(' '.join(page.locator('.dm-lista-hoja tspan').all_text_contents()).split())


def t_exporta(browser, rol, tema, movil):
    page, sim = arnes.abrir(browser, rol, *((390, 844) if movil else (1366, 900)), tema=tema, movil=movil)
    page.add_init_script("""navigator.canShare = () => true;
        navigator.share = async (d) => { window.__compartido = { nombre: d.files[0].name, tipo: d.files[0].type, activo: navigator.userActivation.isActive } }""")
    page.reload()
    abrir_lista(page, movil)
    capturar(page, f'lista-{rol}-{tema}'.replace(' ', ''))
    # La hoja completa cabe en la vista previa
    hoja, marco = page.locator('.dm-lista-hoja').first.bounding_box(), page.locator('.dm-lista-previa').bounding_box()
    assert hoja['height'] <= marco['height'] and hoja['width'] <= marco['width'], (hoja, marco)
    assert page.get_by_role('button', name='Imagen').count() == 0

    nombre, datos = bajar(page)
    assert nombre.startswith('lista-productores-') and nombre.endswith('.pdf'), nombre
    page.wait_for_function('window.__compartido')
    c = page.evaluate('window.__compartido')
    assert c == {'nombre': nombre, 'tipo': 'application/pdf', 'activo': True}, c
    texto, previa = ' '.join(p.extract_text() for p in PdfReader(io.BytesIO(datos)).pages), texto_previa(page)
    for p in arnes.PRODUCTORES:
        for v in (p['codigo'], p['nombre'], p['finca'] or 'Sin registrar'):
            assert v in texto and v in previa, f'falta {v}'

    page.wait_for_timeout(400)
    assert any('auditoria_eventos' in e[1] for e in sim.escrituras), 'sin auditar'
    assert not [e for e in sim.escrituras if 'productores' in e[1]], 'se intentó modificar productores'
    page.get_by_role('dialog').get_by_role('radio', name='Inactivos').click()
    expect(page.locator('.dm-lista-hoja')).to_contain_text('LISTA DE PRODUCTORES INACTIVOS')
    page.keyboard.press('Escape')
    expect(page.locator('.dm-lista-hoja')).to_have_count(0)
    assert not sim.errores, sim.errores
    page.context.close()


def t_iphone(browser):
    """iPhone: solo se abre el menú de compartir (la descarga lo taparía)."""
    page, _ = arnes.abrir(browser, 'Operador', 390, 844, movil=True)
    page.add_init_script("""Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' });
        navigator.canShare = () => true; navigator.share = async (d) => { window.__compartido = d.files[0].name }""")
    page.reload()
    abrir_lista(page, True)
    descargas = []
    page.on('download', lambda d: descargas.append(d))
    page.locator('.dm-lista-pdf').click()
    page.wait_for_function('window.__compartido')
    page.wait_for_timeout(500)
    assert not descargas
    page.context.close()


def t_larga(browser):
    """120 productores, nombres largos y cuentas vacías: varias páginas, iguales en la vista previa y en el archivo."""
    originales = list(arnes.PRODUCTORES)
    try:
        arnes.PRODUCTORES[:] = [
            {**originales[0], 'id': f'eeeeeeee-0000-4000-8000-{i:012d}', 'codigo': f'P{i + 1:03d}', 'sector': None,
             'telefono': '9999-0000' if i % 2 else None, 'finca': None if i % 9 == 0 else f'0000-{i:08d}',
             'nombre': f'PRUEBA NÚÑEZ {i + 1:03d}' + (' DE LA CONCEPCIÓN MARTÍNEZ HERNÁNDEZ Y ASOCIADOS' if i % 10 == 0 else '')}
            for i in range(120)
        ]
        page, _ = arnes.abrir(browser, 'Operador')
        page.add_init_script('navigator.canShare = undefined')
        page.reload()
        abrir_lista(page)
        _, datos = bajar(page)
        paginas = PdfReader(io.BytesIO(datos)).pages
        assert len(paginas) == page.locator('.dm-lista-hoja').count() > 1
        for i, p in enumerate(paginas):
            t, h = p.extract_text(), page.locator('.dm-lista-hoja').nth(i).text_content()
            assert t.count('PRUEBA NÚÑEZ') == h.count('PRUEBA NÚÑEZ') > 0 and 'Número de cuenta' in t and 'Sector' not in t, i
        assert sum(p.extract_text().count('PRUEBA NÚÑEZ') for p in paginas) == 120, 'faltan productores'
        if base.CAPTURAS:
            open(os.path.join(base.CAPTURAS, 'larga.pdf'), 'wb').write(datos)
            page.locator('.dm-lista-hoja').first.screenshot(path=os.path.join(base.CAPTURAS, 'larga-previa.png'))
        page.context.close()
    finally:
        arnes.PRODUCTORES[:] = originales


if __name__ == '__main__':
    srv = base.servir()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            caso('Lista · escritorio, Super Admin', lambda br: t_exporta(br, 'Super Admin', 'light', False), b)
            caso('Lista · celular en modo oscuro, Supervisor (solo lectura)', lambda br: t_exporta(br, 'Supervisor', 'dark', True), b)
            caso('Lista · iPhone abre solo el menú de compartir', t_iphone, b)
            caso('Lista · 120 productores en varias páginas', t_larga, b)
            b.close()
    finally:
        srv.shutdown()
    for n, r, e in base.RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {n}{'' if r else '  → ' + e}")
    sys.exit(0 if all(r for _, r, _ in base.RESULTADOS) else 1)
