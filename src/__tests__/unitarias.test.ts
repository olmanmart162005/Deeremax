import { describe, expect, it } from 'vitest'
import { normalizarRol, obtenerPermisos, validarPermisoAdmin, validarPermisoEscritura } from '../services/permisos'
import { esTemporadaNavidad, fechaEnHonduras, saludoSegunHora } from '../lib/temporada'
import { calcularRango, calcularRangoPrevio, calcularMetricasDashboard } from '../lib/metricas'
import { escaparCeldaCsv, construirCsv } from '../services/exporters'
import { rendimientoGlobal, validarCapturaDiaria, getInitialFormState } from '../utils/report'
import type { Reporte } from '../types'

describe('Roles y permisos', () => {
  it('"Supervisor" NO se convierte en Super Admin (regresión)', () => {
    expect(normalizarRol('Supervisor')).toBe('Supervisor')
    expect(normalizarRol('supervisor general')).toBe('Supervisor')
  })
  it('normaliza los roles válidos', () => {
    expect(normalizarRol('Super Admin')).toBe('Super Admin')
    expect(normalizarRol('Administrador')).toBe('Super Admin')
    expect(normalizarRol('Operador')).toBe('Operador')
  })
  it('sin rol o pendiente => sin acceso', () => {
    expect(normalizarRol(null)).toBeNull()
    expect(normalizarRol('Pendiente')).toBeNull()
    expect(normalizarRol('rol-inventado')).toBeNull()
    expect(obtenerPermisos(null).canViewAll).toBe(false)
  })
  it('el rol ya no depende del correo', () => {
    // La firma solo acepta el rol de BD; un correo con "olman" no otorga nada.
    expect(normalizarRol('olman.atacante@gmail.com')).toBeNull()
  })
  it('Supervisor es solo lectura; Operador no administra', () => {
    expect(() => validarPermisoEscritura('Supervisor')).toThrow()
    expect(() => validarPermisoEscritura('Operador')).not.toThrow()
    expect(() => validarPermisoAdmin('Operador')).toThrow()
    expect(() => validarPermisoAdmin('Super Admin')).not.toThrow()
    expect(obtenerPermisos('Supervisor').canViewAudit).toBe(true)
    expect(obtenerPermisos('Operador').canDeleteProducers).toBe(false)
  })
})

