import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity,
  Clock,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { diagnosticarBiometria, listarPasskeys, MENSAJES_BIOMETRIA, registrarPasskey, revocarPasskey, esWebAuthnSoportado, type EstadoBiometria } from '../services/passkeys'
import { normalizarEventoAuditoria, type EventoAuditoria } from '../services/auditoria'
import type { PasskeyRegistrada, PerfilUsuario, RolUsuario } from '../types'

export interface CentroSeguridadProps {
  perfil: PerfilUsuario
  rol: RolUsuario | null
  sesion: Session
  onNotificarExito: (msg: string) => void
  onNotificarError: (msg: string) => void
  onRegistrarAuditoria: (accion: string, descripcion: string) => Promise<void>
}

const fmtFechaHora = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString('es-HN', {
        timeZone: 'America/Tegucigalpa',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

export const CentroSeguridad: React.FC<CentroSeguridadProps> = ({
  perfil,
  rol,
  sesion,
  onNotificarExito,
  onNotificarError,
  onRegistrarAuditoria,
}) => {
  const [passkeys, setPasskeys] = useState<PasskeyRegistrada[]>([])
  const [biometriaServidor, setBiometriaServidor] = useState<boolean | null>(null)
  const [estadoBio, setEstadoBio] = useState<EstadoBiometria | null>(null)
  const [cargandoPasskeys, setCargandoPasskeys] = useState(true)
  const [registrando, setRegistrando] = useState(false)
  const [revocandoId, setRevocandoId] = useState<string | null>(null)
  const [actividad, setActividad] = useState<EventoAuditoria[]>([])
  const [cargandoActividad, setCargandoActividad] = useState(true)

  const [modalPasswordAbierto, setModalPasswordAbierto] = useState(false)
  const [passwordActual, setPasswordActual] = useState('')
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [confirmarPassword, setConfirmarPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [guardandoPassword, setGuardandoPassword] = useState(false)

  const notificarErrorRef = useRef(onNotificarError)
  useEffect(() => {
    notificarErrorRef.current = onNotificarError
  }, [onNotificarError])

  const cargarPasskeys = useCallback(async () => {
    setCargandoPasskeys(true)
    const estado = await diagnosticarBiometria()
    const disponible = estado === 'disponible'
    setEstadoBio(estado)
    setBiometriaServidor(disponible)
    if (disponible) {
      const res = await listarPasskeys()
      setPasskeys(res.passkeys)
      if (res.error) notificarErrorRef.current(res.error)
    } else {
      setPasskeys([])
    }
    setCargandoPasskeys(false)
  }, [])

  useEffect(() => {
    void cargarPasskeys()
  }, [cargarPasskeys])

  useEffect(() => {
    let vivo = true
    void supabase
      .from('auditoria_eventos')
      .select('*')
      .eq('usuario_id', perfil.id)
      .order('created_at', { ascending: false })
      .limit(12)
      .then(({ data }) => {
        if (!vivo) return
        setActividad((data ?? []).map((r) => normalizarEventoAuditoria(r as Record<string, unknown>)))
        setCargandoActividad(false)
      })
    return () => {
      vivo = false
    }
  }, [perfil.id])

  const handleRegistrar = async () => {
    setRegistrando(true)
    const res = await registrarPasskey()
    setRegistrando(false)
    if (res.exitoso) {
      onNotificarExito('Biometría vinculada a este dispositivo.')
      await onRegistrarAuditoria('BIOMETRIA_REGISTRADA', 'Se registró una passkey biométrica en un dispositivo.')
      await cargarPasskeys()
    } else if (res.error && !res.error.includes('cancelada')) {
      onNotificarError(res.error)
    }
  }

  const handleRevocar = async (pk: PasskeyRegistrada) => {
    if (!window.confirm(`¿Revocar el acceso biométrico "${pk.friendly_name || 'Dispositivo'}"?`)) return
    setRevocandoId(pk.id)
    const res = await revocarPasskey(pk.id)
    setRevocandoId(null)
    if (res.exitoso) {
      onNotificarExito('Acceso biométrico revocado.')
      await onRegistrarAuditoria('BIOMETRIA_REVOCADA', `Se revocó la passkey "${pk.friendly_name || pk.id}".`)
      await cargarPasskeys()
    } else {
      onNotificarError(res.error || 'No se pudo revocar.')
    }
  }

  const cerrarModalPassword = () => {
    setModalPasswordAbierto(false)
    setPasswordActual('')
    setNuevaPassword('')
    setConfirmarPassword('')
  }

  const handleCambiarPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (nuevaPassword.length < 10) return onNotificarError('La nueva contraseña debe tener al menos 10 caracteres.')
    if (!/[A-Za-z]/.test(nuevaPassword) || !/\d/.test(nuevaPassword)) {
      return onNotificarError('La nueva contraseña debe incluir letras y números.')
    }
    if (nuevaPassword !== confirmarPassword) return onNotificarError('Las contraseñas no coinciden.')
    if (nuevaPassword === passwordActual) return onNotificarError('La nueva contraseña debe ser distinta a la actual.')

    setGuardandoPassword(true)
    // Reautenticación: confirma la contraseña actual antes de cambiarla.
    const { error: reauthError } = await supabase.auth.signInWithPassword({ email: perfil.email, password: passwordActual })
    if (reauthError) {
      setGuardandoPassword(false)
      return onNotificarError('La contraseña actual no es correcta.')
    }
    const { error } = await supabase.auth.updateUser({ password: nuevaPassword })
    setGuardandoPassword(false)
    if (error) return onNotificarError(`No se pudo actualizar la contraseña: ${error.message}`)

    cerrarModalPassword()
    onNotificarExito('Contraseña actualizada correctamente.')
    await onRegistrarAuditoria('PASSWORD_ACTUALIZADA', 'El usuario actualizó su contraseña.')
  }

  const handleCerrarOtras = async () => {
    if (!window.confirm('¿Cerrar la sesión en todos tus otros dispositivos?')) return
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    if (error) return onNotificarError(`No se pudieron cerrar las sesiones: ${error.message}`)
    onNotificarExito('Se cerraron las sesiones en tus otros dispositivos.')
    await onRegistrarAuditoria('SESIONES_REMOTAS_CERRADAS', 'El usuario cerró sus sesiones en otros dispositivos.')
  }

  const iconoDispositivo = (nombre?: string) =>
    /iphone|android|samsung|galaxy|ipad/i.test(nombre || '') ? (
      <Smartphone size={20} aria-hidden="true" />
    ) : (
      <Laptop size={20} aria-hidden="true" />
    )

  const expira = sesion.expires_at ? new Date(sesion.expires_at * 1000).toISOString() : null

  return (
    <section className="seccion-vista centro-seguridad">
      <div className="seguridad-hero-card">
        <div className="seguridad-hero-header">
          <div className="seguridad-hero-title-wrap">
            <div className="seguridad-shield-icon">
              <ShieldCheck size={28} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Centro de Seguridad</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Estado de tu cuenta, biometría, contraseña y actividad reciente.
              </p>
            </div>
          </div>
          <div className="seguridad-status-pill">
            <span className="status-indicator-dot online" />
            <span className="font-semibold text-xs">Cuenta {perfil.estado === 'inactivo' ? 'inactiva' : 'activa'}</span>
          </div>
        </div>

        <div className="seguridad-kpis-grid">
          <div className="seguridad-kpi-box">
            <div className="flex items-center gap-2 mb-1">
              <UserCheck size={18} aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">Rol</span>
            </div>
            <p className="text-lg font-bold">{rol ?? 'Sin rol'}</p>
            <span className="text-xs text-slate-500">{perfil.email}</span>
          </div>
          <div className="seguridad-kpi-box">
            <div className="flex items-center gap-2 mb-1">
              <Clock size={18} aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">Último inicio de sesión</span>
            </div>
            <p className="text-base font-bold">{fmtFechaHora(sesion.user.last_sign_in_at)}</p>
            <span className="text-xs text-slate-500">Registrado por Supabase Auth</span>
          </div>
          <div className="seguridad-kpi-box">
            <div className="flex items-center gap-2 mb-1">
              <Lock size={18} aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">Token de sesión</span>
            </div>
            <p className="text-base font-bold">Renueva antes de {fmtFechaHora(expira)}</p>
            <span className="text-xs text-slate-500">Se renueva automáticamente mientras uses la app</span>
          </div>
          <div className="seguridad-kpi-box">
            <div className="flex items-center gap-2 mb-1">
              <Fingerprint size={18} aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">Biometría</span>
            </div>
            <p className="text-lg font-bold">
              {biometriaServidor === false ? 'No habilitada' : passkeys.length > 0 ? 'Activa' : 'Sin configurar'}
            </p>
            <span className="text-xs text-slate-500">
              {passkeys.length} {passkeys.length === 1 ? 'dispositivo' : 'dispositivos'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 tarjeta-panel">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <Fingerprint size={20} aria-hidden="true" /> Dispositivos con biometría
              </h3>
              <p className="text-xs text-slate-500">
                Huella, Face ID o Windows Hello mediante passkeys. Tus datos biométricos nunca salen del dispositivo.
              </p>
            </div>
            <button
              type="button"
              className="text-xs py-1.5 px-3"
              onClick={handleRegistrar}
              disabled={registrando || !biometriaServidor || !esWebAuthnSoportado()}
            >
              {registrando ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Vincular este dispositivo
            </button>
          </div>

          {cargandoPasskeys ? (
            <div className="skeleton-lista" aria-busy="true">
              <div className="skeleton-fila" />
              <div className="skeleton-fila" />
            </div>
          ) : biometriaServidor === false ? (
            <div className="estado-vacio">
              <Fingerprint size={36} aria-hidden="true" />
              <p className="font-semibold text-sm">La huella todavía no está disponible.</p>
              <p className="text-xs text-slate-500 max-w-md">
                {estadoBio && estadoBio !== 'disponible' ? MENSAJES_BIOMETRIA[estadoBio] : ''} Mientras tanto, el acceso se
                realiza con correo y contraseña.
              </p>
            </div>
          ) : passkeys.length === 0 ? (
            <div className="estado-vacio">
              <Fingerprint size={36} aria-hidden="true" />
              <p className="font-semibold text-sm">Aún no vinculaste ningún dispositivo.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {passkeys.map((pk) => (
                <li key={pk.id} className="dispositivo-fila">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="dispositivo-icono">{iconoDispositivo(pk.friendly_name)}</div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm truncate">{pk.friendly_name || 'Dispositivo'}</h4>
                      <p className="text-xs text-slate-500">
                        Registrado {fmtFechaHora(pk.created_at)} · Último uso {fmtFechaHora(pk.last_used_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="danger text-xs py-1.5 px-3"
                    onClick={() => handleRevocar(pk)}
                    disabled={revocandoId === pk.id}
                  >
                    {revocandoId === pk.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    Revocar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="tarjeta-panel space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2">
            <KeyRound size={20} aria-hidden="true" /> Gestión de acceso
          </h3>
          <div className="bloque-seguridad">
            <h4 className="text-sm font-semibold">Contraseña</h4>
            <p className="text-xs text-slate-500">Se solicita tu contraseña actual para confirmar el cambio.</p>
            <button type="button" className="ghost w-full justify-center text-xs py-2 mt-2" onClick={() => setModalPasswordAbierto(true)}>
              <KeyRound size={14} /> Cambiar contraseña
            </button>
          </div>
          <div className="bloque-seguridad">
            <h4 className="text-sm font-semibold">Sesiones en otros dispositivos</h4>
            <p className="text-xs text-slate-500">Invalida los tokens de todos tus demás dispositivos.</p>
            <button type="button" className="danger ghost w-full justify-center text-xs py-2 mt-2" onClick={handleCerrarOtras}>
              <LogOut size={14} /> Cerrar otras sesiones
            </button>
          </div>
        </div>
      </div>

      <div className="tarjeta-panel">
        <h3 className="text-base font-bold flex items-center gap-2 mb-3">
          <Activity size={20} aria-hidden="true" /> Tu actividad reciente
        </h3>
        {cargandoActividad ? (
          <div className="skeleton-lista" aria-busy="true">
            <div className="skeleton-fila" />
            <div className="skeleton-fila" />
            <div className="skeleton-fila" />
          </div>
        ) : actividad.length === 0 ? (
          <p className="text-xs text-slate-500">No hay actividad registrada todavía.</p>
        ) : (
          <ol className="linea-tiempo">
            {actividad.map((ev) => (
              <li key={ev.id}>
                <span className="linea-tiempo-fecha">{fmtFechaHora(ev.createdAt)}</span>
                <span className="linea-tiempo-texto">
                  <strong>{ev.modulo}</strong> · {ev.descripcion}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {modalPasswordAbierto && (
        <div className="overlay-modal print-hidden" onClick={cerrarModalPassword}>
          <div className="modal modal-password" role="dialog" aria-modal="true" aria-labelledby="titulo-cambio-clave" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 id="titulo-cambio-clave" className="font-bold text-base flex items-center gap-2">
                <KeyRound size={18} aria-hidden="true" /> Actualizar contraseña
              </h3>
              <button className="ghost" onClick={cerrarModalPassword} aria-label="Cerrar">✕</button>
            </div>
            <form onSubmit={handleCambiarPassword} className="modal-form">
              <label>
                Contraseña actual
                <div className="field-shell">
                  <Lock size={16} aria-hidden="true" />
                  <input type="password" value={passwordActual} onChange={(e) => setPasswordActual(e.target.value)} required autoComplete="current-password" />
                </div>
              </label>
              <label>
                Nueva contraseña
                <div className="field-shell">
                  <Lock size={16} aria-hidden="true" />
                  <input
                    type={mostrarPassword ? 'text' : 'password'}
                    value={nuevaPassword}
                    onChange={(e) => setNuevaPassword(e.target.value)}
                    required
                    minLength={10}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Mínimo 10 caracteres, letras y números"
                  />
                  <button type="button" className="field-toggle" onClick={() => setMostrarPassword((v) => !v)} aria-label={mostrarPassword ? 'Ocultar' : 'Mostrar'}>
                    {mostrarPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label>
                Confirmar nueva contraseña
                <div className="field-shell">
                  <Lock size={16} aria-hidden="true" />
                  <input type={mostrarPassword ? 'text' : 'password'} value={confirmarPassword} onChange={(e) => setConfirmarPassword(e.target.value)} required minLength={10} autoComplete="new-password" />
                </div>
              </label>
              <div className="acciones-linea mt-4">
                <button type="submit" disabled={guardandoPassword}>{guardandoPassword ? 'Guardando…' : 'Guardar contraseña'}</button>
                <button type="button" className="ghost" onClick={cerrarModalPassword} disabled={guardandoPassword}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
