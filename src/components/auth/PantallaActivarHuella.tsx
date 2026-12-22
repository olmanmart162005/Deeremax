import { useState } from 'react'
import { Fingerprint, Loader2, LogOut } from 'lucide-react'
import { registrarPasskey } from '../../services/passkeys'
import { AccesoVidrio } from './AccesoVidrio'

/** Fallos seguidos tras los que se deja entrar sin huella, para no dejar a nadie fuera por un problema del equipo. */
const INTENTOS_ANTES_DE_OMITIR = 2

/** Paso obligatorio para las cuentas sin huella: se registra y luego se entra con ella. */
export function PantallaActivarHuella({
  nombre,
  onActivada,
  onOmitir,
  onCerrarSesion,
}: {
  nombre: string
  onActivada: () => void | Promise<void>
  onOmitir: () => void
  onCerrarSesion: () => void
}) {
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')
  const [fallos, setFallos] = useState(0)

  const activar = async () => {
    setError('')
    setProcesando(true)
    const res = await registrarPasskey()
    if (res.exitoso || res.yaRegistrado) {
      await onActivada()
      return
    }
    setProcesando(false)
    setFallos((n) => n + 1)
    setError(res.error?.includes('cancelada') ? 'No se completó. Toca el botón y confirma con tu huella o tu rostro.' : (res.error ?? 'No se pudo activar.'))
  }

  return (
    <AccesoVidrio vista="activar-huella" titulo="Activa tu huella" detalle={`${nombre}, desde ahora entrarás con tu huella o Face ID.`}>
      <div className="dml-panel">
        <div className="dml-huella"><Fingerprint size={44} strokeWidth={1.6} aria-hidden="true" /></div>
        <p className="dml-ayuda">Al activarla volverás al inicio de sesión para entrar con ella. Tu huella nunca sale de este dispositivo.</p>
        <div role="alert" className="dml-alerta">{error && <span className="error-text">{error}</span>}</div>
        <button type="button" className="dml-boton" onClick={() => void activar()} disabled={procesando}>
          {procesando ? <><Loader2 size={18} className="dml-giro" aria-hidden="true" /> Esperando tu huella…</> : <><Fingerprint size={18} aria-hidden="true" /> Activar huella o Face ID</>}
        </button>
        {fallos >= INTENTOS_ANTES_DE_OMITIR && (
          <button type="button" className="dml-boton dml-boton-vidrio" onClick={onOmitir} disabled={procesando}>Entrar sin huella por ahora</button>
        )}
        <button type="button" className="dml-enlace dml-enlace-centro" onClick={onCerrarSesion} disabled={procesando}>
          <LogOut size={14} aria-hidden="true" /> Cerrar sesión
        </button>
      </div>
    </AccesoVidrio>
  )
}
