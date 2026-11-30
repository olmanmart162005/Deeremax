import { useState } from 'react'
import { KeyRound, LogOut, ShieldAlert } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Logo } from '../Logo'

/** Se muestra tras abrir el enlace de recuperación (evento PASSWORD_RECOVERY de Supabase). */
export function PantallaNuevaContrasena({ onCompletado }: { onCompletado: () => void }) {
  const [clave, setClave] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    if (clave.length < 10) return setError('La contraseña debe tener al menos 10 caracteres.')
    if (!/[A-Za-z]/.test(clave) || !/\d/.test(clave)) return setError('Incluye al menos una letra y un número.')
    if (clave !== confirmacion) return setError('Las contraseñas no coinciden.')
    setGuardando(true)
    const { error: err } = await supabase.auth.updateUser({ password: clave })
    setGuardando(false)
    if (err) return setError(`No se pudo actualizar la contraseña: ${err.message}`)
    onCompletado()
  }

  return (
    <div className="login-page login-premium">
      <main className="login-card" aria-labelledby="titulo-nueva-clave">
        <div className="login-logo-shell">
          <Logo className="brand-logo" alt="DeereMax" />
        </div>
        <h1 id="titulo-nueva-clave" className="login-titulo">Crear nueva contraseña</h1>
        <form className="login-form" onSubmit={onSubmit}>
          <label>
            Nueva contraseña
            <div className="field-shell">
              <KeyRound size={17} aria-hidden="true" />
              <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={128} />
            </div>
          </label>
          <label>
            Confirmar contraseña
            <div className="field-shell">
              <KeyRound size={17} aria-hidden="true" />
              <input type="password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={128} />
            </div>
          </label>
          <div role="alert" className="login-alerta">{error ? <span className="error-text">{error}</span> : null}</div>
          <button type="submit" disabled={guardando} className="login-submit">
            {guardando ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      </main>
    </div>
  )
}

/** Cuenta autenticada sin rol autorizado (perfil inexistente, pendiente o inactivo). */
export function PantallaAccesoPendiente({
  email,
  inactivo,
  onCerrarSesion,
}: {
  email: string
  inactivo: boolean
  onCerrarSesion: () => void
}) {
  return (
    <div className="login-page login-premium">
      <main className="login-card" aria-labelledby="titulo-pendiente">
        <div className="login-logo-shell">
          <Logo className="brand-logo" alt="DeereMax" />
        </div>
        <ShieldAlert size={36} className="mx-auto text-amber-600" aria-hidden="true" />
        <h1 id="titulo-pendiente" className="login-titulo">
          {inactivo ? 'Cuenta desactivada' : 'Acceso pendiente de autorización'}
        </h1>
        <p className="login-ayuda">
          {inactivo
            ? 'Tu cuenta fue desactivada por el administrador. Si crees que es un error, comunícate con él.'
            : 'Tu cuenta existe, pero aún no tiene un rol asignado. El Super Admin debe autorizarla desde Gestión de Usuarios.'}
        </p>
        <p className="login-ayuda"><strong>{email}</strong></p>
        <button type="button" className="login-submit" onClick={onCerrarSesion}>
          <LogOut size={17} aria-hidden="true" /> Cerrar sesión
        </button>
      </main>
    </div>
  )
}
