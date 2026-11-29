import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Crown, Eye, Loader2, Pencil, Power, Save, Search, ShieldCheck, UserPlus, Users, X } from 'lucide-react'
import { alternarEstadoUsuario, guardarUsuarioSistema, obtenerUsuariosSistema } from '../services/usuarios'
import { Avatar } from './Avatar'
import type { FormUsuarioSistema, RolUsuario, UsuarioSistema } from '../types'

export interface GestionUsuariosProps {
  rolUsuarioActual: RolUsuario | null
  usuarioActualId: string
  onNotificarExito: (msg: string) => void
  onNotificarError: (msg: string) => void
  onRegistrarAuditoria: (accion: string, descripcion: string, tipo?: 'user' | 'permission') => Promise<void>
}

const FORM_VACIO: FormUsuarioSistema = {
  id: null,
  email: '',
  nombre: '',
  password: '',
  telefono: '',
  cargo: '',
  rol: 'Operador',
  activo: true,
}

const fmtFecha = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('es-HN', { timeZone: 'America/Tegucigalpa', dateStyle: 'medium', timeStyle: 'short' }) : 'Sin registro'

export const GestionUsuarios: React.FC<GestionUsuariosProps> = ({
  rolUsuarioActual,
  usuarioActualId,
  onNotificarExito,
  onNotificarError,
  onRegistrarAuditoria,
}) => {
  const [usuarios, setUsuarios] = useState<UsuarioSistema[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [filtroRol, setFiltroRol] = useState<string>('todos')
  const [modalAbierto, setModalAbierto] = useState(false)
  const [form, setForm] = useState<FormUsuarioSistema>(FORM_VACIO)
  const [rolOriginal, setRolOriginal] = useState<RolUsuario | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmarEstado, setConfirmarEstado] = useState<UsuarioSistema | null>(null)

  const cargarUsuarios = useCallback(async () => {
    setCargando(true)
    setErrorCarga(null)
    try {
      setUsuarios(await obtenerUsuariosSistema(rolUsuarioActual))
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : String(err))
    } finally {
      setCargando(false)
    }
  }, [rolUsuarioActual])

  useEffect(() => {
    void cargarUsuarios()
  }, [cargarUsuarios])

  const usuariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return usuarios.filter((u) => {
      const coincideTexto = !q || u.nombre.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.cargo || '').toLowerCase().includes(q)
      const coincideRol = filtroRol === 'todos' || (filtroRol === 'Pendiente' ? u.rolPendiente : !u.rolPendiente && u.rol === filtroRol)
      return coincideTexto && coincideRol
    })
  }, [busqueda, filtroRol, usuarios])

  const abrirCrear = () => {
    setForm(FORM_VACIO)
    setRolOriginal(null)
    setModalAbierto(true)
  }

  const abrirEditar = (u: UsuarioSistema) => {
    setForm({ id: u.id, email: u.email, nombre: u.nombre, telefono: u.telefono || '', cargo: u.cargo || '', rol: u.rol, activo: u.activo })
    setRolOriginal(u.rolPendiente ? null : u.rol)
    setModalAbierto(true)
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    const res = await guardarUsuarioSistema(rolUsuarioActual, form)
    setGuardando(false)
    if (!res.exitoso) {
      onNotificarError(res.error || 'No se pudo guardar el usuario.')
      return
    }
    if (form.id) {
      await onRegistrarAuditoria('USUARIO_ACTUALIZADO', `Se actualizaron los datos de ${form.nombre} (${form.email}).`)
      if (rolOriginal !== form.rol) {
        await onRegistrarAuditoria(
          'ROL_MODIFICADO',
          `Rol de ${form.email}: ${rolOriginal ?? 'Pendiente'} → ${form.rol}.`,
          'permission',
        )
      }
    }
    onNotificarExito(form.id ? 'Usuario actualizado.' : 'Usuario creado.')
    setModalAbierto(false)
    await cargarUsuarios()
  }

  const aplicarCambioEstado = async () => {
    const u = confirmarEstado
    if (!u) return
    setConfirmarEstado(null)
    const res = await alternarEstadoUsuario(rolUsuarioActual, u.id, !u.activo)
    if (!res.exitoso) {
      onNotificarError(res.error || 'No se pudo cambiar el estado.')
      return
    }
    await onRegistrarAuditoria(
      u.activo ? 'USUARIO_DESACTIVADO' : 'USUARIO_ACTIVADO',
      `Se ${u.activo ? 'desactivó' : 'activó'} la cuenta de ${u.nombre} (${u.email}).`,
      'permission',
    )
    if (res.advertencia) onNotificarError(res.advertencia)
    else onNotificarExito(u.activo ? 'Cuenta desactivada.' : 'Cuenta activada.')
    await cargarUsuarios()
  }

  const badgeRol = (u: UsuarioSistema) => {
    if (u.rolPendiente) return <span className="badge-rol badge-rol-pendiente"><AlertTriangle size={12} /> Pendiente</span>
    if (u.rol === 'Super Admin') return <span className="badge-rol badge-rol-admin"><Crown size={12} /> Super Admin</span>
    if (u.rol === 'Supervisor') return <span className="badge-rol badge-rol-supervisor"><Eye size={12} /> Supervisor · Solo lectura</span>
    return <span className="badge-rol badge-rol-operador"><ShieldCheck size={12} /> Operador</span>
  }

  return (
    <section className="seccion-vista gestion-usuarios-modulo">
      <div className="tarjeta-panel">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Users size={22} aria-hidden="true" /> Usuarios y accesos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Los roles se aplican en la base de datos (RLS). Las cuentas se desactivan, nunca se eliminan.
            </p>
          </div>
          <button type="button" className="flex items-center gap-2" onClick={abrirCrear}>
            <UserPlus size={16} aria-hidden="true" /> Nuevo usuario
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <label className="sm:col-span-2 relative">
            <span className="sr-only">Buscar usuarios</span>
            <input type="search" placeholder="Buscar por nombre, correo o cargo…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="pl-9" />
            <Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden="true" />
          </label>
          <label>
            <span className="sr-only">Filtrar por rol</span>
            <select value={filtroRol} onChange={(e) => setFiltroRol(e.target.value)}>
              <option value="todos">Todos los roles</option>
              <option value="Super Admin">Super Admin</option>
              <option value="Operador">Operador</option>
              <option value="Supervisor">Supervisor</option>
              <option value="Pendiente">Pendiente de autorización</option>
            </select>
          </label>
        </div>

        {cargando ? (
          <div className="skeleton-lista" aria-busy="true">
            <div className="skeleton-fila" />
            <div className="skeleton-fila" />
            <div className="skeleton-fila" />
          </div>
        ) : errorCarga ? (
          <div className="estado-vacio" role="alert">
            <AlertTriangle size={32} aria-hidden="true" />
            <p className="text-sm font-semibold">{errorCarga}</p>
            <button type="button" className="ghost" onClick={() => void cargarUsuarios()}>Reintentar</button>
          </div>
        ) : usuariosFiltrados.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No hay usuarios que coincidan.</p>
        ) : (
          <div className="tabla-wrap">
            <table className="responsive-table tabla-usuarios-admin">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Último acceso</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuariosFiltrados.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Usuario">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={u.foto_url} name={u.nombre} size="md" type="user" border />
                        <div className="min-w-0">
                          <strong className="block text-sm truncate">{u.nombre}</strong>
                          <span className="block text-xs text-slate-500 truncate">{u.email}</span>
                          {u.cargo && <span className="block text-[11px] text-slate-400 truncate">{u.cargo}</span>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Rol">{badgeRol(u)}</td>
                    <td data-label="Último acceso" className="text-xs">{fmtFecha(u.ultimo_acceso)}</td>
                    <td data-label="Estado">
                      <span className={`estado-pill ${u.activo ? 'estado-bueno' : 'estado-bajo'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span>
                    </td>
                    <td data-label="Acciones">
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className="ghost text-xs py-1 px-2.5" onClick={() => abrirEditar(u)}>
                          <Pencil size={13} aria-hidden="true" /> Editar
                        </button>
                        {u.id !== usuarioActualId && (
                          <button
                            type="button"
                            className={`${u.activo ? 'danger' : ''} ghost text-xs py-1 px-2.5`}
                            onClick={() => setConfirmarEstado(u)}
                          >
                            <Power size={13} aria-hidden="true" /> {u.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalAbierto && (
        <div className="overlay-modal print-hidden" onClick={() => setModalAbierto(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-modal-usuario" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 id="titulo-modal-usuario" className="font-bold text-base">{form.id ? 'Editar usuario' : 'Nuevo usuario'}</h3>
              <button className="ghost" onClick={() => setModalAbierto(false)} aria-label="Cerrar"><X size={16} /></button>
            </div>
            <form onSubmit={handleGuardar} className="modal-form">
              <label>
                Nombre completo
                <input type="text" value={form.nombre} onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))} required maxLength={120} />
              </label>
              <label>
                Correo electrónico
                <input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required disabled={Boolean(form.id)} maxLength={254} />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label>
                  Teléfono
                  <input type="tel" value={form.telefono} onChange={(e) => setForm((p) => ({ ...p, telefono: e.target.value }))} maxLength={40} />
                </label>
                <label>
                  Cargo
                  <input type="text" value={form.cargo} onChange={(e) => setForm((p) => ({ ...p, cargo: e.target.value }))} maxLength={120} />
                </label>
              </div>
              <label>
                Rol
                <select
                  value={form.rol}
                  onChange={(e) => setForm((p) => ({ ...p, rol: e.target.value as RolUsuario }))}
                  disabled={form.id === usuarioActualId}
                >
                  <option value="Super Admin">Super Admin · control total</option>
                  <option value="Operador">Operador · productores y capturas</option>
                  <option value="Supervisor">Supervisor · solo lectura</option>
                </select>
              </label>
              {!form.id && (
                <label>
                  Contraseña inicial
                  <input
                    type="password"
                    value={form.password || ''}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    required
                    minLength={10}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Mínimo 10 caracteres"
                  />
                </label>
              )}
              <div className="acciones-linea mt-4">
                <button type="submit" disabled={guardando}>
                  {guardando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Guardar
                </button>
                <button type="button" className="ghost" onClick={() => setModalAbierto(false)}>Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmarEstado && (
        <div className="overlay-modal print-hidden" onClick={() => setConfirmarEstado(null)}>
          <div className="modal modal-confirmacion" role="alertdialog" aria-modal="true" aria-labelledby="titulo-confirmar-estado" onClick={(e) => e.stopPropagation()}>
            <h3 id="titulo-confirmar-estado" className="font-bold text-base">
              {confirmarEstado.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
            </h3>
            <p className="text-sm mt-2">
              {confirmarEstado.activo
                ? `${confirmarEstado.nombre} perderá el acceso a los datos de inmediato. Sus registros se conservan.`
                : `${confirmarEstado.nombre} recuperará el acceso con su rol actual.`}
            </p>
            <div className="acciones-linea mt-4">
              <button className="ghost" onClick={() => setConfirmarEstado(null)}>Cancelar</button>
              <button className={confirmarEstado.activo ? 'danger' : ''} onClick={() => void aplicarCambioEstado()}>
                {confirmarEstado.activo ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
