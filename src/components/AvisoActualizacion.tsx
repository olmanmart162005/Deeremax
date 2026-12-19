import { useState } from 'react'
import { Loader2, RefreshCw, X } from 'lucide-react'
import { useNuevaVersion, VERSION_APP } from '../lib/version'
import { IsotipoDeereMax } from './auth/MarcaDeereMax'

const CLAVE_POSPUESTA = 'deeremax_actualizacion_pospuesta'

/** Aviso flotante de vidrio: "Hay una nueva versión" con el número y el botón Actualizar. */
export function AvisoActualizacion() {
  const { nueva, actualizando, actualizar, descartar } = useNuevaVersion()
  const [pospuesta, setPospuesta] = useState(() => {
    try {
      return sessionStorage.getItem(CLAVE_POSPUESTA)
    } catch {
      return null
    }
  })

  if (!nueva || pospuesta === nueva.build) return null

  const mismaVersion = nueva.version === VERSION_APP
  const posponer = () => {
    try {
      sessionStorage.setItem(CLAVE_POSPUESTA, nueva.build)
    } catch {
      // sin almacenamiento
    }
    setPospuesta(nueva.build)
    descartar()
  }

  return (
    <div className="dm-actualizacion print-hidden" role="status" aria-live="polite">
      <IsotipoDeereMax className="dm-actualizacion-logo" />
      <div className="dm-actualizacion-texto">
        <strong>Hay una nueva versión</strong>
        <span>
          Versión <b>{nueva.version}</b>
          {!mismaVersion && <> · tienes la {VERSION_APP}</>}
        </span>
      </div>
      <button type="button" className="dm-actualizacion-boton" onClick={() => void actualizar()} disabled={actualizando}>
        {actualizando ? <Loader2 size={16} className="dml-giro" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
        {actualizando ? 'Actualizando…' : 'Actualizar'}
      </button>
      <button type="button" className="dm-actualizacion-cerrar" onClick={posponer} aria-label="Recordármelo después">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
