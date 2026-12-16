// Modo educativo: tipos de lo que devuelve el backend (/classes y /educativo).

export type Course =
  | '1º Primaria' | '2º Primaria' | '3º Primaria' | '4º Primaria' | '5º Primaria' | '6º Primaria'
  | '1º ESO' | '2º ESO' | '3º ESO' | '4º ESO'
  | '1º Bachillerato' | '2º Bachillerato'

export type Level = 'basico' | 'medio' | 'avanzado'
export type QuestionType = 'multiple' | 'true_false'

export interface ClassSummary {
  code: string
  name: string
  students: number
  course: Course | null
  level: Level | null
  routeId: number | null
  routeName: string | null
}

export interface DashboardClass {
  code: string
  name: string
  course: string | null
  students: number
  finished: number
  average: number | null
}

export interface Dashboard {
  classes: number
  students: number
  finished: number
  average: number | null
  perClass: DashboardClass[]
}

export interface ClassStudent {
  id: number
  firstName: string
  lastName: string
  email: string
  finished: boolean
  grade: number | null
  correct: number | null
  total: number | null
}

export interface BulkResult {
  added: { id: number; firstName: string; lastName: string; email: string }[]
  skipped: { line: string; reason: string }[]
}

export interface QuestionResult {
  questionId: number
  prompt: string
  accuracy: number
  needsReview: boolean
}

export interface ClassResults {
  class: ClassSummary
  students: number
  finished: number
  average: number | null
  accuracy: number | null
  averageMinutes: number | null
  distribution: { label: string; count: number }[]
  perQuestion: QuestionResult[]
}

export interface TestQuestion {
  id: number
  type: QuestionType
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string | null
  own: boolean
  shared: boolean | null
  selected: boolean
  position: number | null
}

export interface TestConfig {
  /** Nivel de las preguntas predefinidas que se ofrecen. */
  level: Level | null
  /** Nivel que corresponde al curso de la clase. */
  suggestedLevel: Level | null
  course: string | null
  published: boolean
  configured: boolean
  questions: TestQuestion[]
}

export interface NewQuestion {
  type: QuestionType
  prompt: string
  options?: string[]
  correctIndex?: number
  correct?: boolean
  explanation?: string
  saveToBank: boolean
}

export interface StudentQuestion {
  id: number
  type: QuestionType
  prompt: string
  options: string[]
}

export interface StudentReviewItem extends StudentQuestion {
  choice: number | null
  correctIndex: number
  correct: boolean
  explanation: string | null
}

export interface StudentResult {
  correct: number
  total: number
  grade: number
  durationSeconds: number | null
  finishedAt: string
  review: StudentReviewItem[]
}

export interface StudentTest {
  published: boolean
  className: string
  classCode: string
  routeName: string | null
  questions: StudentQuestion[]
  result: StudentResult | null
}

export interface AnswerCheck {
  correct: boolean
  correctIndex: number
  explanation: string | null
}
