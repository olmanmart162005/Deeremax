// DeereMax · Edge Function: administración de usuarios (solo Super Admin).
//
// La service_role key vive únicamente aquí (variable de entorno del servidor de
// Supabase); nunca llega al navegador.
//
// Despliegue:
//   supabase functions deploy admin-usuarios
//   supabase secrets set ALLOWED_ORIGINS="https://tu-dominio.app,http://localhost:5173"
//
// Acciones (POST JSON):
//   { "accion": "crear", "email", "password", "nombre", "rol", "cargo?", "telefono?" }
//   { "accion": "estado", "userId", "activo": boolean }
import { createClient } from 'npm:@supabase/supabase-js@2.110.7'

const ROLES = new Set(['Super Admin', 'Operador', 'Supervisor'])
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const corsHeaders = (origin: string | null): Record<string, string> => {
  const allow = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0] ?? 'null'
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const json = (status: number, body: unknown, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json(405, { error: 'Método no permitido' }, origin)

  const url = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const authHeader = req.headers.get('Authorization') ?? ''

  // 1. Verificar identidad y rol del solicitante con SU propio token (respeta RLS).
  const comoSolicitante = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } })
  const { data: userData, error: userError } = await comoSolicitante.auth.getUser()
  if (userError || !userData.user) return json(401, { error: 'Sesión inválida' }, origin)

  const { data: esAdmin, error: rolError } = await comoSolicitante.rpc('dm_es_super_admin')
  if (rolError || esAdmin !== true) return json(403, { error: 'Solo el Super Admin puede administrar usuarios' }, origin)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json(400, { error: 'JSON inválido' }, origin)
  }

  if (body.accion === 'crear') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const nombre = String(body.nombre ?? '').trim().slice(0, 120)
    const rol = String(body.rol ?? '')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'Correo inválido' }, origin)
    if (password.length < 10) return json(400, { error: 'La contraseña debe tener al menos 10 caracteres' }, origin)
    if (!nombre) return json(400, { error: 'El nombre es obligatorio' }, origin)
    if (!ROLES.has(rol)) return json(400, { error: 'Rol inválido' }, origin)

    const { data: creado, error: crearError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre },
    })
    if (crearError || !creado.user) return json(400, { error: crearError?.message ?? 'No se pudo crear' }, origin)

    const { error: perfilError } = await admin.from('perfiles_usuario').upsert({
      id: creado.user.id,
      email,
      nombre,
      rol,
      estado: 'activo',
      cargo: String(body.cargo ?? '').slice(0, 120) || null,
      telefono: String(body.telefono ?? '').slice(0, 40) || null,
    })
    if (perfilError) return json(500, { error: `Usuario creado, pero el perfil falló: ${perfilError.message}` }, origin)

    await admin.from('auditoria_eventos').insert({
      tipo: 'user',
      accion: 'USUARIO_CREADO',
      descripcion: `Se creó el usuario ${email} con rol ${rol}.`,
      modulo: 'Usuarios',
      usuario_id: userData.user.id,
      usuario_email: userData.user.email,
      metadata: { nuevoUsuarioId: creado.user.id, rol },
    })
    return json(200, { id: creado.user.id }, origin)
  }

  if (body.accion === 'estado') {
    const userId = String(body.userId ?? '')
    const activo = body.activo === true
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return json(400, { error: 'userId inválido' }, origin)
    if (userId === userData.user.id && !activo) return json(400, { error: 'No puedes desactivar tu propia cuenta' }, origin)

    // Bloquea/desbloquea el inicio de sesión en Auth (además del estado del perfil, que aplica RLS).
    const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: activo ? 'none' : '876000h' })
    if (error) return json(400, { error: error.message }, origin)
    return json(200, { ok: true }, origin)
  }

  return json(400, { error: 'Acción no soportada' }, origin)
})
