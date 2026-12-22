import html2canvas from 'html2canvas'

const CAPTURE_BUFFER = 16
const DEFAULT_SCALE = 3

/**
 * Filter function to ignore action buttons and elements marked with `print-hidden` or `acciones-linea`.
 */
const filterExportElements = (node: Node): boolean => {
  if (node instanceof HTMLElement) {
    if (
      node.classList.contains('print-hidden') ||
      node.classList.contains('acciones-linea') ||
      node.classList.contains('acciones-reporte-zona') ||
      node.tagName === 'BUTTON'
    ) {
      return false
    }
  }
  return true
}

/**
 * Wait for all images inside the element to finish loading before taking the screenshot.
 */
const esperarImagenes = async (element: HTMLElement): Promise<void> => {
  const imagenes = Array.from(element.querySelectorAll('img'))
  await Promise.all(
    imagenes.map((img) => {
      if (img.complete && img.naturalWidth !== 0) return Promise.resolve()
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true })
        img.addEventListener('error', () => resolve(), { once: true })
      })
    }),
  )
}

/**
 * Wait for fonts to be ready and browser paint cycles to complete.
 */
const esperarRender = async (ventana: Window = window): Promise<void> => {
  const docRender = ventana.document
  if ('fonts' in docRender) {
    try {
      await (docRender as Document & { fonts: FontFaceSet }).fonts.ready
    } catch {
      // Ignore font loading errors
    }
  }
  return new Promise<void>((resolve) => {
    ventana.requestAnimationFrame(() => ventana.requestAnimationFrame(() => resolve()))
  })
}

interface ExportOptions {
  scale?: number
  format?: 'natural' | 'a4-landscape'
  /** Tope de píxeles del lienzo: baja la escala en listas largas (Safari de iPhone falla sobre ~16.7 M). */
  maxPixeles?: number
}

interface ClonExportacion {
  host: HTMLDivElement
  clone: HTMLElement
  ventana: Window
  cleanup: () => void
}

/**
 * Prepara la copia del reporte dentro de un IFRAME AISLADO, de ancho fijo de escritorio y
 * SIEMPRE en modo claro:
 *  - no hereda la clase `dark` ni la temporada navideña de la app -> el reporte sale blanco;
 *  - las reglas responsive se evalúan con el ancho del iframe (escritorio), no con el del
 *    celular -> el alto medido coincide con lo dibujado y la imagen sale completa.
 */
