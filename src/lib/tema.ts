import { aplicarColorAcento, leerColorAcento } from './apariencia'

export type ModoTema = 'light' | 'dark' | 'auto'

const CLAVE_TEMA = 'deeremax_theme_preference'
const consultaOscuro = () => window.matchMedia('(prefers-color-scheme: dark)')

export const leerPreferenciaTema = (): ModoTema => {
  try {
    const guardado = localStorage.getItem(CLAVE_TEMA)
    return guardado === 'light' || guardado === 'dark' || guardado === 'auto' ? guardado : 'auto'
  } catch {
    return 'auto'
  }
}

export const resolverTema = (modo: ModoTema): 'light' | 'dark' =>
  modo === 'auto' ? (consultaOscuro().matches ? 'dark' : 'light') : modo

/** Aplica modo y color. `color` permite previsualizar sin guardar (Configuración → Apariencia). */
export const aplicarTema = (modo: ModoTema, color: string = leerColorAcento()) => {
  const efectivo = resolverTema(modo)
  const root = document.documentElement
  root.classList.toggle('dark', efectivo === 'dark')
  root.dataset.theme = efectivo
  root.style.colorScheme = efectivo
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', efectivo === 'dark' ? '#0b1f14' : '#14532d')
  aplicarColorAcento(color, efectivo === 'dark')
}

export const guardarPreferenciaTema = (modo: ModoTema) => {
  try {
    localStorage.setItem(CLAVE_TEMA, modo)
  } catch {
    // almacenamiento no disponible
  }
  aplicarTema(modo)
  window.dispatchEvent(new CustomEvent('deeremax:tema', { detail: modo }))
}

/** Se llama una vez al iniciar: aplica la preferencia y escucha cambios del sistema en modo automático. */
export const inicializarTema = () => {
  aplicarTema(leerPreferenciaTema())
  consultaOscuro().addEventListener('change', () => {
    if (leerPreferenciaTema() === 'auto') aplicarTema('auto')
  })
}
