"""
Login con logotipo animado, bitácora paginada de 10 en 10 y registro de huella.
La huella se prueba con un autenticador virtual de Chromium y el servidor de Auth simulado:
comprueba la app, no la configuración real de Supabase.

  npm run build
  python tests/e2e/test_bitacora_huella.py [carpeta_capturas]
"""
import base64
import json
import re
import sys

from playwright.sync_api import expect, sync_playwright

import test_reportes as base
from test_reportes import arnes, capturar, caso

BASE_EVENTO = arnes.EVENTOS[0]
TIPOS = [('update', 'Se actualizó un reporte semanal para PRUEBA ALFA.', 'Captura'), ('auth', 'Inicio de sesión exitoso.', 'Autenticación'),
         ('delete', 'Se eliminó el reporte semanal 47 de PRUEBA ZETA.', 'Historial')]
arnes.EVENTOS[:] = [
    {**BASE_EVENTO, 'id': f'dddddddd-2222-4000-8000-{k:012d}', 'tipo': TIPOS[k % 3][0], 'descripcion': TIPOS[k % 3][1], 'modulo': TIPOS[k % 3][2],
     'usuario_nombre': ['Olman Prueba', 'Ervin Prueba'][k % 2], 'created_at': f'2026-11-{28 - k // 12:02d}T{23 - k % 12:02d}:15:00Z'}
    for k in range(87)
]


def ir(page, texto, movil=False):
    page.wait_for_selector('.dm-dashboard', timeout=20000)
    if movil:
        page.get_by_role('button', name='Más opciones').click()
        page.wait_for_timeout(500)
        page.get_by_role('dialog', name='Más opciones').get_by_role('button', name=texto).first.click()
    else:
        page.locator('#menu-lateral .menu-item', has_text=texto).first.click()


def t_bitacora(browser, movil):
    page, sim = arnes.abrir(browser, 'Super Admin', *((390, 844) if movil else (1366, 900)), movil=movil)
    ir(page, 'Bitácora', movil)
    filas = page.locator('.dm-bitacora-dias li')
    pie = page.locator('.dm-bitacora-pie')
    expect(filas).to_have_count(10)
    expect(pie).to_contain_text('1–10 de 87')
    page.wait_for_timeout(400)
    capturar(page, f"bitacora-{'movil' if movil else 'escritorio'}")
    page.get_by_role('button', name='Página siguiente').click()
    expect(pie).to_contain_text('11–20 de 87')
    page.get_by_role('button', name='Página 9').click()
    expect(filas).to_have_count(7)
    expect(page.get_by_role('button', name='Página siguiente')).to_be_disabled()
    # Filtrar vuelve a la página 1
    page.get_by_label('Tipo de evento').select_option('delete')
    expect(pie).to_contain_text('1–10 de 29')
    page.get_by_placeholder('Buscar persona, productor o módulo').fill('no existe (x)')
    expect(page.get_by_text('Ningún evento coincide')).to_be_visible()
    page.get_by_role('button', name='Limpiar filtros').click()
    expect(pie).to_contain_text('1–10 de 87')
    with page.expect_download() as d:
        page.get_by_role('button', name='Exportar a CSV').click()
    with open(d.value.path(), encoding='utf-8-sig') as f:
        assert len(f.read().strip().splitlines()) == 88, 'el CSV no trae todos los eventos'
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 1, 'scroll horizontal'
    assert not sim.errores, sim.errores
    page.context.close()


def b64u(b):
    return base64.urlsafe_b64encode(b).decode().rstrip('=')


def autenticador(page):
    cdp = page.context.new_cdp_session(page)
    cdp.send('WebAuthn.enable')
    cdp.send('WebAuthn.addVirtualAuthenticator', {'options': {'protocol': 'ctap2', 'transport': 'internal', 'hasResidentKey': True,
             'hasUserVerification': True, 'isUserVerified': True, 'automaticPresenceSimulation': True}})


