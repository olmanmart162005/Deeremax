import { useCallback, useEffect, useRef, useState } from 'react'
import { Fingerprint, Laptop, Loader2, Plus, RefreshCw, Smartphone, Trash2 } from 'lucide-react'
import type { PasskeyRegistrada } from '../types'
import { fechaCorta } from '../lib/formato'
import { olvidarConfiguracionAuth, supabase } from '../lib/supabase'
import { olvidarHuella } from '../services/huellaDispositivo'
import {
  detectarNombreDispositivo,
  diagnosticarBiometria,
  listarPasskeys,
  MENSAJES_BIOMETRIA,
  registrarPasskey,
  revocarPasskey,
  type EstadoBiometria,
} from '../services/passkeys'

export type EstadoHuella = { activada: boolean | null; dispositivos: number }

/** Alta y baja de la huella / Face ID de la cuenta. Se usa en Configuración y en Centro de Seguridad. */
export function HuellaDispositivos({
  className = '',
  esAdmin,
  onNotificarExito,
  onNotificarError,
  onRegistrarAuditoria,
  onEstado,
}: {
  className?: string
  esAdmin: boolean
  onNotificarExito: (msg: string) => void
  onNotificarError: (msg: string) => void
  onRegistrarAuditoria: (accion: string, descripcion: string) => Promise<void>
  onEstado?: (e: EstadoHuella) => void
}) {
  const [estado, setEstado] = useState<EstadoBiometria | null>(null)
  const [passkeys, setPasskeys] = useState<PasskeyRegistrada[]>([])
  const [ocupado, setOcupado] = useState<string | null>(null)

  const avisos = useRef({ onNotificarError, onEstado })
  useEffect(() => {
    avisos.current = { onNotificarError, onEstado }
  }, [onNotificarError, onEstado])

  const cargar = useCallback(async () => {
    const e = await diagnosticarBiometria()
    const res = e === 'disponible' ? await listarPasskeys() : { passkeys: [] as PasskeyRegistrada[], error: undefined }
    setEstado(e)
    setPasskeys(res.passkeys)
    if (res.error) avisos.current.onNotificarError(res.error)
    avisos.current.onEstado?.({ activada: e === 'disponible', dispositivos: res.passkeys.length })
    return e
  }, [])

  useEffect(() => {
    // La primera carga actualiza el estado al resolver, no de forma síncrona.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar()
  }, [cargar])

  const registrar = async () => {
    setOcupado('nuevo')
    const res = await registrarPasskey()
    if (res.exitoso) {
      onNotificarExito('Listo: ya puedes entrar con tu huella en este dispositivo.')
      await onRegistrarAuditoria('BIOMETRIA_REGISTRADA', `Se registró la huella en ${detectarNombreDispositivo()}.`)
      await cargar()
    } else if (res.error && !res.error.includes('cancelada')) {
      onNotificarError(res.error)
    }
    setOcupado(null)
  }

  const quitar = async (pk: PasskeyRegistrada) => {
    const nombre = pk.friendly_name || 'este dispositivo'
    if (!window.confirm(`¿Quitar la huella de ${nombre}? Para volver a usarla tendrás que registrarla de nuevo.`)) return
    setOcupado(pk.id)
    const res = await revocarPasskey(pk.id)
    if (res.exitoso) {
      const { data } = await supabase.auth.getSession()
      if (passkeys.length <= 1 && data.session) olvidarHuella(data.session.user.id)
      onNotificarExito('Huella quitada.')
      await onRegistrarAuditoria('BIOMETRIA_REVOCADA', `Se quitó la huella de ${nombre}.`)
      await cargar()
    } else {
      onNotificarError(res.error || 'No se pudo quitar la huella.')
    }
    setOcupado(null)
  }

  const comprobar = async () => {
    setOcupado('comprobar')
    olvidarConfiguracionAuth()
    if ((await cargar()) === 'disponible') onNotificarExito('La huella ya está activada. Registra este dispositivo.')
    setOcupado(null)
  }

  return (
    <article className={`dm-huella ${className}`} aria-labelledby="titulo-huella">
      <header className="dm-huella-cabecera">
        <span className="dm-huella-icono" aria-hidden="true"><Fingerprint size={24} /></span>
        <div>
          <h2 id="titulo-huella">Huella y Face ID</h2>
          <p>Entra sin escribir la contraseña. Tu huella nunca sale del dispositivo.</p>
        </div>
      </header>

      {estado === null ? (
        <div className="skeleton-lista" aria-busy="true"><div className="skeleton-fila" /></div>
      ) : estado !== 'disponible' ? (
        <div className="dm-huella-aviso" role="status">
          <strong>{estado === 'servidor-desactivado' ? 'Falta un paso para activarla' : 'No disponible aquí'}</strong>
          <p>
            {estado === 'servidor-desactivado' && esAdmin
              ? 'Activa Passkeys en Supabase (Authentication → Passkeys) y vuelve a comprobar.'
              : MENSAJES_BIOMETRIA[estado]}
          </p>
          {estado === 'servidor-desactivado' && (
            <button type="button" className="ghost" onClick={() => void comprobar()} disabled={ocupado !== null}>
              <RefreshCw size={15} className={ocupado === 'comprobar' ? 'animate-spin' : ''} aria-hidden="true" /> Comprobar de nuevo
            </button>
          )}
        </div>
      ) : (
        <>
          {passkeys.length > 0 && (
            <ul className="dm-huella-lista">
              {passkeys.map((pk) => {
                const Icono = /iphone|android|samsung|galaxy|ipad/i.test(pk.friendly_name || '') ? Smartphone : Laptop
                return (
                  <li key={pk.id}>
                    <Icono size={20} aria-hidden="true" />
                    <div>
                      <strong>{pk.friendly_name || 'Dispositivo'}</strong>
                      <small>
                        Registrado el {fechaCorta(pk.created_at)}
                        {pk.last_used_at ? ` · Último uso ${fechaCorta(pk.last_used_at)}` : ''}
                      </small>
                    </div>
                    <button type="button" className="danger" onClick={() => void quitar(pk)} disabled={ocupado !== null} aria-label={`Quitar la huella de ${pk.friendly_name || 'dispositivo'}`}>
                      {ocupado === pk.id ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Trash2 size={15} aria-hidden="true" />} Quitar
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <button type="button" className="dm-huella-registrar" onClick={() => void registrar()} disabled={ocupado !== null}>
            {ocupado === 'nuevo' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
            {ocupado === 'nuevo' ? 'Esperando tu huella…' : 'Registrar este dispositivo'}
          </button>
        </>
      )}
    </article>
  )
}
