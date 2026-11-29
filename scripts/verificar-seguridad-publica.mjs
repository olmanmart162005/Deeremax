#!/usr/bin/env node
/**
 * DeereMax · Verificación de exposición pública (solo lectura).
 *
 * Usa únicamente la clave pública (anon/publishable) del archivo .env, tal como
 * lo haría cualquier persona en internet, y comprueba que NO pueda leer datos.
 * No realiza escrituras. No imprime claves.
 *
 *   node scripts/verificar-seguridad-publica.mjs
 */
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)

const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error('Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en .env')
  process.exit(2)
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' }
const tablas = ['productores', 'reportes', 'detalle_reporte', 'perfiles_usuario', 'auditoria_eventos', 'notificaciones']
let fallas = 0

const linea = (ok, texto) => {
  if (!ok) fallas += 1
  console.log(`${ok ? 'OK   ' : 'FALLA'}  ${texto}`)
}

for (const tabla of tablas) {
  const res = await fetch(`${url}/rest/v1/${tabla}?select=id&limit=1`, { headers })
  const rango = res.headers.get('content-range') || ''
  const total = Number(rango.split('/')[1] || 0)
  const bloqueado = res.status === 401 || res.status === 403 || res.status === 404 || total === 0
  linea(bloqueado, `anon SELECT ${tabla.padEnd(18)} -> http ${res.status}, filas visibles: ${Number.isFinite(total) ? total : '?'}`)
}

const rpc = await fetch(`${url}/rest/v1/rpc/reporte_general_semanal_productores`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_semana: 30, p_anio: 2026 }),
})
const rpcBody = rpc.ok ? await rpc.json() : []
linea(!rpc.ok || (Array.isArray(rpcBody) && rpcBody.length === 0), `anon RPC reporte_general_semanal  -> http ${rpc.status}`)

const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } }).then((r) => r.json())
linea(settings.disable_signup === true, `Registro público deshabilitado (disable_signup=${settings.disable_signup})`)
console.log(`INFO   Passkeys habilitados en Supabase Auth: ${settings.passkeys_enabled === true ? 'sí' : 'no'}`)

console.log(`\n${fallas === 0 ? 'Sin exposición pública detectada.' : `${fallas} verificación(es) fallaron.`}`)
process.exit(fallas === 0 ? 0 : 1)
