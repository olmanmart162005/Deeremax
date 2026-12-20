"""
Suite E2E de DeereMax. Requiere el servidor de desarrollo en http://127.0.0.1:5173.
Ejecutar:  python tests/e2e/test_deeremax.py
Todas las llamadas a Supabase están simuladas (ver arnes.py). No se toca la base real.
"""
import os
import sys
import traceback

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from arnes import abrir, total_cajas_en_rango  # noqa: E402

RESULTADOS = []


def prueba(nombre):
    def deco(fn):
        def run(browser):
            try:
                fn(browser)
                RESULTADOS.append((nombre, True, ''))
            except Exception as e:  # noqa: BLE001
                RESULTADOS.append((nombre, False, f'{type(e).__name__}: {e}'.splitlines()[0][:220]))
                if os.environ.get('DEBUG'):
                    traceback.print_exc()
        run.__name__ = fn.__name__
        PRUEBAS.append(run)
        return run
    return deco


PRUEBAS = []


def esperar_app(page):
    page.wait_for_selector('.dm-dashboard, .dml-hoja, .dm-vista', timeout=15000)


def menu_textos(page):
    return [t.strip() for t in page.locator('#menu-lateral .menu-nav .menu-item').all_inner_texts()]


# ---------------------------- Autenticación ----------------------------
@prueba('Auth · credenciales incorrectas muestran error y no ingresan')
def _(browser):
    page, sim = abrir(browser, None)
    esperar_app(page)
    page.fill('input[type=email]', 'alguien@ejemplo.test')
    page.fill('input[type=password]', 'incorrecta')
    page.click('button.login-submit')
    expect(page.get_by_text('Correo o contraseña incorrectos.')).to_be_visible()
    assert page.locator('.dm-dashboard').count() == 0
    page.context.close()


@prueba('Auth · el antiguo bypass "123456" ya no funciona')
def _(browser):
    page, sim = abrir(browser, None)
    esperar_app(page)
    page.fill('input[type=email]', 'olman@deeremax.app')
    page.fill('input[type=password]', '123456')
    page.click('button.login-submit')
    expect(page.get_by_text('Correo o contraseña incorrectos.')).to_be_visible()
    page.wait_for_timeout(500)
    assert page.locator('.dm-dashboard').count() == 0, 'Se ingresó sin autenticación real'
    page.context.close()


@prueba('Auth · login correcto abre el dashboard')
def _(browser):
    page, sim = abrir(browser, None)
    sim.rol = 'Operador'
    esperar_app(page)
    page.fill('input[type=email]', 'operador.prueba@ejemplo.test')
    page.fill('input[type=password]', 'correcta-de-prueba')
    page.click('button.login-submit')
    expect(page.get_by_text('Este es el resumen de actividad de DeereMax.')).to_be_visible(timeout=10000)
    page.context.close()


@prueba('Auth · la sesión y el rol persisten tras recargar')
def _(browser):
    page, sim = abrir(browser, 'Supervisor')
    esperar_app(page)
    page.reload()
    esperar_app(page)
    expect(page.locator('.usuario-topbar-chip')).to_contain_text('Supervisor')
    assert 'Usuarios' not in menu_textos(page)
    page.context.close()


@prueba('Auth · cerrar sesión vuelve al login')
def _(browser):
    page, sim = abrir(browser, 'Super Admin')
    esperar_app(page)
    page.locator('.menu-pie .menu-item-salir').click()
    expect(page.locator('.dml-hoja')).to_be_visible(timeout=10000)
    page.context.close()


@prueba('Auth · cuenta sin rol ve "Acceso pendiente" y no los datos')
def _(browser):
    page, sim = abrir(browser, 'Pendiente')
    sim.rol = None  # sin perfil en BD
    page.reload()
    expect(page.get_by_text('El Super Admin debe autorizarla', exact=False)).to_be_visible(timeout=10000)
    assert page.locator('.dm-dashboard').count() == 0
    page.context.close()


