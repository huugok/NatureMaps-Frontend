// Foto de perfil del modo aventura: se guarda reducida en este dispositivo.

const PHOTO_KEY = 'naturemaps:adventure-photo:'
const PHOTO_SIZE = 256

/** Foto de perfil guardada en este dispositivo (no se sube al servidor). */
export function readProfilePhoto(userId: number | undefined): string | null {
  if (userId === undefined) return null
  try { return localStorage.getItem(PHOTO_KEY + userId) } catch { return null }
}

export function saveProfilePhoto(userId: number, dataUrl: string): boolean {
  try { localStorage.setItem(PHOTO_KEY + userId, dataUrl); return true } catch { return false }
}

/** Recorta la imagen en cuadrado y la reduce a 256 px en JPEG para que ocupe poco. */
export function resizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new window.Image()
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight)
      const canvas = document.createElement('canvas')
      canvas.width = PHOTO_SIZE
      canvas.height = PHOTO_SIZE
      const ctx = canvas.getContext('2d')
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error('Sin canvas')); return }
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen no válida')) }
    img.src = url
  })
}
