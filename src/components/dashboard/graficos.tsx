import { useEffect, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { compacto, numero } from '../../lib/formato'
import type { FilaProductor, FilaSemana } from '../../lib/metricas'

type Colores = { verde: string; amarillo: string; grid: string; texto: string; superficie: string; borde: string; tinta: string }

const leer = (): Colores => {
  const cs = getComputedStyle(document.documentElement)
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d
  return {
    verde: v('--chart-1', '#27852B'),
    amarillo: v('--chart-2', '#E3C52B'),
    grid: v('--chart-grid', '#e5e7eb'),
    texto: v('--chart-text', '#64748B'),
    superficie: v('--surface-raised', '#fff'),
    borde: v('--border-subtle', '#e5e7eb'),
    tinta: v('--text-primary', '#111'),
  }
}

/** Colores de gráficos sincronizados con el tema (claro/oscuro/automático). */
export const useColoresGrafico = (): Colores => {
  const [c, setC] = useState(leer)
  useEffect(() => {
    const actualizar = () => requestAnimationFrame(() => setC(leer()))
    const obs = new MutationObserver(actualizar)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return c
}

const tooltipStyle = (c: Colores) => ({
  contentStyle: {
    background: c.superficie,
    border: `1px solid ${c.borde}`,
    borderRadius: 10,
    color: c.tinta,
    fontSize: 12,
    boxShadow: '0 8px 24px -12px rgba(0,0,0,.25)',
  },
  labelStyle: { color: c.tinta, fontWeight: 700, marginBottom: 2 },
  itemStyle: { color: c.tinta },
  cursor: { fill: c.grid, opacity: 0.5 },
})

const eje = (c: Colores) => ({ tick: { fill: c.texto, fontSize: 11 }, axisLine: false, tickLine: false })

export function GraficoProduccionSemanal({ datos, alto = 260 }: { datos: FilaSemana[]; alto?: number }) {
  const c = useColoresGrafico()
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid stroke={c.grid} vertical={false} />
        <XAxis dataKey="etiqueta" {...eje(c)} />
        <YAxis {...eje(c)} width={48} tickFormatter={(v) => compacto(Number(v))} />
        <Tooltip {...tooltipStyle(c)} formatter={(v, n) => [numero(Number(v)), n === 'americana' ? 'Americana' : 'Hindú']} labelFormatter={(l) => `Semana ${String(l).slice(1)}`} />
        <Bar dataKey="americana" stackId="a" fill={c.verde} radius={[0, 0, 0, 0]} maxBarSize={34} />
        <Bar dataKey="hindu" stackId="a" fill={c.amarillo} radius={[5, 5, 0, 0]} maxBarSize={34} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function GraficoRendimiento({ datos, alto = 240 }: { datos: FilaSemana[]; alto?: number }) {
  const c = useColoresGrafico()
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <AreaChart data={datos} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="dm-area-rend" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.verde} stopOpacity={0.22} />
            <stop offset="100%" stopColor={c.verde} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={c.grid} vertical={false} />
        <XAxis dataKey="etiqueta" {...eje(c)} />
        <YAxis {...eje(c)} width={40} tickFormatter={(v) => Number(v).toFixed(1)} domain={[0, 'auto']} />
        <Tooltip {...tooltipStyle(c)} formatter={(v) => [`${Number(v).toFixed(2)} cajas/cesta`, 'Rendimiento']} labelFormatter={(l) => `Semana ${String(l).slice(1)}`} />
        <Area type="monotone" dataKey="rendimiento" stroke={c.verde} strokeWidth={2.2} fill="url(#dm-area-rend)" dot={{ r: 2.5, fill: c.verde }} activeDot={{ r: 4 }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function GraficoProductores({ datos, alto = 280 }: { datos: FilaProductor[]; alto?: number }) {
  const c = useColoresGrafico()
  const top = datos.slice(0, 8).map((d) => ({ ...d, corto: d.nombre.length > 16 ? `${d.nombre.slice(0, 15)}…` : d.nombre }))
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={top} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barCategoryGap="28%">
        <CartesianGrid stroke={c.grid} horizontal={false} />
        <XAxis type="number" {...eje(c)} tickFormatter={(v) => compacto(Number(v))} />
        <YAxis type="category" dataKey="corto" {...eje(c)} width={112} />
        <Tooltip {...tooltipStyle(c)} formatter={(v) => [`${numero(Number(v))} cajas`, 'Producción']} labelFormatter={(_l, p) => p?.[0]?.payload?.nombre ?? ''} />
        <Bar dataKey="cajas" fill={c.verde} radius={[0, 5, 5, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function GraficoVariedad({ americana, hindu, alto = 200 }: { americana: number; hindu: number; alto?: number }) {
  const c = useColoresGrafico()
  const datos = [
    { nombre: 'Americana', valor: americana, color: c.verde },
    { nombre: 'Hindú', valor: hindu, color: c.amarillo },
  ]
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <PieChart>
        <Pie data={datos} dataKey="valor" nameKey="nombre" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>
          {datos.map((d) => (
            <Cell key={d.nombre} fill={d.color} />
          ))}
        </Pie>
        <Tooltip {...tooltipStyle(c)} formatter={(v, n) => [`${numero(Number(v))} cajas`, String(n)]} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function Sparkline({ datos, clave = 'cajas' }: { datos: FilaSemana[]; clave?: keyof FilaSemana }) {
  const c = useColoresGrafico()
  if (datos.length < 2) return null
  return (
    <div className="dm-sparkline" aria-hidden="true">
      <ResponsiveContainer width="100%" height={34}>
        <LineChart data={datos}>
          <Line type="monotone" dataKey={clave as string} stroke={c.verde} strokeWidth={1.8} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