@prueba('Huella · con Passkeys apagado en el servidor, el botón explica la causa')
def _(browser):
    page, sim = abrir(browser, None)
    esperar_app(page)
    boton = page.get_by_role('button', name='Entrar con huella o Face ID')
    expect(boton).to_be_visible()
    boton.click()
    expect(page.get_by_text('pendiente de activación', exact=False)).to_be_visible()
    assert page.locator('.dm-dashboard').count() == 0
    page.context.close()


# ---------------------------- Roles ----------------------------
@prueba('Roles · Super Admin ve administración completa')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    m = menu_textos(page)
    for item in ['Dashboard', 'Productores', 'Captura semanal', 'Reportes ejecutivos', 'Historial', 'Auditoría', 'Usuarios', 'Seguridad', 'Configuración']:
        assert item in m, f'falta {item} en {m}'
    page.context.close()


@prueba('Roles · Operador opera pero no administra')
def _(browser):
    page, _ = abrir(browser, 'Operador')
    esperar_app(page)
    m = menu_textos(page)
    assert 'Captura semanal' in m and 'Usuarios' not in m and 'Auditoría' not in m, m
    page.context.close()


@prueba('Roles · Supervisor es solo lectura (sin captura, sin crear, sin escrituras)')
def _(browser):
    page, sim = abrir(browser, 'Supervisor')
    esperar_app(page)
    m = menu_textos(page)
    assert 'Captura semanal' not in m and 'Usuarios' not in m and 'Auditoría' in m, m
    expect(page.get_by_text('Modo supervisor · Solo lectura').first).to_be_visible()
    page.locator('#menu-lateral .menu-item', has_text='Productores').click()
    page.wait_for_timeout(600)
    assert page.locator('.btn-nuevo-productor').count() == 0, 'Supervisor ve botón Nuevo'
    page.locator('.tarjeta-productor .boton-menu-ficha').first.click()
    textos = page.locator('.menu-contextual-ficha').inner_text()
    assert 'Editar' not in textos and 'Eliminar' not in textos and 'Desactivar' not in textos, textos
    escrituras_negocio = [e for e in sim.escrituras if 'auditoria_eventos' not in e[1] and 'perfiles_usuario' not in e[1]]
    assert not escrituras_negocio, f'Escrituras inesperadas: {escrituras_negocio}'
    page.context.close()


@prueba('Roles · Operador no puede abrir Gestión de Usuarios forzando la vista')
def _(browser):
    page, _ = abrir(browser, 'Operador')
    esperar_app(page)
    assert page.locator('.gestion-usuarios-modulo').count() == 0
    page.context.close()


# ---------------------------- Dashboard ----------------------------
@prueba('Dashboard · Producción registrada coincide con los datos (semana actual)')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    esperado = total_cajas_en_rango('2026-11-26', '2026-12-02')
    valor = page.locator('.dm-kpi', has_text='Producción registrada').locator('.dm-kpi-valor').inner_text()
    assert f'{esperado:,}' in valor, f'esperado {esperado:,}, UI {valor}'
    page.context.close()


@prueba('Dashboard · Producción acumulada del año coincide con los datos')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    esperado = total_cajas_en_rango('2026-01-01', '2026-12-02')
    valor = page.locator('.dm-kpi', has_text='Producción acumulada').locator('.dm-kpi-valor').inner_text()
    assert f'{esperado:,}' in valor, f'esperado {esperado:,}, UI {valor}'
    page.context.close()


