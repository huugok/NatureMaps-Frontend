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
    'lectora-curiosa': { ella: 'Lectora curiosa', el: 'Lector curioso', neutro: 'Lectura curiosa' },
    cazador: { ella: 'Cazadora', el: 'Cazador', neutro: 'Caza' },
    botanico: { ella: 'Botánica', el: 'Botánico', neutro: 'Botánica' },
    leyenda: 'Leyenda',
    racha: 'Racha de 7 días',
    madrugador: { ella: 'Madrugadora', el: 'Madrugador', neutro: 'Madrugón' },
    semilla: 'Semilla',
    plantula: 'Plántula',
    arbusto: 'Arbusto',
    'arbol-joven': 'Árbol joven',
    secuoya: 'Secuoya',
  },
  va: {
    explorador: { ella: 'Exploradora', el: 'Explorador', neutro: 'Exploració' },
    superveloz: 'Supervelocitat',
    'lectora-curiosa': { ella: 'Lectora curiosa', el: 'Lector curiós', neutro: 'Lectura curiosa' },
    cazador: { ella: 'Caçadora', el: 'Caçador', neutro: 'Caça' },
    botanico: { ella: 'Botànica', el: 'Botànic', neutro: 'Botànica' },
    leyenda: 'Llegenda',
    racha: 'Ratxa de 7 dies',
    madrugador: { ella: 'Matinera', el: 'Matiner', neutro: 'Matinada' },
    semilla: 'Llavor',
    plantula: 'Plançó',
    arbusto: 'Arbust',
    'arbol-joven': 'Arbre jove',
    secuoya: 'Sequoia',
  },
  en: {
    explorador: 'Explorer',
    superveloz: 'Supersonic',
    'lectora-curiosa': 'Curious reader',
    cazador: 'Hunter',
    botanico: 'Botanist',
    leyenda: 'Legend',
    racha: '7-day streak',
    madrugador: 'Early bird',
    semilla: 'Seed',
    plantula: 'Seedling',
    arbusto: 'Shrub',
    'arbol-joven': 'Young tree',
    secuoya: 'Sequoia',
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
    'brote-verde': 'Brote verde',
    'raiz-firme': 'Raíz firme',
    'corona-de-secuoya': 'Corona de secuoya',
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
    'brote-verde': 'Brot verd',
    'raiz-firme': 'Arrel ferma',
    'corona-de-secuoya': 'Corona de sequoia',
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
    'brote-verde': 'Green sprout',
    'raiz-firme': 'Deep roots',
    'corona-de-secuoya': 'Sequoia crown',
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

const BASE_TITLE: Record<Language, Forms> = {
  es: { ella: 'Aventurera', el: 'Aventurero', neutro: 'Aventura' },
  va: { ella: 'Aventurera', el: 'Aventurer', neutro: 'Aventura' },
  en: { ella: 'Adventurer', el: 'Adventurer', neutro: 'Adventurer' },
}

/** Título de partida: el que se ve mientras no se aplique ningún premio de título. */
export function baseTitle(lang: Language, form: TitleForm): string {
  return BASE_TITLE[lang][form]
}


// Frases del juego que hablan de la jugadora en femenino, masculino o neutro según cómo
// pidió que se le nombre. En inglés no hay género y se usa la misma frase.
const FORM_TEXT = {
  profile: {
    es: { ella: 'Tu perfil de jugadora', el: 'Tu perfil de jugador', neutro: 'Tu perfil de juego' },
    va: { ella: 'El teu perfil de jugadora', el: 'El teu perfil de jugador', neutro: 'El teu perfil de joc' },
    en: 'Your player profile',
  },
  aventurero: {
    es: { ella: 'Aventurera', el: 'Aventurero', neutro: 'Aventura' },
    va: { ella: 'Aventurera', el: 'Aventurer', neutro: 'Aventura' },
    en: 'Adventurer',
  },
  nudgeAventurero: {
    es: { ella: 'Misión de aventurera', el: 'Misión de aventurero', neutro: 'Misión de aventura' },
    va: { ella: "Missió d'aventurera", el: "Missió d'aventurer", neutro: "Missió d'aventura" },
    en: 'Adventurer mission',
  },
  subtitle: {
    es: {
      ella: 'Con estos datos guardamos tus logros y te unimos a jugadoras de tu zona',
      el: 'Con estos datos guardamos tus logros y te unimos a jugadores de tu zona',
      neutro: 'Con estos datos guardamos tus logros y te unimos a gente de tu zona que juega',
    },
    va: {
      ella: "Amb aquestes dades guardem els teus assoliments i t'unim a jugadores de la teua zona",
      el: "Amb aquestes dades guardem els teus assoliments i t'unim a jugadors de la teua zona",
      neutro: "Amb aquestes dades guardem els teus assoliments i t'unim a gent de la teua zona que juga",
    },
    en: 'With this data we save your achievements and match you with players in your area',
  },
  guide2: {
    es: {
      ella: 'Misiones: las diarias cambian cada día, las semanales duran hasta el domingo y las de aventurera no caducan. Al completarlas, recoge su experiencia para subir de nivel.',
      el: 'Misiones: las diarias cambian cada día, las semanales duran hasta el domingo y las de aventurero no caducan. Al completarlas, recoge su experiencia para subir de nivel.',
      neutro: 'Misiones: las diarias cambian cada día, las semanales duran hasta el domingo y las de aventura no caducan. Al completarlas, recoge su experiencia para subir de nivel.',
    },
    va: {
      ella: "Missions: les diàries canvien cada dia, les setmanals duren fins al diumenge i les d'aventurera no caduquen. Quan les completes, arreplega la seua experiència per a pujar de nivell.",
      el: "Missions: les diàries canvien cada dia, les setmanals duren fins al diumenge i les d'aventurer no caduquen. Quan les completes, arreplega la seua experiència per a pujar de nivell.",
      neutro: "Missions: les diàries canvien cada dia, les setmanals duren fins al diumenge i les d'aventura no caduquen. Quan les completes, arreplega la seua experiència per a pujar de nivell.",
    },
    en: 'Missions: daily ones change every day, weekly ones last until Sunday and adventurer ones never expire. Complete them to collect experience and level up.',
  },
} satisfies Record<string, Record<Language, Forms | string>>

export type FormTextKey = keyof typeof FORM_TEXT

/** Frase del juego en el género con el que la jugadora pidió que se le nombre. */
export function formText(key: FormTextKey, lang: Language, form: TitleForm): string {
  const entry: Forms | string = FORM_TEXT[key][lang]
  return typeof entry === 'string' ? entry : entry[form]
}

/** Colores de cada logro (insignia y barra), los mismos que el diseño. */
export const ACHIEVEMENT_COLORS: Record<string, [string, string]> = {
  explorador: ['#2E7D4F', '#6CC08B'],
  superveloz: ['#D9822B', '#F2B66D'],
  'lectora-curiosa': ['#1C8FA8', '#67BFD0'],
  cazador: ['#3F8A3A', '#8CCB6E'],
  botanico: ['#7A5BB5', '#B59BE0'],
  leyenda: ['#B8892B', '#EBC970'],
  racha: ['#D9572B', '#F59A6D'],
  madrugador: ['#C79A1E', '#F2D36B'],
  semilla: ['#8A6A3B', '#D9C08E'],
  plantula: ['#6FA83A', '#B5DE8A'],
  arbusto: ['#2E7D4F', '#6CC08B'],
  'arbol-joven': ['#5B6BBF', '#98A4E0'],
  secuoya: ['#C0473F', '#EE8C84'],
}

/** Marcos del avatar: un degradado por premio. */
export const FRAME_STYLES: Record<string, string> = {
  'viento-veloz': 'conic-gradient(from 0deg, #F2B66D, #D9822B, #F7D9A8, #F2B66D)',
  'hojas-de-palmera': 'conic-gradient(from 0deg, #2E7D4F, #9BD08A, #2E7D4F, #6CC08B, #2E7D4F)',
  herbario: 'conic-gradient(from 0deg, #8A6A3B, #D9C08E, #8A6A3B)',
  'corona-de-secuoya': 'conic-gradient(from 0deg, #7A2E1F, #C0473F, #EE8C84, #7A2E1F, #3C6E3A, #7A2E1F)',
}

/** Fondos de la pantalla del modo aventura. */
export const BACKGROUND_STYLES: Record<string, string> = {
  'atardecer-en-la-albufera': 'linear-gradient(180deg, #FFE3B8 0%, #F9CBA7 40%, #EDB9C6 72%, #CFC8EE 100%)',
  'huerta-valenciana': 'linear-gradient(180deg, #FBF1D2 0%, #EFD9A4 35%, #D2AD79 70%, #B58A5E 100%)',
}

/**
 * Estado de navegación al ir desde una misión o un logro a otra sección. Rutas es una
 * pestaña sin flecha de volver: con este estado la muestra para regresar a Misiones o Logros.
 */
export const FROM_ADVENTURE = { fromAdventure: true }

/** Dónde se avanza cada logro o misión: el detalle ofrece ir directamente allí. */
export const ACTION_LINKS: Record<string, { to: string; label: 'adv.go.descubre' | 'adv.go.rutas' | 'adv.go.cazar' }> = {
  'caza-5': { to: '/escanear', label: 'adv.go.cazar' },
  'caza-20': { to: '/escanear', label: 'adv.go.cazar' },
  'planta-nueva': { to: '/escanear', label: 'adv.go.cazar' },
  cazador: { to: '/escanear', label: 'adv.go.cazar' },
  botanico: { to: '/escanear', label: 'adv.go.cazar' },
  leyenda: { to: '/escanear', label: 'adv.go.cazar' },
  'lectora-curiosa': { to: '/descubre', label: 'adv.go.descubre' },
  'articulos-2': { to: '/descubre', label: 'adv.go.descubre' },
  explorador: { to: '/descubre', label: 'adv.go.descubre' },
  'zonas-2': { to: '/descubre', label: 'adv.go.descubre' },
  superveloz: { to: '/rutas', label: 'adv.go.rutas' },
  semilla: { to: '/rutas', label: 'adv.go.rutas' },
  plantula: { to: '/rutas', label: 'adv.go.rutas' },
  arbusto: { to: '/rutas', label: 'adv.go.rutas' },
  'arbol-joven': { to: '/rutas', label: 'adv.go.rutas' },
  secuoya: { to: '/rutas', label: 'adv.go.rutas' },
  madrugador: { to: '/rutas', label: 'adv.go.rutas' },
  'ruta-botanica': { to: '/rutas', label: 'adv.go.rutas' },
  'rutas-3': { to: '/rutas', label: 'adv.go.rutas' },
}
