import { createClient, type SupportedStorage } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableFromEnv = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const anonFromEnv = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const supabasePublishableKey = publishableFromEnv || anonFromEnv

export const supabaseConfigError = !supabaseUrl || !supabasePublishableKey
  ? 'Faltan variables de Supabase: VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (o VITE_SUPABASE_ANON_KEY).'
  : null

const CLAVE_SESION = 'deeremax-auth'

/** La sesión vive en localStorage y se cierra a los 15 minutos sin uso (ver services/inactividad.ts). */
const almacenSesion: SupportedStorage = {
  getItem: (key) => {
    try {
      return sessionStorage.getItem(key) ?? localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value)
      sessionStorage.removeItem(key)
    } catch {
      // ignorar
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    } catch {
      // ignorar
    }
  },
}

if (supabaseConfigError) {
  console.error('Configuración de Supabase incompleta.')
}

export const supabase = supabaseConfigError
  ? (null as unknown as ReturnType<typeof createClient>)
  : createClient(supabaseUrl as string, supabasePublishableKey as string, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: CLAVE_SESION,
        storage: almacenSesion,
        experimental: { passkey: true },
      },
    })

export type ConfiguracionAuthPublica = {
  passkeysHabilitados: boolean
  registroPublico: boolean
}

let configuracionAuthCache: Promise<ConfiguracionAuthPublica> | null = null

/** Lee la configuración pública de Supabase Auth (no requiere sesión, no expone secretos). */
export const obtenerConfiguracionAuth = (): Promise<ConfiguracionAuthPublica> => {
  if (supabaseConfigError) return Promise.resolve({ passkeysHabilitados: false, registroPublico: false })
  if (!configuracionAuthCache) {
    configuracionAuthCache = fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabasePublishableKey as string },
    })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((s: { passkeys_enabled?: boolean; disable_signup?: boolean }) => ({
        passkeysHabilitados: s.passkeys_enabled === true,
        registroPublico: s.disable_signup === false,
      }))
      .catch(() => {
        // Un fallo de red no se guarda: la próxima consulta vuelve a intentarlo.
        configuracionAuthCache = null
        return { passkeysHabilitados: false, registroPublico: false }
      })
  }
  return configuracionAuthCache
}

/** Obliga a leer de nuevo la configuración (p. ej. después de activar Passkeys en Supabase). */
export const olvidarConfiguracionAuth = () => {
  configuracionAuthCache = null
}

/** Cierra la sesión de este dispositivo aunque no haya internet. */
export const cerrarSesionLocal = async () => {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (!error) return
  } catch {
    // sin red
  }
  almacenSesion.removeItem(CLAVE_SESION)
}
