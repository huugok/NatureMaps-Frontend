import { apiGet, apiSend } from './api'
import type { RouteLengthCategory, RoutePoint, RouteShape, RouteStop, RouteTheme } from './routes'

export interface PedagogicalStop {
  stopIndex: number
  name: string
  speciesId?: number | null
  task?: string
  required?: boolean
}

export type QuizQuestionType = 'multiple_choice' | 'true_false'

export interface QuizQuestion {
  id: string
  type: QuizQuestionType
  prompt: string
  options: string[]
  correctOptionIndex: number
  explanation?: string
}

export type StudentRouteStatus = 'not_started' | 'in_progress' | 'completed'

export interface SessionRouteSummary {
  id: number
  name: string
  theme: RouteTheme
  shape: RouteShape
  lengthCategory: RouteLengthCategory
  distanceMeters: number
  durationSeconds: number
  stopsCount: number
  description: string
  start: RoutePoint
  end: RoutePoint
  stops: RouteStop[]
}

export interface SessionQuizSummary {
  id: number
  title: string
  questionCount: number
  minCorrectAnswers: number
  submissionsCount: number
  updatedAt: string
}

export interface ClassQuizDetail extends SessionQuizSummary {
  classCode: string
  routeId: number | null
  questions: QuizQuestion[]
}

export interface ClassSessionSummary {
  id: number
  code: string
  name: string
  status: 'active' | 'archived'
  students: number
  activeRoute: SessionRouteSummary | null
  activeQuiz: SessionQuizSummary | null
  pedagogicalNotes: string | null
  pedagogicalStops: PedagogicalStop[] | null
  createdAt: string
  updatedAt: string
}

export interface ClassStudent {
  id: number
  firstName: string
  lastName: string
  email: string
}

export interface StudentResultRow {
  id: number
  firstName: string
  lastName: string
  fullName: string
  email: string
  routeStatus: StudentRouteStatus
  completedStopsCount: number
  totalStops: number
  quizSubmitted: boolean
  correctCount: number | null
  totalQuestions: number | null
  scoreTen: number | null
  passed: boolean | null
  submittedAt: string | null
}

export interface SpeciesDiscoveryMetric {
  name: string
  count: number
  percentage: number
}

export interface ClassResultsView {
  classCode: string
  className: string
  status: 'active' | 'archived'
  routeName: string | null
  totalStops: number
  quiz: {
    id: number
    title: string
    totalQuestions: number
    minCorrectAnswers: number
  } | null
  summary: {
    totalStudents: number
    participatingStudents: number
    participationRate: number
    completedRouteCount: number
    completedRouteRate: number
    averageRouteCompletionRate: number
    averageStopsReached: number
    submittedCount: number
    passedCount: number
    averageScoreTen: number | null
    averageCorrectCount: number | null
    speciesDiscoveredCount: number
    totalSpeciesCount: number
  }
  speciesDiscovery: SpeciesDiscoveryMetric[]
  students: StudentResultRow[]
}

export interface StudentQuizQuestionPublic {
  id: string
  type: QuizQuestionType
  prompt: string
  options: string[]
  correctOptionIndex?: number
  explanation?: string
}

export interface StudentSubmissionView {
  quizId: number
  answers: number[]
  correctCount: number
  totalQuestions: number
  minCorrectAnswers: number
  scoreTen: number
  passed: boolean
  submittedAt: string
}

export interface StudentClassSummaryView {
  classCode: string
  className: string
  routeName: string | null
  totalStops: number
  summary: ClassResultsView['summary']
  speciesDiscovery: SpeciesDiscoveryMetric[]
}

export interface StudentSessionView {
  student: {
    id: number
    firstName: string
    lastName: string
    fullName: string
    email: string
  }
  classSession: {
    code: string
    name: string
    status: 'active' | 'archived'
    pedagogicalNotes: string | null
    pedagogicalStops: PedagogicalStop[] | null
  }
  activeRoute: SessionRouteSummary | null
  progress: {
    routeStatus: StudentRouteStatus
    completedStops: string[]
    totalStops: number
  }
  quiz: {
    id: number
    title: string
    minCorrectAnswers: number
    questions: StudentQuizQuestionPublic[]
  } | null
  submission: StudentSubmissionView | null
}

const ACTIVE_CLASS_STORAGE_KEY = 'naturemaps:teacher:activeClass'

