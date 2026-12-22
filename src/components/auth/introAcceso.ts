/** Pausa con el logotipo completo antes de seguir. */
export const PAUSA_COMPLETO_MS = 180

export const movimientoReducido = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** Si la pantalla de carga ya dibujó el logotipo, el login continúa desde ahí sin repetirlo. */
let cargaEnPantalla = false
export const marcarCarga = (visible: boolean) => {
  cargaEnPantalla = visible
}
export const vieneDeLaCarga = () => cargaEnPantalla
