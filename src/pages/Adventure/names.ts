import type { Language } from '../../types/language'
import type { TitleForm } from '../../services/adventure'

// Nombres de logros y premios en los tres idiomas. Los títulos cambian según cómo pide
// el jugador que se le nombre (ella / él / neutro); los marcos, fondos y melodías no.

type Forms = Record<TitleForm, string>
type Named = string | Forms

const ACHIEVEMENTS: Record<Language, Record<string, Named>> = {
  es: {
    explorador: { ella: 'Exploradora', el: 'Explorador', neutro: 'Exploración' },
    superveloz: 'Súperveloz',
    trotamundos: 'Trotamundos',
    'lectora-curiosa': { ella: 'Lectora curiosa', el: 'Lector curioso', neutro: 'Lectura curiosa' },
    cazador: { ella: 'Cazadora', el: 'Cazador', neutro: 'Caza' },
    botanico: { ella: 'Botánica', el: 'Botánico', neutro: 'Botánica' },
    leyenda: 'Leyenda',
    gymbro: 'Gymbro',
    racha: 'Racha de 7 días',
    madrugador: { ella: 'Madrugadora', el: 'Madrugador', neutro: 'Madrugón' },
  },
  va: {
    explorador: { ella: 'Exploradora', el: 'Explorador', neutro: 'Exploració' },
    superveloz: 'Supervelocitat',
    trotamundos: 'Rodamón',
    'lectora-curiosa': { ella: 'Lectora curiosa', el: 'Lector curiós', neutro: 'Lectura curiosa' },
    cazador: { ella: 'Caçadora', el: 'Caçador', neutro: 'Caça' },
    botanico: { ella: 'Botànica', el: 'Botànic', neutro: 'Botànica' },
    leyenda: 'Llegenda',
    gymbro: 'Gymbro',
    racha: 'Ratxa de 7 dies',
    madrugador: { ella: 'Matinera', el: 'Matiner', neutro: 'Matinada' },
  },
  en: {
    explorador: 'Explorer',
    superveloz: 'Supersonic',
    trotamundos: 'Globetrotter',
    'lectora-curiosa': 'Curious reader',
    cazador: 'Hunter',
    botanico: 'Botanist',
    leyenda: 'Legend',
    gymbro: 'Gymbro',
    racha: '7-day streak',
    madrugador: 'Early bird',
  },
}

const REWARDS: Record<Language, Record<string, Named>> = {
  es: {
    'exploradora-del-turia': { ella: 'Exploradora del Turia', el: 'Explorador del Turia', neutro: 'Espíritu del Turia' },
    'cazadora-de-plantas': { ella: 'Cazadora de plantas', el: 'Cazador de plantas', neutro: 'Rastro verde' },
    'leyenda-del-turia': 'Leyenda del Turia',
    'sabia-de-valencia': { ella: 'Sabia de València', el: 'Sabio de València', neutro: 'Saber de València' },
    'viento-veloz': 'Viento veloz',
    'hojas-de-palmera': 'Hojas de palmera',
    herbario: 'Herbario',
    'atardecer-en-la-albufera': 'Atardecer en la Albufera',
    'huerta-valenciana': 'Huerta valenciana',
    'paseo-por-el-turia': 'Paseo por el Turia',
    'amanecer-con-pajaros': 'Amanecer con pájaros',
  },
  va: {
    'exploradora-del-turia': { ella: 'Exploradora del Túria', el: 'Explorador del Túria', neutro: 'Esperit del Túria' },
    'cazadora-de-plantas': { ella: 'Caçadora de plantes', el: 'Caçador de plantes', neutro: 'Rastre verd' },
    'leyenda-del-turia': 'Llegenda del Túria',
    'sabia-de-valencia': { ella: 'Sàvia de València', el: 'Savi de València', neutro: 'Saber de València' },
    'viento-veloz': 'Vent veloç',
    'hojas-de-palmera': 'Fulles de palmera',
    herbario: 'Herbari',
    'atardecer-en-la-albufera': 'Posta de sol a l\'Albufera',
    'huerta-valenciana': 'Horta valenciana',
    'paseo-por-el-turia': 'Passeig pel Túria',
    'amanecer-con-pajaros': 'Alba amb ocells',
  },
  en: {
    'exploradora-del-turia': 'Turia Explorer',
    'cazadora-de-plantas': 'Plant Hunter',
    'leyenda-del-turia': 'Turia Legend',
    'sabia-de-valencia': 'València Sage',
    'viento-veloz': 'Swift wind',
    'hojas-de-palmera': 'Palm leaves',
    herbario: 'Herbarium',
    'atardecer-en-la-albufera': 'Albufera sunset',
    'huerta-valenciana': 'Valencian orchards',
    'paseo-por-el-turia': 'Stroll along the Turia',
    'amanecer-con-pajaros': 'Dawn with birds',
  },
}

