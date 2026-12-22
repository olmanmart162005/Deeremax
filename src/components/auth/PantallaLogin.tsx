import { useEffect, useState } from 'react'
import { Eye, EyeOff, Fingerprint, Loader2, LockKeyhole, Mail, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { diagnosticarBiometria, iniciarSesionConPasskey, MENSAJES_BIOMETRIA, type EstadoBiometria } from '../../services/passkeys'
import { solicitarRecuperacion } from '../../services/recuperacion'
import { hayHuellaEnDispositivo } from '../../services/huellaDispositivo'
import { AccesoVidrio } from './AccesoVidrio'

const MAX_INTENTOS = 5
const BLOQUEO_MS = 30_000

type Props = {
  mensajeInicial?: string | null
  /** Aviso positivo, p. ej. tras activar la huella. */
  avisoInicial?: string | null
}

/**
 * Inicio de sesión exclusivamente con Supabase Auth.
 * Se eliminó el acceso alternativo con contraseña fija "123456" y los usuarios
 * simulados que permitían entrar a la interfaz sin autenticación real.
 */
export function PantallaLogin({ mensajeInicial, avisoInicial }: Props) {
  const [modo, setModo] = useState<'login' | 'recuperar'>('login')
  // Donde ya funcionó la huella, el login la pide directamente; la contraseña queda como respaldo.
  const [conHuella, setConHuella] = useState(hayHuellaEnDispositivo)
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState(mensajeInicial ?? '')
  const [info, setInfo] = useState('')
  const [procesando, setProcesando] = useState(false)
  const [mostrarContrasena, setMostrarContrasena] = useState(false)
  const [estadoBiometria, setEstadoBiometria] = useState<EstadoBiometria | null>(null)
  const [intentosFallidos, setIntentosFallidos] = useState(0)
  const [bloqueadoHasta, setBloqueadoHasta] = useState(0)
  const [ahora, setAhora] = useState(() => Date.now())

  useEffect(() => {
    let vivo = true
    void diagnosticarBiometria().then((estado) => {
      if (!vivo) return
      setEstadoBiometria(estado)
      if (estado !== 'disponible') setConHuella(false)
    })
    return () => {
      vivo = false
    }
  }, [])

  useEffect(() => {
    if (bloqueadoHasta <= ahora) return
    const t = window.setTimeout(() => setAhora(Date.now()), 1000)
    return () => window.clearTimeout(t)
  }, [bloqueadoHasta, ahora])

  const segundosBloqueo = Math.max(0, Math.ceil((bloqueadoHasta - ahora) / 1000))

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (segundosBloqueo > 0) return
    if (!supabase) {
      setError('El servicio de autenticación no está configurado.')
      return
    }

    setProcesando(true)
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: correo.trim().toLowerCase(),
      password: contrasena,
    })
    setProcesando(false)

    if (authError) {
      const fallidos = intentosFallidos + 1
      setIntentosFallidos(fallidos)
      if (fallidos >= MAX_INTENTOS) {
        setBloqueadoHasta(Date.now() + BLOQUEO_MS)
        setAhora(Date.now())
        setIntentosFallidos(0)
      }
      const msg = authError.message.toLowerCase()
      if (msg.includes('email not confirmed')) {
        setError('Tu correo aún no está confirmado. Solicita la activación al administrador.')
      } else if (authError.status === 429 || msg.includes('rate limit')) {
        setError('Demasiados intentos. Espera unos minutos antes de volver a intentar.')
      } else {
        // Mensaje genérico: no revela si el correo existe.
        setError('Correo o contraseña incorrectos.')
      }
      return
    }
    setContrasena('')
  }

  const onRecuperar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (!supabase) return
    setProcesando(true)
    const { error: err } = await solicitarRecuperacion(correo.trim().toLowerCase())
    setProcesando(false)
    if (err?.status === 429) {
      setError('Pediste varios enlaces seguidos. Espera unos minutos e intenta otra vez.')
      return
    }
    // Respuesta idéntica exista o no la cuenta (evita enumeración de usuarios).
    setInfo('Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa también el correo no deseado.')
  }

  const onBiometria = async () => {
    setError('')
    if (estadoBiometria && estadoBiometria !== 'disponible') {
      setError(MENSAJES_BIOMETRIA[estadoBiometria])
      return
    }
    setProcesando(true)
    const res = await iniciarSesionConPasskey()
    setProcesando(false)
    if (!res.exitoso && res.error) setError(res.error.includes('cancelada') ? 'No se completó. Toca el botón para intentarlo otra vez.' : res.error)
  }

  const irA = (m: 'login' | 'recuperar') => {
    setModo(m)
    setError('')
    setInfo('')
  }
  const enLogin = modo === 'login'

  return (
    <AccesoVidrio
      vista={modo}
      titulo={enLogin ? 'Bienvenido de nuevo' : 'Recuperar acceso'}
      detalle={enLogin ? (conHuella ? 'Entra con tu huella o Face ID.' : 'Entra con tu correo de DeereMax.') : 'Te enviamos un enlace seguro a tu correo.'}
      onVolver={() => irA('login')}
    >
      <div className="dml-panel dml-panel-login" aria-hidden={!enLogin}>
        {avisoInicial && !error && <p className="dml-exito" role="status">{avisoInicial}</p>}
        {conHuella ? (
          <div className="dml-solo-huella">
            <button type="button" className="dml-boton login-biometria" onClick={onBiometria} disabled={procesando} tabIndex={enLogin ? 0 : -1}>
              {procesando ? <><Loader2 size={18} className="dml-giro" aria-hidden="true" /> Verificando…</> : <><Fingerprint size={20} aria-hidden="true" /> Entrar con huella o Face ID</>}
            </button>
            <div role="alert" aria-live="assertive" className="dml-alerta">{error && enLogin ? <span className="error-text">{error}</span> : null}</div>
            <button type="button" className="dml-enlace dml-enlace-centro" onClick={() => { setError(''); setConHuella(false) }} tabIndex={enLogin ? 0 : -1}>
              No puedo usar mi huella
            </button>
          </div>
        ) : (
        <form className="login-form" onSubmit={onSubmit}>
          <div className="dml-campo">
            <label htmlFor="dml-correo" className="dml-etiqueta">Correo electrónico</label>
            <div className="dml-input-caja">
              <Mail size={18} aria-hidden="true" />
              <input
                id="dml-correo"
                className="dml-input"
                type="email"
                inputMode="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
                autoComplete="username webauthn"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="nombre@deeremax.com"
                maxLength={254}
                tabIndex={enLogin ? 0 : -1}
              />
            </div>
          </div>

          <div className="dml-campo">
            <label htmlFor="dml-clave" className="dml-etiqueta">Contraseña</label>
            <div className="dml-input-caja">
              <LockKeyhole size={18} aria-hidden="true" />
              <input
                id="dml-clave"
                className="dml-input"
                type={mostrarContrasena ? 'text' : 'password'}
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                maxLength={128}
                tabIndex={enLogin ? 0 : -1}
              />
              <button
                type="button"
                className="dml-ojo"
                onClick={() => setMostrarContrasena((prev) => !prev)}
                aria-label={mostrarContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={mostrarContrasena}
                tabIndex={enLogin ? 0 : -1}
              >
                {mostrarContrasena ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="dml-fila">
            <button type="button" className="dml-enlace" onClick={() => irA('recuperar')} tabIndex={enLogin ? 0 : -1}>
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <div role="alert" aria-live="assertive" className="dml-alerta">
            {segundosBloqueo > 0 ? (
              <span className="error-text">Demasiados intentos fallidos. Intenta de nuevo en {segundosBloqueo} s.</span>
            ) : error && enLogin ? (
              <span className="error-text">{error}</span>
            ) : null}
          </div>

          <button type="submit" disabled={procesando || segundosBloqueo > 0} className="dml-boton login-submit" tabIndex={enLogin ? 0 : -1}>
            {procesando ? <><Loader2 size={18} className="dml-giro" aria-hidden="true" /> Verificando…</> : 'Iniciar sesión'}
          </button>

          {estadoBiometria === 'disponible' && (
            <button type="button" className="dml-boton dml-boton-vidrio login-biometria" onClick={onBiometria} disabled={procesando} tabIndex={enLogin ? 0 : -1}>
              <Fingerprint size={18} aria-hidden="true" /> Entrar con huella o Face ID
            </button>
          )}
        </form>
        )}
      </div>

      <div className="dml-panel dml-panel-recuperar" aria-hidden={enLogin}>
        <form className="login-form" onSubmit={onRecuperar}>
          <p className="dml-ayuda">Escribe el correo de tu cuenta. Si está registrado, te llegará un enlace para crear una contraseña nueva.</p>
          <div className="dml-campo">
            <label htmlFor="dml-correo-rec" className="dml-etiqueta">Correo electrónico</label>
            <div className="dml-input-caja">
              <Mail size={18} aria-hidden="true" />
              <input
                id="dml-correo-rec"
                className="dml-input"
                type="email"
                inputMode="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
                autoComplete="username"
                autoCapitalize="none"
                placeholder="nombre@deeremax.com"
                maxLength={254}
                tabIndex={enLogin ? -1 : 0}
              />
            </div>
          </div>
          <div role="status" aria-live="polite" className="dml-alerta">
            {info ? <span className="info-text">{info}</span> : null}
            {error && !enLogin ? <span className="error-text">{error}</span> : null}
          </div>
          <button type="submit" disabled={procesando} className="dml-boton" tabIndex={enLogin ? -1 : 0}>
            {procesando ? <><Loader2 size={18} className="dml-giro" aria-hidden="true" /> Enviando…</> : <><Send size={17} aria-hidden="true" /> Enviar enlace</>}
          </button>
        </form>
      </div>
    </AccesoVidrio>
  )
}
