import { Timer } from 'lucide-react'

/** Último minuto antes de cerrar la sesión. Cualquier toque o tecla la mantiene abierta. */
export function AvisoInactividad({ segundos }: { segundos: number }) {
  return (
    <div className="overlay-modal print-hidden dm-inactividad">
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="titulo-inactividad">
        <Timer size={30} aria-hidden="true" />
        <h3 id="titulo-inactividad">¿Sigues ahí?</h3>
        <p>Tu sesión se cerrará en <b>{segundos} s</b>. Lo que no hayas guardado se perderá.</p>
        <button type="button" autoFocus>Seguir en DeereMax</button>
      </div>
    </div>
  )
}