function pick(named: Named | undefined, form: TitleForm, fallback: string): string {
  if (named === undefined) return fallback
  return typeof named === 'string' ? named : named[form]
}

export function achievementName(id: string, lang: Language, form: TitleForm): string {
  return pick(ACHIEVEMENTS[lang][id], form, id)
}

export function rewardName(id: string, lang: Language, form: TitleForm): string {
  return pick(REWARDS[lang][id], form, id)
}

/** Colores de cada logro (insignia y barra), los mismos que el diseño. */
export const ACHIEVEMENT_COLORS: Record<string, [string, string]> = {
  explorador: ['#2E7D4F', '#6CC08B'],
  superveloz: ['#D9822B', '#F2B66D'],
  trotamundos: ['#5B6BBF', '#98A4E0'],
  'lectora-curiosa': ['#1C8FA8', '#67BFD0'],
  cazador: ['#3F8A3A', '#8CCB6E'],
  botanico: ['#7A5BB5', '#B59BE0'],
  leyenda: ['#B8892B', '#EBC970'],
  gymbro: ['#C0473F', '#EE8C84'],
  racha: ['#D9572B', '#F59A6D'],
  madrugador: ['#C79A1E', '#F2D36B'],
}

/** Marcos del avatar: un degradado por premio. */
export const FRAME_STYLES: Record<string, string> = {
  'viento-veloz': 'conic-gradient(from 0deg, #F2B66D, #D9822B, #F7D9A8, #F2B66D)',
  'hojas-de-palmera': 'conic-gradient(from 0deg, #2E7D4F, #9BD08A, #2E7D4F, #6CC08B, #2E7D4F)',
  herbario: 'conic-gradient(from 0deg, #8A6A3B, #D9C08E, #8A6A3B)',
}

/** Fondos de la pantalla del modo aventura. */
export const BACKGROUND_STYLES: Record<string, string> = {
  'atardecer-en-la-albufera': 'linear-gradient(180deg, #F4A261 0%, #E76F51 35%, #6D597A 75%, #355070 100%)',
  'huerta-valenciana': 'linear-gradient(180deg, #A7D49B 0%, #5FA35A 45%, #3C6E3A 100%)',
}

/** Dónde se avanza cada logro o misión: el detalle ofrece ir directamente allí. */
export const ACTION_LINKS: Record<string, { to: string; label: 'adv.go.descubre' | 'adv.go.rutas' }> = {
  'lectora-curiosa': { to: '/descubre', label: 'adv.go.descubre' },
  'articulos-2': { to: '/descubre', label: 'adv.go.descubre' },
  explorador: { to: '/descubre', label: 'adv.go.descubre' },
  'zonas-2': { to: '/descubre', label: 'adv.go.descubre' },
  superveloz: { to: '/rutas', label: 'adv.go.rutas' },
  trotamundos: { to: '/rutas', label: 'adv.go.rutas' },
  gymbro: { to: '/rutas', label: 'adv.go.rutas' },
  madrugador: { to: '/rutas', label: 'adv.go.rutas' },
  'ruta-botanica': { to: '/rutas', label: 'adv.go.rutas' },
  'rutas-3': { to: '/rutas', label: 'adv.go.rutas' },
}
