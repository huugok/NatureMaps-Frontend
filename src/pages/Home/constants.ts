import type { StringKey } from '../../i18n/strings'

/** Contenido de las tarjetas sugeridas del mockup de alta fidelidad del Home. */
export interface SuggestedRoute {
  id: string
  titleKey: StringKey
  image: string
  distance: string
  duration: string
  stopsCount: number
  tags: StringKey[]
}

export const SUGGESTED_ROUTES: SuggestedRoute[] = [
  {
    id: 'manana',
    titleKey: 'home.route.morning',
    image: '/images/home/route-morning.jpg',
    distance: '3 km',
    duration: '45 min',
    stopsCount: 6,
    tags: ['home.tag.easy', 'home.tag.morning'],
  },
  {
    id: 'amigos',
    titleKey: 'home.route.friends',
    image: '/images/home/route-friends.jpg',
    distance: '3 km',
    duration: '1 h',
    stopsCount: 7,
    tags: ['home.tag.calm', 'home.tag.fallas'],
  },
  {
    id: 'atardecer',
    titleKey: 'home.route.sunset',
    image: '/images/home/hero-aventura.jpg',
    distance: '4 km',
    duration: '1 h 15',
    stopsCount: 8,
    tags: ['home.tag.nature', 'home.tag.sunset'],
  },
]
