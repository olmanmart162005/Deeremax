import { useEffect, useState } from 'react'

/**
 * Temporada navideña de DeereMax: capa visual TEMPORAL.
 *
 * - Activa del 1 al 31 de diciembre de 2026 (hora de Honduras, UTC-6, sin horario de verano).
 * - El 1 de enero de 2027 se desactiva sola: el hook re-evalúa cada minuto, así que una
 *   sesión abierta en Nochevieja vuelve al aspecto corporativo sin recargar.
 * - No modifica datos, configuraciones ni el branding permanente: solo agrega la clase
 *   `temporada-navidad` a <html> y muestra componentes decorativos.
 *
 * Para futuras temporadas basta con agregar otro rango a TEMPORADAS_NAVIDAD.
 */
export const ZONA_HORARIA_HONDURAS = 'America/Tegucigalpa'

export const TEMPORADAS_NAVIDAD: ReadonlyArray<{ inicio: string; fin: string }> = [
  { inicio: '2026-12-01', fin: '2026-12-31' },
]

const formateador = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_HONDURAS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Fecha calendario (YYYY-MM-DD) en Honduras para un instante dado. */
export const fechaEnHonduras = (instante: Date = new Date()): string => formateador.format(instante)

/** Hora (0-23) en Honduras. */
export const horaEnHonduras = (instante: Date = new Date()): number =>
  Number(
    new Intl.DateTimeFormat('en-US', { timeZone: ZONA_HORARIA_HONDURAS, hour: 'numeric', hourCycle: 'h23' }).format(instante),
  )

export const esTemporadaNavidad = (instante: Date = new Date()): boolean => {
  const hoy = fechaEnHonduras(instante)
  return TEMPORADAS_NAVIDAD.some(({ inicio, fin }) => hoy >= inicio && hoy <= fin)
}

/**
 * Vista previa SOLO en desarrollo local: `?navidad=1` fuerza la temporada y `?navidad=0`
 * la apaga. En producción se ignora por completo.
 */
const leerVistaPrevia = (): boolean | null => {
  if (!import.meta.env.DEV) return null
  try {
    const param = new URLSearchParams(window.location.search).get('navidad')
    if (param === '1' || param === '0') sessionStorage.setItem('deeremax_preview_navidad', param)
    const guardado = sessionStorage.getItem('deeremax_preview_navidad')
    return guardado === '1' ? true : guardado === '0' ? false : null
  } catch {
    return null
  }
}

export const temporadaNavidadActiva = (instante: Date = new Date()): boolean =>
  leerVistaPrevia() ?? esTemporadaNavidad(instante)

export const useTemporadaNavidad = (): boolean => {
  const [activa, setActiva] = useState(() => temporadaNavidadActiva())

  useEffect(() => {
    const evaluar = () => setActiva(temporadaNavidadActiva())
    const intervalo = window.setInterval(evaluar, 60_000)
    document.addEventListener('visibilitychange', evaluar)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', evaluar)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('temporada-navidad', activa)
  }, [activa])

  return activa
}

/* ---------- Preferencia de nieve (desactivable por el usuario) ---------- */
const CLAVE_NIEVE = 'deeremax_nieve_activada'

export const leerPreferenciaNieve = (): boolean => {
  try {
    return localStorage.getItem(CLAVE_NIEVE) !== 'false'
  } catch {
    return true
  }
}

export const guardarPreferenciaNieve = (activada: boolean) => {
  try {
    localStorage.setItem(CLAVE_NIEVE, activada ? 'true' : 'false')
  } catch {
    // ignorar
  }
  window.dispatchEvent(new CustomEvent('deeremax:nieve', { detail: activada }))
}

export const usePreferenciaNieve = (): [boolean, (v: boolean) => void] => {
  const [activada, setActivada] = useState(leerPreferenciaNieve)
  useEffect(() => {
    const sync = (e: Event) => setActivada((e as CustomEvent<boolean>).detail)
    window.addEventListener('deeremax:nieve', sync)
    return () => window.removeEventListener('deeremax:nieve', sync)
  }, [])
  return [activada, guardarPreferenciaNieve]
}

export const prefiereMovimientoReducido = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Saludo según la hora de Honduras. */
export const saludoSegunHora = (instante: Date = new Date()): string => {
  const h = horaEnHonduras(instante)
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}
