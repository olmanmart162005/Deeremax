import { createClient, type SupportedStorage } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableFromEnv = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const anonFromEnv = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const supabasePublishableKey = publishableFromEnv || anonFromEnv

export const supabaseConfigError = !supabaseUrl || !supabasePublishableKey
  ? 'Faltan variables de Supabase: VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (o VITE_SUPABASE_ANON_KEY).'
  : null

/**
 * "Recordar mi sesión":
 *  - activado  -> la sesión de Supabase se guarda en localStorage (sobrevive al cerrar el navegador)
 *  - desactivado -> se guarda en sessionStorage (se elimina al cerrar la pestaña/navegador)
 * La preferencia en sí no es sensible y se guarda en localStorage.
 */
const CLAVE_RECORDAR = 'deeremax_recordar_sesion'

export const obtenerPreferenciaRecordar = (): boolean => {
  try {
    return localStorage.getItem(CLAVE_RECORDAR) !== 'false'
  } catch {
    return true
  }
}

export const guardarPreferenciaRecordar = (recordar: boolean) => {
  try {
    localStorage.setItem(CLAVE_RECORDAR, recordar ? 'true' : 'false')
  } catch {
    // almacenamiento no disponible (modo privado): se usa el comportamiento por defecto
  }
}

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
      if (obtenerPreferenciaRecordar()) {
        localStorage.setItem(key, value)
        sessionStorage.removeItem(key)
      } else {
        sessionStorage.setItem(key, value)
        localStorage.removeItem(key)
      }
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
        storageKey: 'deeremax-auth',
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