describe('Temporada navideña (hora de Honduras, UTC-6)', () => {
  it('30-nov 23:59 en Honduras: inactiva', () => {
    expect(esTemporadaNavidad(new Date('2026-12-01T05:59:00Z'))).toBe(false)
  })
  it('1-dic 00:00 en Honduras: activa', () => {
    expect(esTemporadaNavidad(new Date('2026-12-01T06:00:00Z'))).toBe(true)
  })
  it('31-dic 23:59 en Honduras: activa', () => {
    expect(esTemporadaNavidad(new Date('2027-01-01T05:59:00Z'))).toBe(true)
  })
  it('1-ene-2027 00:00 en Honduras: se desactiva sola', () => {
    expect(esTemporadaNavidad(new Date('2027-01-01T06:00:00Z'))).toBe(false)
  })
  it('fecha y saludo en zona de Honduras', () => {
    expect(fechaEnHonduras(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11-30')
    expect(saludoSegunHora(new Date('2026-11-29T14:00:00Z'))).toBe('Buenos días') // 8:00 HN
    expect(saludoSegunHora(new Date('2026-11-29T20:00:00Z'))).toBe('Buenas tardes') // 14:00 HN
  })
})

describe('Métricas del dashboard', () => {
  it('semana operativa jueves–miércoles', () => {
    expect(calcularRango('semana', '2026-11-29')).toEqual({ desde: '2026-11-26', hasta: '2026-12-02' })
  })
  it('comparación con el mismo tramo de la semana anterior', () => {
    expect(calcularRangoPrevio('semana', { desde: '2026-11-26', hasta: '2026-11-29' })).toEqual({ desde: '2026-11-19', hasta: '2026-11-22' })
  })
  it('mes parcial se compara con el mismo tramo del mes anterior (con tope)', () => {
    expect(calcularRangoPrevio('mes', { desde: '2026-03-01', hasta: '2026-03-31' })).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' })
  })
  it('rendimiento ponderado no subestima a quien envía una sola variedad', () => {
    expect(rendimientoGlobal(60, 100)).toBeCloseTo(0.6)
    expect(rendimientoGlobal(10, 0)).toBe(0)
  })
  it('totales coinciden con los datos de entrada', () => {
    const rep: Reporte = {
      id: 'r1', productor_id: 'p1', semana: 48, anio: 2026, fecha_inicio: '2026-11-26', fecha_fin: '2026-12-02',
      total_cajas: 0, rendimiento_a: 0, rendimiento_h: 0, estado: '', created_at: '',
      detalle_reporte: [
        { id: 'd1', reporte_id: 'r1', fecha: '2026-11-27', cestas_a: 10, cestas_h: 0, americana_4: 3, americana_5: 2, americana_7: 1, hindu_4: 0, hindu_5: 0, hindu_7: 0, observaciones: null, created_at: '', updated_at: '' },
        { id: 'd2', reporte_id: 'r1', fecha: '2026-11-20', cestas_a: 5, cestas_h: 0, americana_4: 1, americana_5: 0, americana_7: 0, hindu_4: 0, hindu_5: 0, hindu_7: 0, observaciones: null, created_at: '', updated_at: '' },
      ],
    }
    const m = calcularMetricasDashboard([rep], [{ id: 'p1', codigo: 'P1', nombre: 'X', created_at: '', activo: true }], 'semana', '2026-11-29')
    expect(m.totales.cajas).toBe(6)
    expect(m.totales.rendimiento).toBeCloseTo(0.6)
    expect(m.productores).toEqual({ total: 1, activos: 1, inactivos: 0 })
  })
})

describe('Exportación CSV segura', () => {
  it('neutraliza inyección de fórmulas', () => {
    expect(escaparCeldaCsv('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`)
    expect(escaparCeldaCsv('@SUM(A1)')).toBe(`"'@SUM(A1)"`)
    expect(escaparCeldaCsv('+1+1')).toBe(`"'+1+1"`)
  })
  it('conserva números negativos y escapa comillas', () => {
    expect(escaparCeldaCsv(-12)).toBe('"-12"')
    expect(escaparCeldaCsv('Finca "La Esperanza"')).toBe('"Finca ""La Esperanza"""')
    expect(construirCsv([['a', 'b'], [1, 2]])).toBe('"a","b"\r\n"1","2"')
  })
})

describe('Validación de captura diaria', () => {
  const base = { ...getInitialFormState(), fecha: '2026-11-28' }
  it('rechaza captura vacía', () => {
    expect(validarCapturaDiaria(base, { hoy: '2026-11-29' })).toMatch(/al menos una cantidad/)
  })
  it('rechaza fecha futura', () => {
    expect(validarCapturaDiaria({ ...base, fecha: '2026-12-05', cestas_a: '5' }, { hoy: '2026-11-29' })).toMatch(/futura/)
  })
  it('rechaza fecha fuera de la semana en edición', () => {
    expect(
      validarCapturaDiaria({ ...base, fecha: '2026-11-20', cestas_a: '5' }, { hoy: '2026-11-29', rango: { inicio: '2026-11-26', fin: '2026-12-02' } }),
    ).toMatch(/dentro de la semana/)
  })
  it('rechaza valores fuera de rango', () => {
    expect(validarCapturaDiaria({ ...base, cestas_a: '999999' }, { hoy: '2026-11-29' })).toMatch(/fuera de rango/)
  })
  it('acepta una captura válida', () => {
    expect(validarCapturaDiaria({ ...base, cestas_a: '20', americana_4: '8' }, { hoy: '2026-11-29' })).toBeNull()
  })
})