const crearClonExportacion = async (
  element: HTMLElement,
  exportFormat: 'natural' | 'a4-landscape' = 'natural',
): Promise<ClonExportacion> => {
  const isA4 = exportFormat === 'a4-landscape'
  const anchoMarco = isA4 ? 1123 + 80 : 1500

  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.tabIndex = -1
  Object.assign(iframe.style, {
    position: 'fixed',
    left: '-20000px',
    top: '0',
    width: `${anchoMarco}px`,
    height: '1000px',
    border: '0',
    pointerEvents: 'none',
  })
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument as Document
  const ventana = iframe.contentWindow as Window
  doc.open()
  doc.write('<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body></body></html>')
  doc.close()

  const base = doc.createElement('base')
  base.href = document.baseURI
  doc.head.appendChild(base)

  // Mismos estilos que la app (en desarrollo son <style>, en producción <link>).
  const cargas: Promise<void>[] = []
  document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]').forEach((nodo) => {
    const copia = nodo.cloneNode(true) as HTMLElement
    if (copia.tagName === 'LINK') {
      cargas.push(
        new Promise<void>((resolve) => {
          copia.addEventListener('load', () => resolve(), { once: true })
          copia.addEventListener('error', () => resolve(), { once: true })
        }),
      )
    }
    doc.head.appendChild(copia)
  })

  // Documento SIEMPRE claro, sin decoraciones de la interfaz.
  doc.documentElement.className = ''
  doc.documentElement.setAttribute('data-theme', 'light')
  doc.documentElement.style.colorScheme = 'light'
  doc.documentElement.style.background = '#ffffff'
  doc.body.style.margin = '0'
  doc.body.style.background = '#ffffff'
  await Promise.all(cargas)

  const host = doc.createElement('div')
  host.style.background = '#ffffff'
  host.style.boxSizing = 'border-box'
  host.style.display = 'block'
  host.style.overflow = 'visible'
  host.style.color = '#0f172a'
  if (isA4) {
    host.style.width = '1123px'
    host.style.padding = '24px'
  } else {
    host.style.padding = '28px'
    host.style.width = 'max-content'
    host.style.minWidth = 'fit-content'
  }

  const clone = doc.importNode(element, true) as HTMLElement
  clone.removeAttribute('id')
  clone.style.height = 'auto'
  clone.style.maxHeight = 'none'
  clone.style.overflow = 'visible'
  clone.style.transform = 'none'
  clone.style.boxSizing = 'border-box'
  clone.style.margin = isA4 ? '0 auto' : '0'
  clone.style.width = isA4 ? '100%' : 'max-content'
  clone.style.maxWidth = isA4 ? '100%' : 'none'
  if (!isA4) clone.style.minWidth = 'fit-content'

  host.appendChild(clone)
  const bottomSpacer = doc.createElement('div')
  bottomSpacer.style.height = '16px'
  bottomSpacer.style.width = '100%'
  host.appendChild(bottomSpacer)
  doc.body.appendChild(host)

  // Ajustes ya dentro del documento (los estilos calculados ahora sí son reales).
  const nodos = [clone, ...Array.from(clone.querySelectorAll<HTMLElement>('*'))]
  nodos.forEach((node) => {
    const computed = ventana.getComputedStyle(node)
    if (computed.overflow !== 'visible' || computed.overflowX !== 'visible' || computed.overflowY !== 'visible') {
      node.style.overflow = 'visible'
      node.style.overflowX = 'visible'
      node.style.overflowY = 'visible'
    }
    if (computed.maxWidth !== 'none' && (!isA4 || !node.classList.contains('hoja-reporte'))) node.style.maxWidth = 'none'
    if (computed.maxHeight !== 'none') node.style.maxHeight = 'none'
    if (computed.transform && computed.transform !== 'none') node.style.transform = 'none'
    node.style.transition = 'none'
    node.style.animation = 'none'

    if (
      node.classList.contains('tabla-excel-wrap') ||
      node.classList.contains('tabla-excel-container') ||
      node.classList.contains('tabla-wrapper') ||
      node.classList.contains('tabla-wrap') ||
      node.tagName === 'TABLE'
    ) {
      node.style.overflow = 'visible'
      node.style.minWidth = '0'
      node.scrollLeft = 0
      node.style.width = isA4 ? '100%' : 'max-content'
      node.style.maxWidth = isA4 ? '100%' : 'none'
    }
    if (node.tagName === 'TABLE' || node.classList.contains('tabla-excel')) {
      node.style.minWidth = '100%'
      node.style.width = isA4 ? '100%' : 'max-content'
      node.style.maxWidth = isA4 ? '100%' : 'none'
      if (isA4) node.style.tableLayout = 'auto'
    }
    if (node.classList.contains('cabecera-hoja')) {
      node.style.display = 'flex'
      node.style.flexDirection = 'row'
      node.style.alignItems = 'center'
      node.style.textAlign = 'left'
      node.style.gap = '16px'
    }
    if (node.classList.contains('hoja-reporte') || node.classList.contains('reporte-empaque')) {
      node.style.overflow = 'visible'
      node.style.boxSizing = 'border-box'
      if (isA4) {
        node.style.width = '100%'
        node.style.minWidth = '0'
        node.style.maxWidth = '100%'
        node.style.padding = '20px'
      } else {
        node.style.width = 'max-content'
        node.style.minWidth = 'fit-content'
        node.style.maxWidth = 'none'
      }
    }
  })

  // El iframe se ajusta al contenido para que nada quede fuera del área dibujable.
  iframe.style.height = `${Math.ceil(host.scrollHeight + 40)}px`
  if (!isA4) iframe.style.width = `${Math.ceil(Math.max(anchoMarco, host.scrollWidth + 40))}px`

  return { host, clone, ventana, cleanup: () => iframe.remove() }
}

/**
 * Core unified function to capture any HTML element into a high-resolution PNG HTMLCanvasElement.
 */
