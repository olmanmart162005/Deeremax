export type ResultadoEntrega = 'compartido' | 'descargado' | 'cancelado'

const descargar = (archivo: File) => {
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = archivo.name
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const puedeCompartir = (archivo: File) => {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] })
  } catch {
    return false
  }
}

/** iPhone y iPad (el iPad moderno se identifica como Mac con pantalla táctil). */
const esIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/**
 * Descarga el archivo y abre el menú de compartir del dispositivo (WhatsApp, Messenger, correo…).
 * En iPhone una descarga abre otra pantalla que taparía el menú; ahí se guarda con "Guardar en Archivos".
 * Debe llamarse directamente desde el toque, con el archivo ya generado.
 */
export const entregarArchivo = async (archivo: File, titulo: string): Promise<ResultadoEntrega> => {
  const comparte = puedeCompartir(archivo)
  const descargado = !comparte || !esIos()
  if (descargado) descargar(archivo)
  if (!comparte) return 'descargado'
  try {
    await navigator.share({ files: [archivo], title: titulo })
    return 'compartido'
  } catch (err) {
    if (descargado) return 'descargado'
    if ((err as Error)?.name === 'AbortError') return 'cancelado'
    descargar(archivo)
    return 'descargado'
  }
}
