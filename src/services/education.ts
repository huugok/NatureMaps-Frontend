import type {
  AnswerCheck, BulkResult, ClassResults, ClassStudent, ClassSummary, Dashboard, NewQuestion,
  Level, StudentResult, StudentTest, TestConfig, TestQuestion,
} from '../types/education'
import { API_URL } from './api'

// Modo educativo contra el backend: panel del profesor (/classes) y test del alumno (/educativo).
// Usa la misma cookie de sesión httpOnly que el login (`credentials: 'include'`).

/** Error de la API con su estado HTTP y el mensaje que da el servidor (ya en español). */
export class EducationError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'EducationError'
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: init.body === undefined ? init.headers : { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new EducationError(0, 'Sin conexión con el servidor')
  }
  if (!res.ok) {
    let message = `${init.method ?? 'GET'} ${path} → ${res.status}`
    try {
      const data = (await res.json()) as { error?: unknown }
      if (typeof data.error === 'string') message = data.error
    } catch {
      /* respuesta sin JSON */
    }
    throw new EducationError(res.status, message)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })
const code = (value: string) => encodeURIComponent(value)

// --- Profesor ---------------------------------------------------------------------------

export const fetchDashboard = () => request<Dashboard>('/classes/dashboard')
export const fetchClasses = () => request<ClassSummary[]>('/classes')

export const createClass = (body: { name: string; course: string; routeId: number | null; code?: string }) =>
  request<ClassSummary>('/classes', json('POST', body))

export const updateClass = (classCode: string, body: { name?: string; course?: string; routeId?: number | null; code?: string; regenerateCode?: boolean }) =>
  request<ClassSummary>(`/classes/${code(classCode)}`, json('PATCH', body))

export const fetchClassResults = (classCode: string) => request<ClassResults>(`/classes/${code(classCode)}/results`)
export const fetchClassStudents = (classCode: string) => request<ClassStudent[]>(`/classes/${code(classCode)}/students`)

export const addStudent = (classCode: string, body: { firstName: string; lastName: string; email: string }) =>
  request<ClassStudent>(`/classes/${code(classCode)}/students`, json('POST', body))

export const addStudentsFromList = (classCode: string, text: string) =>
  request<BulkResult>(`/classes/${code(classCode)}/students/bulk`, json('POST', { text }))

export const removeStudent = (classCode: string, id: number) =>
  request<void>(`/classes/${code(classCode)}/students/${id}`, { method: 'DELETE' })

export const fetchTestConfig = (classCode: string, level?: Level) =>
  request<TestConfig>(`/classes/${code(classCode)}/test${level ? `?level=${level}` : ''}`)

export const saveTest = (classCode: string, questionIds: number[], publish: boolean, level?: Level) =>
  request<TestConfig>(`/classes/${code(classCode)}/test`, json('PUT', { questionIds, publish, level }))

export const createQuestion = (classCode: string, body: NewQuestion) =>
  request<TestQuestion>(`/classes/${code(classCode)}/questions`, json('POST', body))

// --- Alumno -----------------------------------------------------------------------------

export const fetchStudentTest = () => request<StudentTest>('/educativo/test')

export const checkAnswer = (questionId: number, choice: number) =>
  request<AnswerCheck>('/educativo/test/check', json('POST', { questionId, choice }))

export const submitTest = (answers: { questionId: number; choice: number }[], durationSeconds: number) =>
  request<StudentResult>('/educativo/test/submit', json('POST', { answers, durationSeconds }))