def simular_passkeys(page, registradas, rol='Operador'):
    cab = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json'}
    def ruta(route, request):
        r = lambda x, s=200: route.fulfill(status=s, headers=cab, body=json.dumps(x))
        if request.method == 'OPTIONS':
            return r({})
        u = request.url
        if '/settings' in u:
            return r({'passkeys_enabled': True, 'disable_signup': True, 'external': {'email': True}})
        if u.endswith('/registration/options'):
            return r({'challenge_id': 'reto-1', 'expires_at': 4102444800, 'options': {
                'challenge': b64u(b'reto-de-prueba-0123456789abcdef'), 'rp': {'id': 'localhost', 'name': 'DeereMax'},
                'user': {'id': b64u(b'usuario-1'), 'name': 'admin.prueba@ejemplo.test', 'displayName': 'Admin'},
                'pubKeyCredParams': [{'type': 'public-key', 'alg': -7}, {'type': 'public-key', 'alg': -257}],
                'authenticatorSelection': {'residentKey': 'required', 'userVerification': 'required'}, 'timeout': 60000}})
        if u.endswith('/authentication/options'):
            return r({'challenge_id': 'reto-2', 'expires_at': 4102444800, 'options': {
                'challenge': b64u(b'otro-reto-0123456789abcdefghijk'), 'rpId': 'localhost', 'userVerification': 'required', 'timeout': 60000}})
        if u.endswith('/authentication/verify'):
            assert 'signature' in json.dumps(request.post_data_json)
            s = arnes.sesion_falsa(rol)
            return r({**s, 'session': s, 'user': s['user']})
        if u.endswith('/registration/verify'):
            cuerpo = request.post_data_json
            assert cuerpo.get('challenge_id') == 'reto-1' and 'attestationObject' in json.dumps(cuerpo), cuerpo
            pk = {'id': 'pk-1', 'friendly_name': 'Passkey', 'created_at': '2026-11-29T12:00:00Z'}
            registradas.append(pk)
            return r(pk)
        if request.method == 'PATCH':
            registradas[0]['friendly_name'] = request.post_data_json['friendly_name']
            return r(registradas[0])
        if request.method == 'DELETE':
            registradas.clear()
            return r({})
        return r(registradas)
    page.context.route(re.compile(r'supabase\.co/auth/v1/(settings|passkeys)'), ruta)


def t_huella(browser):
    page, sim = arnes.abrir(browser, 'Super Admin', 1366, 900)
    registradas = [{'id': 'pk-0', 'friendly_name': 'iPhone · Safari', 'created_at': '2026-11-20T12:00:00Z'}]
    simular_passkeys(page, registradas)
    autenticador(page)
    page.reload()
    ir(page, 'Configuración')
    page.get_by_role('button', name='Registrar este dispositivo').click()
    expect(page.locator('.dm-huella-lista li')).to_have_count(2, timeout=10000)
    capturar(page, 'huella-registrada')
    page.on('dialog', lambda d: d.accept())
    page.locator('.dm-huella-lista button').first.click()
    expect(page.locator('.dm-huella-lista li')).to_have_count(0)
    assert page.evaluate("localStorage.getItem('deeremax_huella_en_dispositivo')") == '[]' or registradas == []
    assert not sim.errores, sim.errores
    page.context.close()


def t_huella_pendiente(browser):
    page, _ = arnes.abrir(browser, 'Super Admin', 1366, 900)
    ir(page, 'Configuración')
    expect(page.get_by_text('Falta un paso para activarla')).to_be_visible()
    capturar(page, 'huella-pendiente')
    simular_passkeys(page, [])
    page.get_by_role('button', name='Comprobar de nuevo').click()
    expect(page.get_by_role('button', name='Registrar este dispositivo')).to_be_visible()
    page.context.close()


def t_login(browser, passkeys):
    page, sim = arnes.abrir(browser, None, 390, 844, movil=True)
    if passkeys:
        simular_passkeys(page, [])
        page.reload()
    expect(page.locator('.dml-trazado')).to_be_visible()
    expect(page.locator('.dml[data-fase=lista] .dml-hoja')).to_be_visible(timeout=8000)
    page.wait_for_timeout(1300)
    logo = page.locator('.dml-logo-fondo img').bounding_box()
    assert abs(logo['x'] + logo['width'] / 2 - 195) < 3, f'logo descentrado {logo}'
    expect(page.get_by_role('button', name='Entrar con huella o Face ID')).to_have_count(1 if passkeys else 0)
    capturar(page, f"login-{'con' if passkeys else 'sin'}-huella")
    assert not sim.errores, sim.errores
    page.context.close()


