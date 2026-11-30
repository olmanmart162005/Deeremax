import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, Eye, EyeOff, Fingerprint, LockKeyhole, LogIn, Mail, Send, Sparkles } from 'lucide-react'
import { guardarPreferenciaRecordar, obtenerPreferenciaRecordar, supabase } from '../../lib/supabase'
import { diagnosticarBiometria, esWebAuthnSoportado, iniciarSesionConPasskey, MENSAJES_BIOMETRIA, type EstadoBiometria } from '../../services/passkeys'
import { Logo } from '../Logo'
import { ThemeToggle } from '../ThemeToggle'

const MAX_INTENTOS = 5
const BLOQUEO_MS = 30_000

type Props = {
  navidad: boolean
  mensajeInicial?: string | null
}

/**
 * Inicio de sesión exclusivamente con Supabase Auth.
 * Se eliminó el acceso alternativo con contraseña fija "123456" y los usuarios
 * simulados que permitían entrar a la interfaz sin autenticación real.
 */
export function PantallaLogin({ navidad, mensajeInicial }: Props) {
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

  return (
    <div className={`login-page login-premium ${navidad ? 'login-navidad' : ''}`}>
      <div className="login-bg-pattern" aria-hidden="true" />
      <div className="login-bg-orb orb-left" aria-hidden="true" />
      <div className="login-bg-orb orb-right" aria-hidden="true" />
      <div className="login-tema">
        <ThemeToggle />
      </div>

      <motion.main
        className="login-card"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        aria-labelledby="titulo-login"
      >
        <div className="login-logo-shell">
          <Logo className="brand-logo" alt="DeereMax" />
        </div>
        <p className="login-caption">Control Operativo · Gestión Empresarial</p>
        <h1 id="titulo-login" className="login-titulo">
          {modo === 'login' ? 'Iniciar sesión' : 'Recuperar acceso'}
        </h1>
        {navidad ? (
          <p className="login-mensaje-navidad">
            <Sparkles size={14} aria-hidden="true" /> Felices fiestas de parte de todo el equipo DeereMax
          </p>
        ) : (
          <p className="login-tagline">Soluciones que cultivan el futuro.</p>
        )}

        {modo === 'login' ? (
          <form className="login-form" onSubmit={onSubmit} noValidate={false}>
            <label>
              Correo electrónico
              <div className="field-shell">
                <Mail size={17} aria-hidden="true" />
                <input
                  type="email"
                  inputMode="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  autoComplete="username webauthn"
                  maxLength={254}
                />
              </div>
            </label>

            <label>
              Contraseña
              <div className="field-shell">
                <LockKeyhole size={17} aria-hidden="true" />
                <input
                  type={mostrarContrasena ? 'text' : 'password'}
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  required
                  autoComplete="current-password"
                  maxLength={128}
                />
                <button
                  type="button"
                  className="field-toggle"
                  onClick={() => setMostrarContrasena((prev) => !prev)}
                  aria-label={mostrarContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={mostrarContrasena}
                >
                  {mostrarContrasena ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            <div role="alert" aria-live="assertive" className="login-alerta">
              {segundosBloqueo > 0 ? (
                <span className="error-text">Demasiados intentos fallidos. Intenta de nuevo en {segundosBloqueo} s.</span>
              ) : error ? (
                <span className="error-text">{error}</span>
              ) : null}
            </div>

            <button type="submit" disabled={procesando || segundosBloqueo > 0} className="login-submit">
              <LogIn size={18} aria-hidden="true" /> {procesando ? 'Verificando…' : 'Iniciar sesión'}
            </button>

            {esWebAuthnSoportado() && estadoBiometria !== 'sin-soporte' && (
              <button type="button" className="ghost login-biometria" onClick={onBiometria} disabled={procesando}>
                <Fingerprint size={18} aria-hidden="true" /> Ingresar con huella o Face ID
              </button>
            )}

            <div className="login-extras">
              <label className="remember-check">
                <input type="checkbox" checked={recordarme} onChange={(e) => setRecordarme(e.target.checked)} />
                <span>Recordar mi sesión</span>
              </label>
              <button
                type="button"
                className="link-recuperar"
                onClick={() => {
                  setModo('recuperar')
                  setError('')
                  setInfo('')
                }}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          </form>
        ) : (
          <form className="login-form" onSubmit={onRecuperar}>
            <p className="login-ayuda">
              Ingresa tu correo y te enviaremos un enlace seguro para crear una nueva contraseña.
            </p>
            <label>
              Correo electrónico
              <div className="field-shell">
                <Mail size={17} aria-hidden="true" />
                <input
                  type="email"
                  inputMode="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  required
                  autoComplete="username"
                  maxLength={254}
                />
              </div>
            </label>
            <div role="status" aria-live="polite" className="login-alerta">
              {info ? <span className="info-text">{info}</span> : null}
              {error ? <span className="error-text">{error}</span> : null}
            </div>
            <button type="submit" disabled={procesando} className="login-submit">
              <Send size={17} aria-hidden="true" /> {procesando ? 'Enviando…' : 'Enviar enlace'}
            </button>
            <button type="button" className="ghost" onClick={() => setModo('login')}>
              <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio de sesión
            </button>
          </form>
        )}
      </motion.main>

      <footer className="login-footer">
        <p>© {new Date().getFullYear()} DeereMax · Conexión cifrada (HTTPS)</p>
      </footer>
    </div>
  )
}
