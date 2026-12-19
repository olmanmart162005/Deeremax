/** Utilidades de fecha y hora en Honduras (UTC-6, sin horario de verano). */
export const ZONA_HORARIA_HONDURAS = 'America/Tegucigalpa'

const formateador = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_HONDURAS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Fecha calendario (YYYY-MM-DD) en Honduras para un instante dado. */
export const fechaEnHonduras = (instante: Date = new Date()): string => formateador.format(instante)

/** Hora (0-23) en Honduras. */
export const horaEnHonduras = (instante: Date = new Date()): number =>
  Number(
    new Intl.DateTimeFormat('en-US', { timeZone: ZONA_HORARIA_HONDURAS, hour: 'numeric', hourCycle: 'h23' }).format(instante),
  )

export const prefiereMovimientoReducido = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Saludo según la hora de Honduras. */
export const saludoSegunHora = (instante: Date = new Date()): string => {
  const h = horaEnHonduras(instante)
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}
