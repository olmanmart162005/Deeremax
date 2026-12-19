import { useState } from 'react'
import { KeyRound, Loader2, LogOut, ShieldAlert } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { AccesoOndas } from './AccesoOndas'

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
    <AccesoOndas
      etiqueta="Crear nueva contraseña"
      titulos={{ login: { titulo: <>Nueva<br />contraseña</>, subtitulo: 'Mínimo 10 caracteres, con letras y números.' } }}
    >
      <form className="login-form dml-panel" onSubmit={onSubmit}>
        <div className="dml-campo">
          <label htmlFor="dml-nueva" className="dml-etiqueta">Nueva contraseña</label>
          <div className="dml-input-caja">
            <KeyRound size={18} aria-hidden="true" />
            <input id="dml-nueva" className="dml-input" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={128} />
          </div>
        </div>
        <div className="dml-campo">
          <label htmlFor="dml-confirmar" className="dml-etiqueta">Confirmar contraseña</label>
          <div className="dml-input-caja">
            <KeyRound size={18} aria-hidden="true" />
            <input id="dml-confirmar" className="dml-input" type="password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="new-password" required minLength={10} maxLength={128} />
          </div>
        </div>
        <div role="alert" className="dml-alerta">{error ? <span className="error-text">{error}</span> : null}</div>
        <button type="submit" disabled={guardando} className="dml-boton login-submit">
          {guardando ? <><Loader2 size={18} className="dml-giro" aria-hidden="true" /> Guardando…</> : 'Guardar contraseña'}
        </button>
      </form>
    </AccesoOndas>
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
    <AccesoOndas
      etiqueta={inactivo ? 'Cuenta desactivada' : 'Acceso pendiente'}
      titulos={{
        login: inactivo
          ? { titulo: <>Cuenta<br />desactivada</>, subtitulo: 'Un administrador desactivó este acceso.' }
          : { titulo: <>Acceso<br />pendiente</>, subtitulo: 'Tu cuenta aún no tiene un rol asignado.' },
      }}
    >
      <div className="dml-panel">
        <div className="dml-aviso">
          <span className="dml-aviso-icono"><ShieldAlert size={22} aria-hidden="true" /></span>
          <p>
            {inactivo
              ? 'Si crees que es un error, comunícate con el administrador de DeereMax.'
              : 'El Super Admin debe autorizarla desde Gestión de Usuarios. Cuando lo haga, vuelve a entrar.'}
          </p>
        </div>
        <p className="dml-correo-sesion">{email}</p>
        <button type="button" className="dml-boton login-submit" onClick={onCerrarSesion}>
          <LogOut size={17} aria-hidden="true" /> Cerrar sesión
        </button>
      </div>
    </AccesoOndas>
  )
}
