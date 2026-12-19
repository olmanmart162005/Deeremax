import { useEffect, useState } from 'react'
import { Eye, EyeOff, Fingerprint, Loader2, LockKeyhole, Mail, Send } from 'lucide-react'
import { guardarPreferenciaRecordar, obtenerPreferenciaRecordar, supabase } from '../../lib/supabase'
import { diagnosticarBiometria, esWebAuthnSoportado, iniciarSesionConPasskey, MENSAJES_BIOMETRIA, type EstadoBiometria } from '../../services/passkeys'
import { AccesoOndas } from './AccesoOndas'

const MAX_INTENTOS = 5
const BLOQUEO_MS = 30_000

type Props = {
  mensajeInicial?: string | null
}

/**
 * Inicio de sesión exclusivamente con Supabase Auth.
 * Se eliminó el acceso alternativo con contraseña fija "123456" y los usuarios
 * simulados que permitían entrar a la interfaz sin autenticación real.
 */
export function PantallaLogin({ mensajeInicial }: Props) {
  const [modo, setModo] = useState<'login' | 'recuperar'>('login')
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState(mensajeInicial ?? '')
  const [info, setInfo] = useState('')
  const [procesando, setProcesando] = useState(false)
  const [mostrarContrasena, setMostrarContrasena] = useState(false)
  const [recordarme, setRecordarme] = useState(obtenerPreferenciaRecordar)
  const [estadoBiometria, setEstadoBiometria] = useState<EstadoBiometria | null>(null)
  const [intentosFallidos, setIntentosFallidos] = useState(0)
  const [bloqueadoHasta, setBloqueadoHasta] = useState(0)
  const [ahora, setAhora] = useState(() => Date.now())

  useEffect(() => {
    let vivo = true
    void diagnosticarBiometria().then((estado) => vivo && setEstadoBiometria(estado))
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
    guardarPreferenciaRecordar(recordarme)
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
    await supabase.auth.resetPasswordForEmail(correo.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/`,
    })
    setProcesando(false)
    // Respuesta idéntica exista o no la cuenta (evita enumeración de usuarios).
    setInfo('Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Ábrelo en este mismo navegador.')
  }

  const onBiometria = async () => {
    setError('')
    if (estadoBiometria && estadoBiometria !== 'disponible') {
      setError(MENSAJES_BIOMETRIA[estadoBiometria])
      return
    }
    setProcesando(true)
    guardarPreferenciaRecordar(recordarme)
    const res = await iniciarSesionConPasskey()
    setProcesando(false)
    if (!res.exitoso && res.error && !res.error.includes('cancelada')) setError(res.error)
  }

  const irA = (m: 'login' | 'recuperar') => {
    setModo(m)
    setError('')
    setInfo('')
  }
  const enLogin = modo === 'login'

  return (
    <AccesoOndas
      vista={modo}
      etiqueta={enLogin ? 'Iniciar sesión' : 'Recuperar acceso'}
      encabezado={enLogin ? { titulo: 'Iniciar sesión', detalle: 'Entra con tu correo de DeereMax.' } : { titulo: 'Recuperar acceso', detalle: 'Te enviaremos un enlace seguro.' }}
      onVolver={() => irA('login')}
      titulos={{
        login: { titulo: <>Bienvenido<br />de nuevo</>, subtitulo: 'Control de empaque y rendimiento de cada productor.' },
        recuperar: { titulo: <>Recupera<br />tu acceso</>, subtitulo: 'Te enviamos un enlace seguro a tu correo.' },
      }}
    >
      <div className="dml-panel dml-panel-login" aria-hidden={!enLogin}>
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
            <label className="dml-check">
              <input type="checkbox" checked={recordarme} onChange={(e) => setRecordarme(e.target.checked)} tabIndex={enLogin ? 0 : -1} />
              <span>Recordar mi sesión</span>
            </label>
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

          {esWebAuthnSoportado() && estadoBiometria !== 'sin-soporte' && (
            <button type="button" className="dml-boton dml-boton-vidrio login-biometria" onClick={onBiometria} disabled={procesando} tabIndex={enLogin ? 0 : -1}>
              <Fingerprint size={18} aria-hidden="true" /> Entrar con huella o Face ID
            </button>
          )}
        </form>
      </div>

      <div className="dml-panel dml-panel-recuperar" aria-hidden={enLogin}>
        <form className="login-form" onSubmit={onRecuperar}>
          <p className="dml-ayuda">Escribe el correo de tu cuenta. Si está registrado, te llegará un enlace para crear una contraseña nueva; ábrelo en este mismo navegador.</p>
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
    </AccesoOndas>
  )
}
