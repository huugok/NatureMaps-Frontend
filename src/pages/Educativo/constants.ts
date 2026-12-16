import type { Course, Level, QuestionType } from '../../types/education'

// Los textos del modo educativo van en español (como el resto de la UI sin traducir: UT44).

export const COURSE_GROUPS: { name: string; courses: { label: string; value: Course }[] }[] = [
  { name: 'Primaria', courses: [1, 2, 3, 4, 5, 6].map((n) => ({ label: `${n}º`, value: `${n}º Primaria` as Course })) },
  { name: 'ESO', courses: [1, 2, 3, 4].map((n) => ({ label: `${n}º`, value: `${n}º ESO` as Course })) },
  { name: 'Bachillerato', courses: [1, 2].map((n) => ({ label: `${n}º`, value: `${n}º Bachillerato` as Course })) },
]

export const LEVEL_LABEL: Record<Level, string> = { basico: 'Básico', medio: 'Medio', avanzado: 'Avanzado' }

/** Mismo reparto que el backend: básico 1º–3º Primaria, medio 4º–6º Primaria y 1º–2º ESO, avanzado el resto. */
export function levelForCourse(course: Course): Level {
  const order = COURSE_GROUPS.flatMap((group) => group.courses.map((item) => item.value))
  const index = order.indexOf(course)
  if (index <= 2) return 'basico'
  if (index <= 7) return 'medio'
  return 'avanzado'
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  multiple: 'OPCIÓN MÚLTIPLE',
  true_false: 'VERDADERO / FALSO',
}

/** 7,5 en vez de 7.5, como se escribe en España. */
export function formatNumber(value: number | null, fallback = '—'): string {
  return value === null ? fallback : String(value).replace('.', ',')
}

/** Color de cada barra de la distribución de notas: rojo suave → ámbar → verdes. */
export const BAND_COLORS = ['#E5736B', '#F0A04B', '#F4C84A', '#C5DC4A', '#8CCB6E', '#4CB782', '#1F7A4D']
export const BAND_NAMES = ['Suspenso (≤4)', 'Suficiente (5)', 'Bien (6)', 'Notable (7–8)', 'Sobresaliente (9–10)']

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/** Código de 6 caracteres sin ambiguos (sin 0/O, 1/I/L), como el que genera el servidor. */
export function generateCode(): string {
  const values = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(values, (value) => CODE_ALPHABET[value % CODE_ALPHABET.length]).join('')
}

