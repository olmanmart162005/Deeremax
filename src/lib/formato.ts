const ZONA = 'America/Tegucigalpa'

export const numero = (v: number, decimales = 0) =>
  v.toLocaleString('en-US', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })

export const compacto = (v: number) =>
  Math.abs(v) >= 10_000 ? v.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }) : numero(v)

export const fechaCorta = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return d.toLocaleDateString('es-HN', { timeZone: ZONA, day: 'numeric', month: 'short', year: 'numeric' })
}

export const fechaLarga = (d: Date = new Date()) => {
  const t = d.toLocaleDateString('es-HN', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-HN', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false })

export const fechaHora = (iso: string | null | undefined) => (iso ? `${fechaCorta(iso)} · ${hora(iso)}` : '—')
