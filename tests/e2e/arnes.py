"""
Arnés E2E de DeereMax (Playwright, Python).

- Intercepta TODAS las llamadas a Supabase (*.supabase.co) y responde con DATOS SINTÉTICOS
  de prueba (claramente ficticios: productores "PRUEBA ..."). Nunca toca la base real.
- Cualquier escritura (POST/PATCH/DELETE a /rest/v1) se registra y se responde localmente,
  así las pruebas pueden verificar que un rol de solo lectura no intenta mutaciones.
- Inyecta una sesión simulada en el almacenamiento del navegador para probar la interfaz por
  rol. La seguridad real (RLS) se prueba aparte con supabase/tests/verificar_rls.sql.
"""
from __future__ import annotations

import base64
import json
import re
import time
from datetime import date, timedelta
from urllib.parse import urlparse, parse_qs

BASE_URL = 'http://localhost:5173'
HOY = date(2026, 11, 29)

USUARIOS = {
    'Super Admin': {'id': '11111111-1111-4111-8111-111111111111', 'email': 'admin.prueba@ejemplo.test', 'nombre': 'Admin Prueba'},
    'Operador': {'id': '22222222-2222-4222-8222-222222222222', 'email': 'operador.prueba@ejemplo.test', 'nombre': 'Operador Prueba'},
    'Supervisor': {'id': '33333333-3333-4333-8333-333333333333', 'email': 'supervisor.prueba@ejemplo.test', 'nombre': 'Supervisor Prueba'},
    'Pendiente': {'id': '44444444-4444-4444-8444-444444444444', 'email': 'pendiente.prueba@ejemplo.test', 'nombre': 'Pendiente Prueba'},
}


def _b64(obj) -> str:
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')


def sesion_falsa(rol: str) -> dict:
    u = USUARIOS[rol]
    exp = int(time.time()) + 3600
    token = f"{_b64({'alg': 'HS256', 'typ': 'JWT'})}.{_b64({'sub': u['id'], 'email': u['email'], 'role': 'authenticated', 'aud': 'authenticated', 'exp': exp})}.firma-de-prueba"
    return {
        'access_token': token,
        'token_type': 'bearer',
        'expires_in': 3600,
        'expires_at': exp,
        'refresh_token': 'refresh-de-prueba',
        'user': {
            'id': u['id'], 'aud': 'authenticated', 'role': 'authenticated', 'email': u['email'],
            'created_at': '2026-01-01T00:00:00Z', 'last_sign_in_at': '2026-11-29T14:05:00Z',
            'app_metadata': {'provider': 'email'}, 'user_metadata': {'nombre': u['nombre']},
        },
    }


# ---------------- Datos sintéticos ----------------
def _jueves(d: date) -> date:
    return d - timedelta(days=(d.weekday() - 3) % 7)


def semana_app(d: date) -> int:
    """Número de semana igual a date-fns getWeek(d, { weekStartsOn: 4 }) para fechas dentro del año."""
    primero = _jueves(date(d.year, 1, 1))
    return (_jueves(d) - primero).days // 7 + 1


def reporte_general(semana: int, anio: int):
    nombres = {p['id']: p['nombre'] for p in PRODUCTORES}
    filas = []
    for r in REPORTES:
        if r['semana'] != semana or r['anio'] != anio:
            continue
        d = r['detalle_reporte']
        ca = sum(x['cestas_a'] for x in d); ch = sum(x['cestas_h'] for x in d)
        aa = sum(x['americana_4'] + x['americana_5'] + x['americana_7'] for x in d)
        hh = sum(x['hindu_4'] + x['hindu_5'] + x['hindu_7'] for x in d)
        filas.append({'productor_id': r['productor_id'], 'productor': nombres[r['productor_id']],
                      'total_cestas_americanas_enviadas': ca, 'total_cestas_hindu_enviadas': ch,
                      'total_americanas_empacadas': aa, 'total_hindu_empacadas': hh,
                      'total_cestas_enviadas': ca + ch, 'total_cajas_empacadas': aa + hh,
                      'fecha_inicio': r['fecha_inicio'], 'fecha_fin': r['fecha_fin']})
    return sorted(filas, key=lambda f: f['productor'])