def t_huella_obligatoria(browser):
    """Cuenta sin huella: entra con contraseña, la activa, vuelve al login y entra con ella."""
    page, sim = arnes.abrir(browser, None, 390, 844, movil=True)
    sim.rol = 'Operador'
    registradas = []
    simular_passkeys(page, registradas)
    autenticador(page)
    page.reload()
    page.locator('#dml-correo').fill('operador.prueba@ejemplo.test')
    page.locator('#dml-clave').fill('correcta-de-prueba')
    page.locator('button.login-submit').click()
    expect(page.get_by_role('heading', name='Activa tu huella')).to_be_visible(timeout=10000)
    assert page.locator('.dm-app').count() == 0, 'la app se abrió sin activar la huella'
    page.wait_for_timeout(2600)
    capturar(page, 'activar-huella')
    page.get_by_role('button', name='Activar huella o Face ID').click()
    expect(page.get_by_text('Huella activada. Ahora entra con ella.')).to_be_visible(timeout=10000)
    assert len(registradas) == 1
    assert page.evaluate("localStorage.getItem('deeremax-auth')") is None, 'la sesión siguió abierta'
    expect(page.locator('#dml-clave')).to_have_count(0)
    page.wait_for_timeout(2800)
    capturar(page, 'login-solo-huella')
    page.get_by_role('button', name='Entrar con huella o Face ID').click()
    page.wait_for_selector('.dm-dashboard', timeout=15000)
    assert not sim.errores, sim.errores
    page.context.close()


def t_huella_respaldo(browser):
    """Si la huella falla, hay salida: contraseña en el login y, tras dos fallos al activarla, entrar sin ella."""
    page, _ = arnes.abrir(browser, 'Operador', 390, 844, movil=True)
    simular_passkeys(page, [])
    autenticador(page)
    page.add_init_script("navigator.credentials.create = async () => { throw new DOMException('x', 'NotAllowedError') }")
    page.reload()
    for _i in range(2):
        page.get_by_role('button', name='Activar huella o Face ID').click(timeout=10000)
        expect(page.get_by_text('No se completó')).to_be_visible()
    page.get_by_role('button', name='Entrar sin huella por ahora').click()
    page.wait_for_selector('.dm-dashboard', timeout=15000)
    page.context.close()

    page, _ = arnes.abrir(browser, None, 390, 844, movil=True)
    simular_passkeys(page, [])
    page.add_init_script("localStorage.setItem('deeremax_huella_en_dispositivo', '[\"x\"]')")
    page.reload()
    page.get_by_role('button', name='No puedo usar mi huella').click(timeout=10000)
    expect(page.locator('#dml-clave')).to_be_visible()
    page.context.close()


def t_inactividad(browser):
    page, sim = arnes.abrir(browser, 'Operador', 390, 844, movil=True)
    page.wait_for_selector('.dm-dashboard', timeout=20000)
    page.clock.install()
    page.reload()
    page.clock.run_for(4000)
    page.wait_for_selector('.dm-dashboard', timeout=20000)
    page.clock.run_for(14 * 60_000 + 5000)
    expect(page.get_by_role('alertdialog', name='¿Sigues ahí?')).to_be_visible()
    capturar(page, 'inactividad')
    caja = page.get_by_role('button', name='Seguir en DeereMax').bounding_box()
    page.mouse.click(caja['x'] + 40, caja['y'] + 20)  # con el reloj detenido, click() espera cuadros que no llegan
    page.clock.run_for(2000)
    expect(page.get_by_role('alertdialog')).to_have_count(0)
    page.clock.run_for(10 * 60_000)
    assert page.locator('.dm-dashboard').count() == 1, 'se cerró antes de tiempo'
    page.clock.run_for(5 * 60_000 + 3000)
    for _i in range(4):  # cierre, dibujo del logotipo y tarjeta del login
        page.wait_for_timeout(300)
        page.clock.run_for(2500)
    expect(page.get_by_text('Tu sesión se cerró por 15 minutos sin uso')).to_be_visible(timeout=10000)
    assert page.evaluate("localStorage.getItem('deeremax-auth')") is None
    page.context.close()

    # App cerrada más de 15 minutos: al abrirla no restaura la sesión
    page, _ = arnes.abrir(browser, 'Operador', 390, 844, movil=True)
    page.add_init_script("if (!window.name) { window.name = 'v'; localStorage.setItem('deeremax_ultima_actividad', String(Date.now() - 16 * 60000)) }")
    page.reload()
    expect(page.get_by_text('Tu sesión se cerró por 15 minutos sin uso')).to_be_visible(timeout=10000)
    page.context.close()


