"""
Lista de productores en PDF e imagen (botón "Imprimir lista" de la vista Productores).

  npm run build
  python tests/e2e/test_lista_productores.py [carpeta_capturas]
"""
import io
import os
import sys

from PIL import Image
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
    expect(page.locator('.dm-lista-hoja')).to_be_visible()
    page.wait_for_timeout(400)


def bajar(page, texto):
    with page.expect_download(timeout=30000) as info:
        page.locator('.dm-lista-acciones .dm-exportar-btn', has_text=texto).click()
    with open(info.value.path(), 'rb') as f:
        datos = f.read()
    if base.CAPTURAS:
        open(os.path.join(base.CAPTURAS, info.value.suggested_filename), 'wb').write(datos)
    return info.value.suggested_filename, datos


def sin_compartir(page):
    page.add_init_script('navigator.canShare = undefined')
    page.reload()


def t_exporta(browser, rol, tema, movil):
    page, sim = arnes.abrir(browser, rol, *((390, 844) if movil else (1366, 900)), tema=tema, movil=movil)
    sin_compartir(page)
    abrir_lista(page, movil)
    capturar(page, f'lista-{rol}-{tema}'.replace(' ', ''))
    expect(page.locator('.dm-lista-hoja tbody tr')).to_have_count(len(arnes.PRODUCTORES))
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 1, 'scroll horizontal'

    nombre, datos = bajar(page, 'PDF')
    assert nombre.startswith('lista-productores-') and nombre.endswith('.pdf'), nombre
    texto = ' '.join(p.extract_text() for p in PdfReader(io.BytesIO(datos)).pages)
    for p in arnes.PRODUCTORES:
        for v in (p['codigo'], p['nombre'], p['finca'] or 'Sin registrar'):
            assert v in texto, f'falta {v} en el PDF'

    nombre, datos = bajar(page, 'Imagen')
    img = Image.open(io.BytesIO(datos)).convert('RGB')
    assert nombre.endswith('.png') and img.width * img.height <= 16_777_216, img.size
    assert img.getpixel((5, 5)) == (255, 255, 255), 'fondo no blanco'

    page.wait_for_timeout(300)
    assert len([e for e in sim.escrituras if 'auditoria_eventos' in e[1]]) >= 2, 'sin auditar'
    assert not [e for e in sim.escrituras if 'productores' in e[1]], 'se intentó modificar productores'
    assert not sim.errores, sim.errores

    page.get_by_role('dialog').get_by_role('radio', name='Inactivos').click()
    expect(page.locator('.dm-lista-hoja tbody tr')).to_have_count(sum(1 for p in arnes.PRODUCTORES if not p['activo']))
    page.keyboard.press('Escape')
    expect(page.locator('.dm-lista-hoja')).to_have_count(0)
    page.context.close()


def t_larga(browser):
    """120 productores, nombres largos y cuentas vacías: varias páginas y la imagen no pasa el tope de iPhone."""
    originales = list(arnes.PRODUCTORES)
    try:
        arnes.PRODUCTORES[:] = [
            {**originales[0], 'id': f'eeeeeeee-0000-4000-8000-{i:012d}', 'codigo': f'P{i + 1:03d}', 'sector': None,
             'telefono': '9999-0000' if i % 2 else None, 'finca': None if i % 9 == 0 else f'0000-{i:08d}',
             'nombre': f'PRUEBA NÚÑEZ {i + 1:03d}' + (' DE LA CONCEPCIÓN MARTÍNEZ HERNÁNDEZ Y ASOCIADOS' if i % 10 == 0 else '')}
            for i in range(120)
        ]
        page, _ = arnes.abrir(browser, 'Operador')
        sin_compartir(page)
        abrir_lista(page)
        expect(page.locator('.dm-lista-hoja thead')).not_to_contain_text('Sector')
        _, datos = bajar(page, 'PDF')
        paginas = PdfReader(io.BytesIO(datos)).pages
        assert len(paginas) > 1 and all('Número de cuenta' in p.extract_text() for p in paginas), len(paginas)
        assert sum(p.extract_text().count('PRUEBA NÚÑEZ') for p in paginas) == 120, 'faltan productores'
        _, datos = bajar(page, 'Imagen')
        img = Image.open(io.BytesIO(datos))
        assert img.width * img.height <= 16_777_216 and img.width > 1800, img.size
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
            caso('Lista · 120 productores en varias páginas', t_larga, b)
            b.close()
    finally:
        srv.shutdown()
    for n, r, e in base.RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {n}{'' if r else '  → ' + e}")
    sys.exit(0 if all(r for _, r, _ in base.RESULTADOS) else 1)