def construir_fixtures():
    nombres = ['PRUEBA ALFA', 'PRUEBA BETA', 'PRUEBA GAMMA', 'PRUEBA DELTA', 'PRUEBA ÉPSILON', 'PRUEBA ZETA', 'PRUEBA ETA', 'PRUEBA THETA']
    productores = []
    for i, n in enumerate(nombres):
        productores.append({
            'id': f'aaaaaaaa-0000-4000-8000-{i:012d}', 'codigo': f'P{i + 1:03d}', 'nombre': n,
            'telefono': None, 'finca': str(100 + i), 'sector': f'Sector {1 + i % 3}', 'observaciones': None,
            'activo': i != 7, 'foto_url': None, 'created_at': f'2026-0{1 + i % 8}-01T00:00:00Z',
        })
    reportes = []
    inicio_semana_actual = _jueves(HOY)
    for w in range(10):
        ini = inicio_semana_actual - timedelta(weeks=w)
        semana = semana_app(ini)
        for j, p in enumerate(productores[:7]):
            if (w + j) % 4 == 3:
                continue
            rid = f'bbbbbbbb-{w:04d}-4000-8000-{j:012d}'
            detalles = []
            dias = 7 if w else (HOY - ini).days + 1
            for d in range(dias):
                f = ini + timedelta(days=d)
                if (d + j) % 3 == 2:
                    continue
                base = 20 + (j * 7 + w * 3 + d * 5) % 25
                detalles.append({
                    'id': f'cccccccc-{w:04d}-{j:04d}-8000-{d:012d}', 'reporte_id': rid, 'fecha': f.isoformat(),
                    'cestas_a': base if j % 2 == 0 else 0, 'cestas_h': base if j % 2 == 1 or j == 4 else 0,
                    'americana_4': (base // 3) if j % 2 == 0 else 0, 'americana_5': (base // 4) if j % 2 == 0 else 0, 'americana_7': 2 if j % 2 == 0 else 0,
                    'hindu_4': (base // 3) if j % 2 == 1 or j == 4 else 0, 'hindu_5': (base // 5) if j % 2 == 1 or j == 4 else 0, 'hindu_7': 1 if j % 2 == 1 else 0,
                    'observaciones': None,
                    'created_at': f'{f.isoformat()}T15:00:00Z', 'updated_at': f'{f.isoformat()}T15:00:00Z',
                })
            reportes.append({
                'id': rid, 'productor_id': p['id'], 'semana': semana, 'anio': ini.year,
                'fecha_inicio': ini.isoformat(), 'fecha_fin': (ini + timedelta(days=6)).isoformat(),
                'total_cajas': 0, 'rendimiento_a': 0, 'rendimiento_h': 0, 'estado': '',
                'created_at': f'{ini.isoformat()}T12:00:00Z', 'detalle_reporte': detalles,
            })
    eventos = []
    acciones = [('auth', 'LOGIN', 'Inicio de sesión exitoso.', 'Autenticación'),
                ('create', 'REPORTE_SEMANAL_CREADO', 'Se creó un reporte semanal para PRUEBA ALFA.', 'Captura'),
                ('export', 'EXPORT_PDF', 'Se exportó un PDF (reporte-general-2026-48).', 'Reportes'),
                ('update', 'PRODUCTOR_ACTUALIZADO', 'Se actualizó el productor PRUEBA BETA.', 'Productores')]
    for k in range(18):
        t, a, d, m = acciones[k % 4]
        u = list(USUARIOS.values())[k % 3]
        eventos.append({
            'id': f'dddddddd-0000-4000-8000-{k:012d}', 'tipo': t, 'accion': a, 'descripcion': d, 'modulo': m,
            'usuario_id': u['id'], 'usuario_email': u['email'], 'usuario_nombre': u['nombre'], 'metadata': None,
            'created_at': f'2026-11-{29 - k // 3:02d}T{10 + k % 8:02d}:15:00Z',
        })
    return productores, reportes, eventos


PRODUCTORES, REPORTES, EVENTOS = construir_fixtures()


def total_cajas_en_rango(desde: str, hasta: str) -> int:
    total = 0
    for r in REPORTES:
        for d in r['detalle_reporte']:
            if desde <= d['fecha'] <= hasta:
                total += sum(d[k] for k in ('americana_4', 'americana_5', 'americana_7', 'hindu_4', 'hindu_5', 'hindu_7'))
    return total


class Simulador:
    def __init__(self, rol: str | None):
        self.rol = rol
        self.escrituras: list[tuple[str, str]] = []
        self.login_ok = False

    def perfil(self):
        if not self.rol:
            return None
        u = USUARIOS[self.rol]
        return {'id': u['id'], 'email': u['email'], 'nombre': u['nombre'], 'rol': self.rol, 'estado': 'activo',
                'cargo': None, 'telefono': None, 'foto_url': None, 'ultimo_acceso': '2026-11-28T20:00:00Z'}

    def manejar(self, route, request):
        url = urlparse(request.url)
        path = url.path
        metodo = request.method
        cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range'}
        if metodo == 'OPTIONS':
            return route.fulfill(status=204, headers={**cors, 'access-control-allow-methods': '*'})

        def json_resp(data, status=200, extra=None):
            return route.fulfill(status=status, body=json.dumps(data), headers={**cors, 'content-type': 'application/json', **(extra or {})})

        if path.startswith('/auth/v1/'):
            if path.endswith('/settings'):
                return json_resp({'external': {'email': True}, 'disable_signup': True, 'passkeys_enabled': False})
            if path.endswith('/token'):
                cuerpo = request.post_data_json or {}
                if cuerpo.get('password') == 'correcta-de-prueba':
                    self.login_ok = True
                    return json_resp(sesion_falsa(self.rol or 'Operador'))
                return json_resp({'code': 'invalid_credentials', 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'}, 400)
            if path.endswith('/logout'):
                return route.fulfill(status=204, headers=cors)
            if path.endswith('/user'):
                return json_resp(sesion_falsa(self.rol or 'Operador')['user'])
            if path.endswith('/recover'):
                return json_resp({})
            return json_resp({})

        if path.startswith('/rest/v1/'):
            if metodo == 'POST' and path.endswith('/rpc/reporte_general_semanal_productores'):
                cuerpo = request.post_data_json or {}
                return json_resp(reporte_general(int(cuerpo.get('p_semana', 0)), int(cuerpo.get('p_anio', 0))))
            if metodo != 'GET' and metodo != 'HEAD':
                tabla = path.split('/rest/v1/')[1]
                if not tabla.startswith('rpc/'):
                    self.escrituras.append((metodo, tabla))
                    return route.fulfill(status=201 if metodo == 'POST' else 204, headers=cors, body='' if metodo != 'POST' else '[]')
            tabla = path.split('/rest/v1/')[1]
            q = parse_qs(url.query)
            accept = request.headers.get('accept', '')
            if tabla == 'perfiles_usuario':
                if 'id' in q:
                    p = self.perfil()
                    if 'object' in accept:
                        return json_resp(p) if p else json_resp({'code': 'PGRST116', 'message': 'no rows'}, 406)
                    return json_resp([p] if p else [])
                return json_resp([{**self_perfil(r), } for r in ('Super Admin', 'Operador', 'Supervisor')])
            if tabla == 'productores':
                return json_resp(PRODUCTORES)
            if tabla == 'reportes':
                offset = int(q.get('offset', ['0'])[0])
                limit = int(q.get('limit', ['1000'])[0])
                datos = sorted(REPORTES, key=lambda r: r['fecha_inicio'], reverse=True)
                if 'productor_id' in q:
                    pid = q['productor_id'][0].replace('eq.', '')
                    datos = [r for r in datos if r['productor_id'] == pid]
                return json_resp(datos[offset:offset + limit])
            if tabla == 'auditoria_eventos':
                datos = EVENTOS
                if self.rol == 'Operador':
                    datos = [e for e in EVENTOS if e['usuario_id'] == USUARIOS['Operador']['id']]
                for campo in ('tipo', 'usuario_nombre', 'modulo'):
                    if campo in q and q[campo][0].startswith('eq.'):
                        datos = [e for e in datos if e[campo] == q[campo][0][3:]]
                if 'or' in q:
                    buscado = re.search(r'ilike\.%(.*?)%', q['or'][0]).group(1).lower()
                    datos = [e for e in datos if any(buscado in e[c].lower() for c in ('descripcion', 'usuario_nombre', 'modulo'))]
                offset, limit, total = int(q.get('offset', ['0'])[0]), int(q.get('limit', ['1000'])[0]), len(datos)
                datos = sorted(datos, key=lambda e: e['created_at'], reverse=True)[offset:offset + limit]
                return json_resp(datos, extra={'content-range': f'{offset}-{offset + len(datos) - 1}/{total}' if datos else f'*/{total}'})
            if tabla.startswith('rpc/'):
                return json_resp([])
            return json_resp([])

        if path.startswith('/functions/v1/') or path.startswith('/storage/v1/'):
            self.escrituras.append((metodo, path))
            return json_resp({'error': 'no disponible en pruebas'}, 404)
        return route.continue_()


def self_perfil(rol):
    u = USUARIOS[rol]
    return {'id': u['id'], 'email': u['email'], 'nombre': u['nombre'], 'rol': rol, 'estado': 'activo', 'created_at': '2026-01-01T00:00:00Z'}


def abrir(browser, rol: str | None, ancho=1366, alto=768, tema='light', navidad=None, movil=False, ruta='/'):
    """Crea un contexto con sesión del rol indicado (None = sin sesión) y devuelve (page, simulador)."""
    ctx = browser.new_context(viewport={'width': ancho, 'height': alto}, is_mobile=movil, has_touch=movil,
                              color_scheme='dark' if tema == 'dark' else 'light', device_scale_factor=1)
    sim = Simulador(rol)
    ctx.route(re.compile(r'https://[a-z0-9]+\.supabase\.co/.*'), sim.manejar)
    init = {'deeremax_theme_preference': tema, 'deeremax_recordar_sesion': 'true'}
    if rol:
        init['deeremax-auth'] = json.dumps(sesion_falsa(rol))
    ctx.add_init_script(
        'try{' + ''.join(f'localStorage.setItem({json.dumps(k)}, {json.dumps(v)});' for k, v in init.items()) + '}catch(e){}'
    )
    page = ctx.new_page()
    errores: list[str] = []
    page.on('pageerror', lambda e: errores.append(str(e)))
    sim.errores = errores
    q = '' if navidad is None else f'?navidad={1 if navidad else 0}'
    page.goto(f'{BASE_URL}{ruta}{q}')
    return page, sim