def t_recuperar(browser):
    """El enlace del correo se abre en un navegador que nunca pidió el cambio (el caso de la app instalada)."""
    page, _ = arnes.abrir(browser, None, 390, 844, movil=True)
    pedidos = []
    page.on('request', lambda r: pedidos.append((r.method, r.url, r.post_data_json)) if r.method in ('POST', 'PUT') and '/auth/v1/' in r.url else None)
    page.get_by_role('button', name='¿Olvidaste tu contraseña?').click(timeout=10000)
    page.locator('#dml-correo-rec').fill('operador.prueba@ejemplo.test')
    page.get_by_role('button', name='Enviar enlace').click()
    expect(page.get_by_text('Si el correo está registrado')).to_be_visible()
    m, url, cuerpo = next(p for p in pedidos if '/recover' in p[1])
    assert 'redirect_to=http' in url and not cuerpo.get('code_challenge'), (url, cuerpo)
    page.context.close()

    s = arnes.sesion_falsa('Operador')
    ruta = f"/#access_token={s['access_token']}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery"
    page, sim = arnes.abrir(browser, None, 390, 844, movil=True)
    sim.rol = 'Operador'
    page.goto('about:blank')
    page.on('request', lambda r: pedidos.append((r.method, r.url, r.post_data_json)) if r.method == 'PUT' else None)
    page.goto(arnes.BASE_URL + ruta)
    expect(page.get_by_role('heading', name='Nueva contraseña')).to_be_visible(timeout=10000)
    assert 'access_token' not in page.url, page.url
    page.wait_for_timeout(1200)
    capturar(page, 'nueva-contrasena')
    page.locator('#dml-nueva').fill('solo-para-prueba-1')
    page.locator('#dml-confirmar').fill('solo-para-prueba-1')
    page.get_by_role('button', name='Guardar contraseña').click()
    page.wait_for_selector('.dm-dashboard', timeout=15000)
    assert any(m == 'PUT' and '/user' in u for m, u, _ in pedidos), 'no se guardó'
    assert not sim.errores, sim.errores
    page.context.close()

    page, _ = arnes.abrir(browser, None, 390, 844, movil=True)
    page.goto('about:blank')
    page.goto(arnes.BASE_URL + '/#error=access_denied&error_code=otp_expired&error_description=x')
    expect(page.get_by_text('Ese enlace ya se usó o venció')).to_be_visible(timeout=10000)
    page.context.close()


if __name__ == '__main__':
    srv = base.servir()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True)
            caso('Bitácora · escritorio: 10 por página, filtros y exportación completa', lambda br: t_bitacora(br, False), b)
            caso('Bitácora · celular', lambda br: t_bitacora(br, True), b)
            caso('Huella · registrar y quitar con autenticador virtual', t_huella, b)
            caso('Huella · pendiente en Supabase y "Comprobar de nuevo"', t_huella_pendiente, b)
            caso('Login · logotipo centrado; sin Passkeys no ofrece huella', lambda br: t_login(br, False), b)
            caso('Login · con Passkeys activo ofrece huella', lambda br: t_login(br, True), b)
            caso('Huella · obligatoria: activar, volver al login y entrar con ella', t_huella_obligatoria, b)
            caso('Huella · salidas de respaldo', t_huella_respaldo, b)
            caso('Sesión · se cierra a los 15 minutos sin uso', t_inactividad, b)
            caso('Contraseña · el enlace del correo funciona en cualquier navegador', t_recuperar, b)
            b.close()
    finally:
        srv.shutdown()
    for n, r, e in base.RESULTADOS:
        print(f"{'PASA ' if r else 'FALLA'}  {n}{'' if r else '  → ' + e}")
    sys.exit(0 if all(r for _, r, _ in base.RESULTADOS) else 1)