export function readSelectedClassCode(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CLASS_STORAGE_KEY)
  } catch {
    return null
  }
}

export function storeSelectedClassCode(code: string | null): void {
  try {
    if (code) localStorage.setItem(ACTIVE_CLASS_STORAGE_KEY, code)
    else localStorage.removeItem(ACTIVE_CLASS_STORAGE_KEY)
  } catch {
    /* almacenamiento no disponible */
  }
}

export function fetchTeacherSessions(signal?: AbortSignal): Promise<ClassSessionSummary[]> {
  return apiGet<ClassSessionSummary[]>('/classes', signal)
}

export async function createTeacherSession(input: {
  name: string
  code?: string
  activeRouteId?: number | null
  pedagogicalNotes?: string | null
}): Promise<ClassSessionSummary> {
  const created = await apiSend<ClassSessionSummary>('POST', '/classes', input)
  if (!created) throw new Error('No se pudo crear la sesión de clase')
  return created
}

export function fetchTeacherSession(code: string, signal?: AbortSignal): Promise<ClassSessionSummary> {
  return apiGet<ClassSessionSummary>(`/classes/${encodeURIComponent(code)}`, signal)
}

export async function updateTeacherSession(
  code: string,
  patch: {
    name?: string
    status?: 'active' | 'archived'
    activeRouteId?: number | null
    pedagogicalNotes?: string | null
    pedagogicalStops?: PedagogicalStop[] | null
  },
): Promise<ClassSessionSummary> {
  const updated = await apiSend<ClassSessionSummary>('PATCH', `/classes/${encodeURIComponent(code)}`, patch)
  if (!updated) throw new Error('No se pudo actualizar la sesión de clase')
  return updated
}

export function fetchClassStudents(code: string, signal?: AbortSignal): Promise<ClassStudent[]> {
  return apiGet<ClassStudent[]>(`/classes/${encodeURIComponent(code)}/students`, signal)
}

export async function addClassStudent(
  code: string,
  student: { firstName: string; lastName: string; email: string },
): Promise<ClassStudent> {
  const created = await apiSend<ClassStudent>('POST', `/classes/${encodeURIComponent(code)}/students`, student)
  if (!created) throw new Error('No se pudo añadir el alumno')
  return created
}

export async function removeClassStudent(code: string, studentId: number): Promise<void> {
  await apiSend<null>('DELETE', `/classes/${encodeURIComponent(code)}/students/${studentId}`)
}

export function fetchClassQuiz(code: string, signal?: AbortSignal): Promise<ClassQuizDetail | null> {
  return apiGet<ClassQuizDetail | null>(`/classes/${encodeURIComponent(code)}/quiz`, signal)
}

export async function saveClassQuiz(
  code: string,
  payload: {
    title: string
    minCorrectAnswers: number
    questions: QuizQuestion[]
    replace?: boolean
  },
): Promise<ClassQuizDetail> {
  const saved = await apiSend<ClassQuizDetail>('PUT', `/classes/${encodeURIComponent(code)}/quiz`, payload)
  if (!saved) throw new Error('No se pudo guardar el cuestionario')
  return saved
}

export function fetchClassResults(code: string, signal?: AbortSignal): Promise<ClassResultsView> {
  return apiGet<ClassResultsView>(`/classes/${encodeURIComponent(code)}/results`, signal)
}

export function fetchStudentSession(signal?: AbortSignal): Promise<StudentSessionView> {
  return apiGet<StudentSessionView>('/student/session', signal)
}

export function fetchStudentSummary(signal?: AbortSignal): Promise<StudentClassSummaryView> {
  return apiGet<StudentClassSummaryView>('/student/summary', signal)
}

export async function updateStudentProgress(
  completedStops: string[],
  routeStatus: StudentRouteStatus,
): Promise<StudentSessionView['progress']> {
  const updated = await apiSend<StudentSessionView['progress']>('PATCH', '/student/progress', {
    completedStops,
    routeStatus,
  })
  if (!updated) throw new Error('No se pudo actualizar el progreso')
  return updated
}

export async function submitStudentQuiz(answers: number[]): Promise<StudentSubmissionView> {
  const result = await apiSend<StudentSubmissionView>('POST', '/student/quiz/submit', { answers })
  if (!result) throw new Error('No se pudo enviar el cuestionario')
  return result
}
