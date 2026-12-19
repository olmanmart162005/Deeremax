import { useMemo, useState } from 'react'
import { Check, Copy, Landmark, Pencil, Search } from 'lucide-react'
import type { Productor } from '../../types'
import { Avatar } from '../Avatar'
import { EstadoVacio, MiniStat, Segmentado, SkeletonFilas } from '../ui/primitivos'

type Filtro = 'todas' | 'con' | 'sin'

/**
 * Cuentas bancarias de los productores, para saber a qué cuenta depositarles.
 * El número se guarda en la columna existente `productores.finca` (no se modificó la base de datos);
 * así venía registrándose desde la primera versión del sistema.
 */
function cuentaDe(p: Pick<Productor, 'finca'>): string {
  return (p.finca ?? '').trim()
}

export function CuentasBancarias({
  productores,
  cargando,
  puedeEditar,
  onEditar,
  onNotificar,
}: {
  productores: Productor[]
  cargando: boolean
  puedeEditar: boolean
  onEditar: (p: Productor) => void
  onNotificar: (msg: string) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [copiado, setCopiado] = useState<string | null>(null)

  const ordenados = useMemo(
    () => [...productores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [productores],
  )
  const conCuenta = ordenados.filter((p) => cuentaDe(p)).length
  const sinCuenta = ordenados.length - conCuenta

  const q = busqueda.trim().toLowerCase()
  const visibles = ordenados.filter((p) => {
    const cuenta = cuentaDe(p)
    if (filtro === 'con' && !cuenta) return false
    if (filtro === 'sin' && cuenta) return false
    return !q || [p.nombre, p.codigo, cuenta].some((v) => (v ?? '').toLowerCase().includes(q))
  })

  const copiar = async (p: Productor) => {
    const cuenta = cuentaDe(p)
    if (!cuenta) return
    try {
      await navigator.clipboard.writeText(cuenta)
      setCopiado(p.id)
      onNotificar(`Cuenta de ${p.nombre} copiada.`)
      window.setTimeout(() => setCopiado((actual) => (actual === p.id ? null : actual)), 1800)
    } catch {
      onNotificar('No se pudo copiar. Mantén presionado el número para copiarlo.')
    }
  }

  return (
    <section className="dm-vista dm-cuentas" aria-labelledby="titulo-cuentas">
      <header className="dm-vista-cabecera">
        <div>
          <h1 id="titulo-cuentas"><Landmark size={20} aria-hidden="true" /> Cuentas bancarias</h1>
          <p>Número de cuenta de cada productor para depositarle sus pagos.</p>
        </div>
      </header>

      <div className="dm-ministats">
        <MiniStat etiqueta="Productores" valor={String(ordenados.length)} />
        <MiniStat etiqueta="Con cuenta registrada" valor={String(conCuenta)} />
        <MiniStat etiqueta="Sin cuenta" valor={String(sinCuenta)} nota={sinCuenta > 0 ? 'Pendientes de registrar' : 'Todo al día'} />
      </div>

      <article className="dm-panel">
        <div className="dm-barra-filtros">
          <label className="dm-buscador">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar cuenta</span>
            <input
              type="search"
              placeholder="Buscar por productor, código o número de cuenta"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          <Segmentado
            etiqueta="Filtrar cuentas"
            valor={filtro}
            onCambio={setFiltro}
            opciones={[
              { valor: 'todas', texto: 'Todas' },
              { valor: 'con', texto: 'Con cuenta' },
              { valor: 'sin', texto: 'Sin cuenta' },
            ]}
          />
        </div>

        {cargando ? (
          <SkeletonFilas filas={5} />
        ) : visibles.length === 0 ? (
          <EstadoVacio
            titulo={ordenados.length === 0 ? 'Aún no hay productores' : 'Sin resultados'}
            detalle={ordenados.length === 0 ? 'Registra productores para guardar sus cuentas.' : 'Prueba con otro nombre o número.'}
            icono={<Landmark size={20} />}
          />
        ) : (
          <ul className="dm-cuentas-lista">
            {visibles.map((p) => {
              const cuenta = cuentaDe(p)
              return (
                <li key={p.id} className={`dm-cuenta ${cuenta ? '' : 'dm-cuenta-vacia'}`}>
                  <Avatar src={p.foto_url} name={p.nombre} size="md" variant="rounded" type="producer" />
                  <div className="dm-cuenta-datos">
                    <strong className="dm-truncar">{p.nombre}</strong>
                    <span className="dm-cuenta-codigo">{p.codigo ?? 'Sin código'}{p.activo === false ? ' · Inactivo' : ''}</span>
                  </div>
                  <div className="dm-cuenta-numero">
                    <small>Número de cuenta</small>
                    {cuenta ? <span className="dm-cuenta-valor">{cuenta}</span> : <span className="dm-cuenta-falta">Sin registrar</span>}
                  </div>
                  <div className="dm-cuenta-acciones">
                    {cuenta && (
                      <button
                        type="button"
                        className="ghost dm-cuenta-boton"
                        onClick={() => void copiar(p)}
                        aria-label={`Copiar la cuenta de ${p.nombre}`}
                      >
                        {copiado === p.id ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                        <span>{copiado === p.id ? 'Copiada' : 'Copiar'}</span>
                      </button>
                    )}
                    {puedeEditar && (
                      <button
                        type="button"
                        className={cuenta ? 'ghost dm-cuenta-boton' : 'dm-cuenta-boton'}
                        onClick={() => onEditar(p)}
                        aria-label={cuenta ? `Editar la cuenta de ${p.nombre}` : `Registrar la cuenta de ${p.nombre}`}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>{cuenta ? 'Editar' : 'Registrar'}</span>
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </article>
    </section>
  )
}
