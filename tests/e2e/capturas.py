"""Capturas de pantalla de cada módulo (claro/oscuro, escritorio/móvil). Uso: python capturas.py <carpeta_salida> [filtro]"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from arnes import abrir  # noqa: E402

salida = sys.argv[1] if len(sys.argv) > 1 else 'capturas'
filtro = sys.argv[2] if len(sys.argv) > 2 else ''
os.makedirs(salida, exist_ok=True)

ESCENAS = [
    # nombre, rol, ancho, alto, tema, navidad, movil, acciones
    ('login-claro', None, 1366, 768, 'light', None, False, []),
    ('login-oscuro-movil', None, 390, 844, 'dark', None, True, []),
    ('dash-admin-claro', 'Super Admin', 1440, 900, 'light', None, False, []),
    ('dash-admin-oscuro', 'Super Admin', 1440, 900, 'dark', None, False, []),
    ('dash-supervisor', 'Supervisor', 1366, 768, 'light', None, False, []),
    ('dash-operador-movil-360', 'Operador', 360, 800, 'light', None, True, []),
    ('dash-admin-oscuro-movil-412', 'Super Admin', 412, 915, 'dark', None, True, []),
    ('drawer-produccion', 'Super Admin', 1440, 900, 'light', None, False, ['kpi:Producción registrada']),
    ('drawer-productores-oscuro', 'Super Admin', 1440, 900, 'dark', None, False, ['kpi:Productores registrados']),
    ('drawer-rendimiento-movil', 'Super Admin', 390, 844, 'light', None, True, ['kpi:Rendimiento']),
    ('drawer-actividad', 'Supervisor', 1366, 768, 'dark', None, False, ['kpi:Actividad reciente']),
    ('hoja-mas-360', 'Super Admin', 360, 800, 'light', None, True, ['menu']),
    ('productores', 'Operador', 1366, 768, 'light', None, False, ['nav:Productores']),
    ('historial-movil', 'Supervisor', 390, 844, 'dark', None, True, ['menu', 'nav:Historial']),
    ('reportes', 'Super Admin', 1366, 768, 'light', None, False, ['nav:Reportes ejecutivos']),
    ('auditoria-oscuro', 'Super Admin', 1366, 768, 'dark', None, False, ['nav:Auditoría']),
    ('configuracion', 'Operador', 1366, 768, 'light', None, False, ['nav:Configuración']),
    ('seguridad', 'Super Admin', 1366, 768, 'light', None, False, ['nav:Seguridad']),
    ('usuarios', 'Super Admin', 1366, 768, 'light', None, False, ['nav:Usuarios']),
    ('captura-tablet', 'Operador', 768, 1024, 'light', None, True, ['menu', 'nav:Captura semanal']),
]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for nombre, rol, w, h, tema, navidad, movil, acciones in ESCENAS:
        if filtro and filtro not in nombre:
            continue
        page, sim = abrir(browser, rol, w, h, tema, navidad, movil)
        page.wait_for_timeout(2200)
        for a in acciones:
            if a == 'menu':
                page.get_by_role('button', name='Más opciones').click()
                page.wait_for_timeout(500)
            elif a.startswith('kpi:'):
                page.locator('.dm-kpi', has_text=a[4:]).first.click()
                page.wait_for_timeout(700)
            elif a.startswith('nav:'):
                hoja = page.get_by_role('dialog', name='Más opciones')
                if hoja.is_visible():
                    hoja.locator('.dm-ios-fila', has_text=a[4:]).first.click()
                else:
                    page.locator('#menu-lateral .menu-item', has_text=a[4:]).first.click()
                page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(salida, f'{nombre}.png'), full_page=False)
        if sim.errores:
            print(nombre, 'ERRORES JS:', sim.errores[:3])
        sw = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        print(f'{nombre}: ok (desborde horizontal={sw}px)')
        page.context.close()
    browser.close()
