import { useCallback, useEffect, useState } from 'react'

export const VERSION_APP = __APP_VERSION__
export const BUILD_APP = __APP_BUILD__

export type InfoVersion = { version: string; build: string }

const INTERVALO_MS = 5 * 60_000

/** Consulta /version.json sin caché. En desarrollo no existe: devuelve null. */
async function leerVersionPublicada(): Promise<InfoVersion | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    const d = (await r.json()) as Partial<InfoVersion>
    return typeof d.version === 'string' && typeof d.build === 'string' ? { version: d.version, build: d.build } : null
  } catch {
    return null
  }
}

/**
 * Detecta si se publicó una compilación nueva (al abrir, al volver a la app y cada 5 min).
 * `actualizar` descarga el nuevo service worker y recarga la página con la versión nueva.
 */
export function useNuevaVersion() {
  const [nueva, setNueva] = useState<InfoVersion | null>(null)
  const [actualizando, setActualizando] = useState(false)

  useEffect(() => {
    let vivo = true
    const revisar = async () => {
      if (document.visibilityState === 'hidden') return
      const info = await leerVersionPublicada()
      if (vivo && info && info.build !== BUILD_APP) setNueva(info)
    }
    void revisar()
    const t = window.setInterval(revisar, INTERVALO_MS)
    const alVolver = () => document.visibilityState === 'visible' && void revisar()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      vivo = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [])

  const actualizar = useCallback(async () => {
    setActualizando(true)
    try {
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg) {
        await reg.update()
        const pendiente = reg.installing ?? reg.waiting
        if (pendiente) {
          // El service worker nuevo toma el control solo (autoUpdate); se espera un máximo de 6 s.
          await new Promise<void>((resolve) => {
            const fin = window.setTimeout(resolve, 6000)
            navigator.serviceWorker.addEventListener('controllerchange', () => {
              window.clearTimeout(fin)
              resolve()
            }, { once: true })
            pendiente.postMessage?.({ type: 'SKIP_WAITING' })
          })
        }
      }
    } catch {
      // sin service worker: basta con recargar
    }
    window.location.reload()
  }, [])

  return { nueva, actualizando, actualizar, descartar: () => setNueva(null) }
}