@prueba('Dashboard · cada tarjeta abre su propio detalle y se cierra con Escape')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    casos = {
        'Productores registrados': 'Productores',
        'Producción registrada': 'Producción registrada',
        'Capturas semanales': 'Capturas semanales',
        'Rendimiento': 'Rendimiento',
        'Producción acumulada': 'Producción acumulada del año',
        'Actividad reciente': 'Actividad reciente',
    }
    for tarjeta, titulo in casos.items():
        page.locator('.dm-kpi', has_text=tarjeta).first.click()
        expect(page.locator('#dm-drawer-titulo')).to_have_text(titulo)
        page.keyboard.press('Escape')
        expect(page.locator('.dm-drawer')).to_have_count(0)
    page.context.close()


@prueba('Dashboard · el detalle de Productores filtra por estado')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    page.locator('.dm-kpi', has_text='Productores registrados').click()
    page.get_by_role('radio', name='Inactivos').click()
    filas = page.locator('.dm-drawer .dm-tabla tbody tr')
    expect(filas).to_have_count(1)
    expect(filas.first).to_contain_text('PRUEBA THETA')
    page.context.close()


@prueba('Dashboard · saludo usa el nombre del usuario autenticado')
def _(browser):
    page, _ = abrir(browser, 'Operador')
    esperar_app(page)
    expect(page.locator('#dm-saludo')).to_contain_text('Operador')
    page.context.close()


# ---------------------------- Captura ----------------------------
@prueba('Captura · guardar sin cantidades muestra error y no escribe')
def _(browser):
    page, sim = abrir(browser, 'Operador')
    esperar_app(page)
    page.locator('#menu-lateral .menu-item', has_text='Captura semanal').click()
    page.wait_for_timeout(600)
    page.locator('.form-captura button[type=submit]').click()
    expect(page.get_by_text('Ingresa al menos una cantidad mayor que cero.').first).to_be_visible()
    assert not [e for e in sim.escrituras if e[1] in ('reportes', 'detalle_reporte')], sim.escrituras
    page.context.close()


@prueba('Captura · fecha futura es rechazada')
def _(browser):
    page, sim = abrir(browser, 'Operador')
    esperar_app(page)
    page.locator('#menu-lateral .menu-item', has_text='Captura semanal').click()
    page.wait_for_timeout(600)
    page.fill('.form-captura input[type=date]', '2027-01-15')
    page.locator('.form-captura input[inputmode=numeric]').first.fill('10')
    page.locator('.form-captura button[type=submit]').click()
    expect(page.get_by_text('No se pueden registrar capturas con fecha futura.').first).to_be_visible()
    page.context.close()


# ---------------------------- Responsive ----------------------------
for w, h, nombre in [(360, 800, 'Galaxy S20'), (390, 844, 'iPhone 14'), (412, 915, 'Galaxy S22+/S23+'), (430, 932, 'iPhone Pro Max / S24 Ultra'), (768, 1024, 'Tablet')]:
    def _crear(w=w, h=h, nombre=nombre):
        @prueba(f'Responsive · {nombre} {w}x{h}: sin scroll horizontal y "Cerrar sesión" visible')
        def _(browser):
            page, _ = abrir(browser, 'Super Admin', w, h, movil=True)
            esperar_app(page)
            sw = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            assert sw <= 1, f'desborde horizontal {sw}px'
            assert page.locator('.barra-superior .boton-menu').is_hidden(), 'en móvil no debe verse el menú lateral'
            page.get_by_role('button', name='Más opciones').click()
            page.wait_for_timeout(600)
            page.locator('.dm-hoja-mas-cuerpo').evaluate('e => e.closest(".dm-hoja-mas").scrollTo(0, 99999)')
            page.wait_for_timeout(200)
            caja = page.locator('.dm-hoja-mas .dm-ios-salir').bounding_box()
            assert caja and caja['y'] >= 0 and caja['y'] + caja['height'] <= h, f'Cerrar sesión fuera de pantalla: {caja}'
            page.context.close()
    _crear()

