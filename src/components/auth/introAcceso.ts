/** Lo que tarda en dibujarse el logotipo (ver TRAZOS en MarcaDeereMax.tsx). */
export const DURACION_TRAZADO_MS = 1650

export const movimientoReducido = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** Si la pantalla de carga ya dibujó el logotipo, el login continúa desde ahí sin repetirlo. */
let cargaEnPantalla = false
export const marcarCarga = (visible: boolean) => {
  cargaEnPantalla = visible
}
export const vieneDeLaCarga = () => cargaEnPantalla
