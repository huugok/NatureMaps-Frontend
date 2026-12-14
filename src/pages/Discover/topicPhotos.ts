import type { EditorialTopic } from '../../types/greenArea'

/** Foto real de portada de cada sección. Archivos locales en public/images/home (créditos en CREDITS.md). */
export interface TopicPhoto {
  src: string
  /** Autoría y licencia, visibles en la propia foto. */
  credit: string
}

export const TOPIC_PHOTOS: Record<EditorialTopic, TopicPhoto> = {
  flora: { src: '/images/home/featured.jpg', credit: 'Prenn · CC BY-SA 3.0' },
  parques: { src: '/images/home/hero-aventura.jpg', credit: 'Unsplash' },
  jardines: { src: '/images/home/route-friends.jpg', credit: '19Tarrestnom65 · CC BY-SA 4.0' },
  paisajismo: { src: '/images/home/route-morning.jpg', credit: 'Carlesmari · CC BY 3.0' },
}

/** Foto de la portada de la lista cuando no hay una sección elegida. */
export const DISCOVER_COVER: TopicPhoto = TOPIC_PHOTOS.jardines