for w, h in [(1366, 768), (1920, 1080)]:
    def _crear_desk(w=w, h=h):
        @prueba(f'Responsive · escritorio {w}x{h}: sin desborde y menú fijo visible')
        def _(browser):
            page, _ = abrir(browser, 'Super Admin', w, h)
            esperar_app(page)
            assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 1
            expect(page.locator('.menu-pie .menu-item-salir')).to_be_in_viewport()
            page.context.close()
    _crear_desk()


# ---------------------------- Tema y temporada ----------------------------
@prueba('Tema · oscuro aplica la clase y Configuración cambia a claro y persiste')
def _(browser):
    page, _ = abrir(browser, 'Operador', tema='dark')
    esperar_app(page)
    assert page.evaluate("document.documentElement.classList.contains('dark')")
    page.locator('#menu-lateral .menu-item', has_text='Configuración').click()
    page.get_by_role('radio', name='Claro').click()
    assert not page.evaluate("document.documentElement.classList.contains('dark')")  # vista previa al instante
    page.get_by_role('button', name='Guardar preferencias').click()
    assert page.evaluate("localStorage.getItem('deeremax_theme_preference')") == 'light'
    page.context.close()


@prueba('Tema · modo automático sigue al sistema (oscuro)')
def _(browser):
    page, _ = abrir(browser, 'Operador', tema='auto')
    page.emulate_media(color_scheme='dark')
    esperar_app(page)
    assert page.evaluate("document.documentElement.classList.contains('dark')")
    page.context.close()


@prueba('Sin temática navideña en ninguna pantalla')
def _(browser):
    page, _ = abrir(browser, 'Super Admin')
    esperar_app(page)
    assert not page.evaluate("document.documentElement.classList.contains('temporada-navidad')")
    assert page.locator('.banner-navidad, canvas.navidad-nieve, .guirnalda-navidad').count() == 0
    page.context.close()


@prueba('Cuentas bancarias · lista las cuentas y el Supervisor no puede editarlas')
def _(browser):
    page, sim = abrir(browser, 'Supervisor')
    esperar_app(page)
    page.locator('#menu-lateral .menu-item', has_text='Cuentas bancarias').click()
    expect(page.locator('.dm-cuenta').first).to_be_visible()
    assert page.locator('.dm-cuenta-valor', has_text='100').count() >= 1
    assert page.get_by_role('button', name='Editar la cuenta de PRUEBA ALFA').count() == 0
    assert not sim.escrituras
    page.context.close()


@prueba('Cuentas bancarias · Editar abre el productor con el campo de cuenta enfocado')
def _(browser):
    page, _ = abrir(browser, 'Operador')
    esperar_app(page)
    page.locator('#menu-lateral .menu-item', has_text='Cuentas bancarias').click()
    page.get_by_role('button', name='Editar la cuenta de PRUEBA ALFA').click()
    expect(page.locator('#campo-cuenta-bancaria')).to_have_value('100')
    page.wait_for_timeout(400)
    assert page.evaluate("document.activeElement.id") == 'campo-cuenta-bancaria'
    page.context.close()


@prueba('Apariencia · elegir un color se aplica a toda la app y persiste')
def _(browser):
    page, _ = abrir(browser, 'Operador')
    esperar_app(page)
    page.locator('#menu-lateral .menu-item', has_text='Configuración').click()
    page.get_by_role('radio', name='Azul').click()
    page.get_by_role('button', name='Guardar preferencias').click()
    assert page.evaluate("localStorage.getItem('deeremax_color_acento')") == '#0B5CAD'
    page.reload()
    esperar_app(page)
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()") == '#0B5CAD'
    page.context.close()


# ---------------------------- Ejecución ----------------------------
if __name__ == '__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for t in PRUEBAS:
            t(browser)
        browser.close()
    ok = sum(1 for _, r, _ in RESULTADOS if r)
    for nombre, r, err in RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {nombre}{'' if r else '  → ' + err}")
    print(f'\n{ok}/{len(RESULTADOS)} pruebas aprobadas')
    sys.exit(0 if ok == len(RESULTADOS) else 1)
