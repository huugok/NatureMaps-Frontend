// Fotos que la persona hace al cazar: se guardan reducidas en este dispositivo (no se suben al
// servidor) y se enseñan en su casilla del catálogo.

import { readStoredUser } from '../../services/auth'

const KEY = 'naturemaps:capture-photos:'
const MAX_SIDE = 360

/** Por id de especie; si no está en el inventario, por el nombre científico. */
export const captureKey = (speciesId: number | null, scientificName: string) => String(speciesId ?? scientificName.trim())

export function readCapturePhotos(): Record<string, string> {
  try {
    const user = readStoredUser()
    return user ? (JSON.parse(localStorage.getItem(KEY + user.id) ?? '{}') as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function shrink(source: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) { reject(new Error('Sin canvas')); return }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => reject(new Error('Imagen no válida'))
    img.src = source
  })
}

/** Guarda la foto de una especie (data URL o archivo). Si no se puede, no pasa nada. */
export async function saveCapturePhoto(key: string, photo: string | Blob): Promise<void> {
  const user = readStoredUser()
  if (!user) return
  const url = typeof photo === 'string' ? null : URL.createObjectURL(photo)
  try {
    const small = await shrink(url ?? (photo as string))
    localStorage.setItem(KEY + user.id, JSON.stringify({ ...readCapturePhotos(), [key]: small }))
  } catch {
    /* sin almacenamiento o sin espacio: la casilla usa la foto del catálogo */
  } finally {
    if (url) URL.revokeObjectURL(url)
  }
}

/** Lo que dijo Pl@ntNet, para abrir la ficha de una planta que no está en el inventario. */
export interface CaptureInfo { commonNames: string[]; family: string | null }

const INFO_KEY = 'naturemaps:capture-info:'

export function readCaptureInfo(): Record<string, CaptureInfo> {
  try {
    const user = readStoredUser()
    return user ? (JSON.parse(localStorage.getItem(INFO_KEY + user.id) ?? '{}') as Record<string, CaptureInfo>) : {}
  } catch {
    return {}
  }
}

export function saveCaptureInfo(key: string, info: CaptureInfo): void {
  const user = readStoredUser()
  if (!user) return
  try { localStorage.setItem(INFO_KEY + user.id, JSON.stringify({ ...readCaptureInfo(), [key]: info })) } catch { /* la ficha saldrá solo con el nombre científico */ }
}
