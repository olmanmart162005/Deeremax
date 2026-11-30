import { formatearCelda, type ReporteDocumento } from './modelo'

/**
 * Trazado único del reporte en puntos tipográficos (pt). Se dibuja sobre un "lienzo"
 * abstracto que implementan jsPDF (PDF con texto real, multipágina) y Canvas 2D (imagen PNG).
 * Resultado: PDF e imagen idénticos y nítidos en cualquier dispositivo y tema.
 */
export interface Lienzo {
  rect(x: number, y: number, w: number, h: number, relleno?: string, borde?: string, grosor?: number): void
  linea(x1: number, y1: number, x2: number, y2: number, color: string, grosor: number): void
  texto(s: string, x: number, y: number, o: { size: number; bold?: boolean; color?: string; align?: 'left' | 'right' | 'center' }): void
  medir(s: string, size: number, bold?: boolean): number
  imagen(img: HTMLImageElement, x: number, y: number, w: number, h: number): void
  nuevaPagina(): void
}

export const COLORES = {
  verde: '#27852B',
  verdeOscuro: '#145C27',
  verdeProfundo: '#103D20',
  amarillo: '#E3C52B',
  amarilloSuave: '#FBF4D4',
  tinta: '#18221C',
  gris: '#64748B',
  linea: '#DDE3DA',
  cebra: '#F4F7F2',
  blanco: '#FFFFFF',
}

export type Pagina = { ancho: number; alto: number; margen: number }
export const CARTA_HORIZONTAL: Pagina = { ancho: 792, alto: 612, margen: 32 }

const ajustar = (l: Lienzo, s: string, ancho: number, size: number, bold = false) => {
  if (l.medir(s, size, bold) <= ancho) return s
  let t = s
  while (t.length > 1 && l.medir(`${t}…`, size, bold) > ancho) t = t.slice(0, -1)
  return `${t}…`
}

const envolver = (l: Lienzo, s: string, ancho: number, size: number) => {
  const palabras = s.split(/\s+/)
  const lineas: string[] = []
  let actual = ''
  palabras.forEach((p) => {
    const prueba = actual ? `${actual} ${p}` : p
    if (l.medir(prueba, size) > ancho && actual) {
      lineas.push(actual)
      actual = p
    } else actual = prueba
  })
  if (actual) lineas.push(actual)
  return lineas
}

/**
 * Dibuja el documento. `alto = Infinity` produce una sola página continua (para imagen).
 * Devuelve la cantidad de páginas y la altura usada en la última.
 */