export const capturarElementoPngCanvas = async (
  element: HTMLElement,
  options: ExportOptions = {},
): Promise<HTMLCanvasElement> => {
  const exportFormat = options.format ?? 'natural'
  const { host, clone, ventana, cleanup } = await crearClonExportacion(element, exportFormat)

  try {
    await esperarImagenes(clone)
    await esperarRender(ventana)

    const cloneRect = clone.getBoundingClientRect()
    const hostRect = host.getBoundingClientRect()

    const realWidth = Math.max(
      host.scrollWidth,
      host.offsetWidth,
      clone.scrollWidth,
      clone.offsetWidth,
      Math.ceil(hostRect.width),
      Math.ceil(cloneRect.width),
    )

    const realHeight = Math.max(
      host.scrollHeight,
      host.offsetHeight,
      clone.scrollHeight,
      clone.offsetHeight,
      Math.ceil(hostRect.height),
      Math.ceil(cloneRect.height),
    )

    const width = Math.ceil(realWidth + CAPTURE_BUFFER)
    const height = Math.ceil(realHeight + CAPTURE_BUFFER)

    if (width <= 0 || height <= 0) {
      throw new Error('No se pudo determinar las dimensiones del elemento para exportar.')
    }

    const escalaPedida = Math.max(DEFAULT_SCALE, options.scale ?? DEFAULT_SCALE)
    const scaleFactor = options.maxPixeles
      ? Math.min(escalaPedida, Math.sqrt(options.maxPixeles / (width * height)))
      : escalaPedida

    const canvas = await html2canvas(host, {
      backgroundColor: '#ffffff',
      scale: scaleFactor,
      useCORS: true,
      allowTaint: true,
      logging: false,
      width,
      height,
      windowWidth: width,
      windowHeight: height,
      scrollX: 0,
      scrollY: 0,
      ignoreElements: (node) => !filterExportElements(node),
    })

    return canvas
  } finally {
    cleanup()
  }
}

/**
 * Universal function to export any element as PNG image.
 */
export const exportElementToPng = async (
  element: HTMLElement,
  fileName: string,
  options: ExportOptions = {},
): Promise<void> => {
  const canvas = await capturarElementoPngCanvas(element, options)
  const dataUrl = canvas.toDataURL('image/png', 1.0)
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/* ------------------------------------------------------------------------------
 * PNG estilo "comprobante bancario"
 * 1. Genera la imagen automáticamente (escala 3x, fondo blanco, sin botones).
 * 2. Si el dispositivo puede compartir archivos, abre la hoja nativa de compartir
 *    (WhatsApp, Mensajes, Correo, AirDrop, "Guardar imagen"...).
 * 3. Si no (p. ej. en una PC), la descarga automáticamente.
 * ------------------------------------------------------------------------------ */
export type ResultadoComprobante = 'compartido' | 'descargado' | 'cancelado' | 'requiere-toque'

export const generarArchivoPng = async (
  element: HTMLElement,
  nombre: string,
  options: ExportOptions = {},
): Promise<File> => {
  const canvas = await capturarElementoPngCanvas(element, { scale: 3, ...options })
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))), 'image/png'),
  )
  const archivo = nombre.toLowerCase().endsWith('.png') ? nombre : `${nombre}.png`
  return new File([blob], archivo, { type: 'image/png' })
}

export const puedeCompartirArchivo = (archivo: File): boolean => {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })
  } catch {
    return false
  }
}

export const descargarArchivo = (archivo: File) => {
  const url = URL.createObjectURL(archivo)
  const link = document.createElement('a')
  link.href = url
  link.download = archivo.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Comparte el archivo con la hoja nativa; si no se puede, lo descarga. */
export const compartirODescargar = async (archivo: File, titulo: string): Promise<ResultadoComprobante> => {
  if (!puedeCompartirArchivo(archivo)) {
    descargarArchivo(archivo)
    return 'descargado'
  }
  try {
    await navigator.share({ files: [archivo], title: titulo })
    return 'compartido'
  } catch (err) {
    const nombre = (err as Error)?.name
    if (nombre === 'AbortError') return 'cancelado'
    // Algunos navegadores (p. ej. Safari) exigen un toque reciente: se pide un toque más.
    if (nombre === 'NotAllowedError') return 'requiere-toque'
    descargarArchivo(archivo)
    return 'descargado'
  }
}