export const dibujarReporte = (l: Lienzo, doc: ReporteDocumento, pag: Pagina, logo: HTMLImageElement | null) => {
  const { margen: m } = pag
  const x0 = m
  const ancho = pag.ancho - m * 2
  const limite = pag.alto === Infinity ? Infinity : pag.alto - m - 18
  let paginas = 1
  let y = m

  /* ---------- Encabezado del documento ---------- */
  l.rect(0, 0, pag.ancho * 0.72, 6, COLORES.verde)
  l.rect(pag.ancho * 0.72, 0, pag.ancho * 0.28, 6, COLORES.amarillo)

  let xTitulo = x0
  if (logo && logo.naturalWidth) {
    const h = 44
    const w = (logo.naturalWidth / logo.naturalHeight) * h
    l.imagen(logo, x0, y, w, h)
    xTitulo = x0 + w + 14
  }
  l.texto('DEEREMAX', xTitulo, y + 12, { size: 8, bold: true, color: COLORES.verde })
  l.texto(doc.titulo.toUpperCase(), xTitulo, y + 30, { size: 15, bold: true, color: COLORES.tinta })
  l.texto('Emitido el', x0 + ancho, y + 12, { size: 7.5, color: COLORES.gris, align: 'right' })
  l.texto(doc.emitido, x0 + ancho, y + 25, { size: 8.5, bold: true, color: COLORES.tinta, align: 'right' })
  y += 54
  l.linea(x0, y, x0 + ancho, y, COLORES.tinta, 1.4)
  l.linea(x0, y + 3, x0 + ancho, y + 3, COLORES.tinta, 0.5)
  y += 18

  /* ---------- Datos de identificación (2 columnas) ---------- */
  const colW = ancho / 2
  doc.encabezado.forEach((e, i) => {
    const cx = x0 + (i % 2) * colW
    const cy = y + Math.floor(i / 2) * 15
    l.texto(`${e.etiqueta}:`, cx, cy, { size: 8.5, bold: true, color: COLORES.gris })
    const anchoEt = l.medir(`${e.etiqueta}: `, 8.5, true)
    l.texto(ajustar(l, e.valor, colW - anchoEt - 10, 9, true), cx + anchoEt, cy, { size: 9, bold: true, color: COLORES.tinta })
  })
  y += Math.ceil(doc.encabezado.length / 2) * 15 + 6

  /* ---------- Cifras ---------- */
  if (doc.cifras.length) {
    const gap = 8
    const w = (ancho - gap * (doc.cifras.length - 1)) / doc.cifras.length
    doc.cifras.forEach((c, i) => {
      const cx = x0 + i * (w + gap)
      l.rect(cx, y, w, 40, i === 0 ? COLORES.verdeOscuro : COLORES.cebra, i === 0 ? undefined : COLORES.linea, 0.6)
      l.texto(c.titulo.toUpperCase(), cx + 10, y + 14, { size: 6.8, bold: true, color: i === 0 ? '#CFE6D1' : COLORES.gris })
      l.texto(ajustar(l, c.valor, w - 20, 13, true), cx + 10, y + 31, { size: 13, bold: true, color: i === 0 ? COLORES.blanco : COLORES.tinta })
    })
    y += 54
  }

  /* ---------- Tabla ---------- */
  const pesoTotal = doc.columnas.reduce((a, c) => a + c.ancho, 0)
  const anchos = doc.columnas.map((c) => (c.ancho / pesoTotal) * ancho)
  const xs: number[] = []
  anchos.forEach((_, i) => xs.push(i === 0 ? x0 : xs[i - 1] + anchos[i - 1]))
  const hayGrupos = doc.columnas.some((c) => c.grupo)
  const altoFila = 17

  const celda = (texto: string, i: number, yFila: number, o: { size: number; bold?: boolean; color: string }) => {
    const col = doc.columnas[i]
    const derecha = col.tipo !== 'texto'
    const t = ajustar(l, texto, anchos[i] - 10, o.size, o.bold)
    l.texto(t, derecha ? xs[i] + anchos[i] - 5 : xs[i] + 5, yFila + altoFila / 2 + o.size * 0.35, { ...o, align: derecha ? 'right' : 'left' })
  }

  const encabezadoTabla = () => {
    if (hayGrupos) {
      let i = 0
      while (i < doc.columnas.length) {
        const g = doc.columnas[i].grupo
        let j = i
        while (j + 1 < doc.columnas.length && g && doc.columnas[j + 1].grupo === g) j++
        const w = xs[j] + anchos[j] - xs[i]
        l.rect(xs[i], y, w, 15, COLORES.verdeProfundo)
        if (g) l.texto(g.toUpperCase(), xs[i] + w / 2, y + 10.5, { size: 7, bold: true, color: COLORES.amarillo, align: 'center' })
        i = j + 1
      }
      y += 15
    }
    l.rect(x0, y, ancho, 18, COLORES.verde)
    doc.columnas.forEach((c, i) => celda(c.titulo.toUpperCase(), i, y, { size: 7.5, bold: true, color: COLORES.blanco }))
    y += 18
  }

  const saltoSiHaceFalta = (alto: number) => {
    if (y + alto <= limite) return
    l.nuevaPagina()
    paginas += 1
    y = m
    l.rect(0, 0, pag.ancho * 0.72, 6, COLORES.verde)
    l.rect(pag.ancho * 0.72, 0, pag.ancho * 0.28, 6, COLORES.amarillo)
    l.texto(`DEEREMAX · ${doc.titulo.toUpperCase()} (continuación)`, x0, y + 8, { size: 8, bold: true, color: COLORES.gris })
    y += 20
    encabezadoTabla()
  }

  encabezadoTabla()
  if (doc.filas.length === 0) {
    l.rect(x0, y, ancho, 40, COLORES.cebra)
    l.texto('No hay datos registrados para este período.', x0 + ancho / 2, y + 24, { size: 9, color: COLORES.gris, align: 'center' })
    y += 40
  }
  doc.filas.forEach((fila, r) => {
    saltoSiHaceFalta(altoFila)
    if (r % 2 === 1) l.rect(x0, y, ancho, altoFila, COLORES.cebra)
    fila.forEach((v, i) => celda(formatearCelda(v, doc.columnas[i].tipo), i, y, { size: 8, color: COLORES.tinta }))
    l.linea(x0, y + altoFila, x0 + ancho, y + altoFila, COLORES.linea, 0.4)
    y += altoFila
  })
  if (doc.totales) {
    saltoSiHaceFalta(altoFila + 2)
    l.rect(x0, y, ancho, altoFila + 2, COLORES.amarilloSuave)
    l.linea(x0, y, x0 + ancho, y, COLORES.amarillo, 1.4)
    doc.totales.forEach((v, i) => celda(formatearCelda(v, doc.columnas[i].tipo), i, y + 1, { size: 8.2, bold: true, color: COLORES.tinta }))
    y += altoFila + 2
  }
  y += 14

  /* ---------- Observaciones ---------- */
  if (doc.notas.length) {
    saltoSiHaceFalta(30)
    l.texto('OBSERVACIONES', x0, y, { size: 7.5, bold: true, color: COLORES.verde })
    y += 12
    doc.notas.forEach((nota) => {
      envolver(l, nota, ancho, 8.5).forEach((linea) => {
        saltoSiHaceFalta(12)
        l.texto(linea, x0, y, { size: 8.5, color: COLORES.tinta })
        y += 12
      })
    })
    y += 6
  }

  return { paginas, altoUsado: y + 26 }
}

/** Pie de página: se escribe al final, cuando ya se conoce el total de páginas. */
export const dibujarPie = (l: Lienzo, pag: Pagina, numero: number, total: number, yPie: number) => {
  const x0 = pag.margen
  const x1 = pag.ancho - pag.margen
  l.linea(x0, yPie - 10, x1, yPie - 10, COLORES.linea, 0.6)
  l.texto('DeereMax · Sistema de gestión de producción · Documento generado desde datos registrados', x0, yPie, { size: 7, color: COLORES.gris })
  l.texto(total > 1 ? `Página ${numero} de ${total}` : 'Página 1 de 1', x1, yPie, { size: 7, bold: true, color: COLORES.gris, align: 'right' })
}
