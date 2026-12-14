import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as educationService from '../../services/education'
import * as routesService from '../../services/routes'
import { renderWithProviders, TEST_TEACHER } from '../../test/renderWithProviders'
import type { StudentUser } from '../../types/auth'
import { RequireTeacher } from '../Auth'
import { StudentSessionPage } from '../StudentSession'
import {
  TeacherPanelPage,
  TeacherQuizEditorPage,
  TeacherResultsPage,
  TeacherRoutePickerPage,
  TeacherStudentPreviewPage,
} from './index'

const TURIA_STOPS: routesService.RouteStop[] = [
  { kind: 'planta', id: 1, name: 'Citrus × aurantium (Naranjo amargo)', latitude: 39.475, longitude: -0.377, speciesId: null },
  { kind: 'planta', id: 2, name: 'Ficus macrophylla', latitude: 39.474, longitude: -0.373, speciesId: null },
  { kind: 'planta', id: 3, name: 'Jacaranda mimosifolia', latitude: 39.473, longitude: -0.37, speciesId: null },
  { kind: 'planta', id: 4, name: 'Chorisia speciosa', latitude: 39.471, longitude: -0.367, speciesId: null },
  { kind: 'planta', id: 5, name: 'Phoenix canariensis', latitude: 39.469, longitude: -0.365, speciesId: null },
  { kind: 'planta', id: 6, name: 'Pinus halepensis', latitude: 39.466, longitude: -0.363, speciesId: null },
  { kind: 'planta', id: 7, name: 'Olea europaea', latitude: 39.464, longitude: -0.36, speciesId: null },
  { kind: 'planta', id: 8, name: 'Ceratonia siliqua', latitude: 39.462, longitude: -0.358, speciesId: null },
]

const SAMPLE_SESSION: educationService.ClassSessionSummary = {
  id: 1,
  code: 'VLC2026',
  name: '4ºB - IES Lluís Vives',
  status: 'active',
  students: 5,
  activeRoute: {
    id: 10,
    name: 'Jardín de las Hespérides',
    theme: 'botanica',
    shape: 'circular',
    lengthCategory: 'corta',
    distanceMeters: 2100,
    durationSeconds: 1800,
    stopsCount: 6,
    description: 'Recorrido botánico escolar por el Jardín de las Hespérides.',
    start: { latitude: 39.4765, longitude: -0.3868 },
    end: { latitude: 39.4766, longitude: -0.3871 },
    stops: TURIA_STOPS.slice(0, 6),
  },
  activeQuiz: null,
  pedagogicalNotes: 'Ciencias Naturales — Tema 4',
  pedagogicalStops: null,
  createdAt: '2026-12-14T10:00:00.000Z',
  updatedAt: '2026-12-14T10:00:00.000Z',
}

const TURIA_SUMMARY: routesService.RouteSummary = {
  id: 20,
  name: 'Ruta botánica Jardín del Turia',
  theme: 'botanica',
  shape: 'lineal',
  lengthCategory: 'media',
  distanceMeters: 3200,
  durationSeconds: 2700,
  start: { latitude: 39.475, longitude: -0.377 },
  description: 'Itinerario pedagógico de 3,2 km con 8 paradas botánicas.',
  stopsCount: 8,
  userId: 1,
  origin: 'Predeterminado',
}

const SAMPLE_RESULTS: educationService.ClassResultsView = {
  classCode: 'VLC2026',
  className: '4ºB - IES Lluís Vives',
  status: 'active',
  routeName: 'Ruta botánica Jardín del Turia',
  totalStops: 8,
  quiz: {
    id: 5,
    title: 'Cuestionario de 4ºB - Ruta del Turia',
    totalQuestions: 5,
    minCorrectAnswers: 3,
  },
  summary: {
    totalStudents: 2,
    participatingStudents: 2,
    participationRate: 100,
    completedRouteCount: 1,
    completedRouteRate: 50,
    averageRouteCompletionRate: 75,
    averageStopsReached: 6,
    submittedCount: 2,
    passedCount: 1,
    averageScoreTen: 7.0,
    averageCorrectCount: 3.5,
    speciesDiscoveredCount: 2,
    totalSpeciesCount: 2,
  },
  speciesDiscovery: [
    { name: 'Jacaranda mimosifolia', count: 2, percentage: 100 },
    { name: 'Citrus × aurantium (Naranjo amargo)', count: 1, percentage: 50 },
  ],
  students: [
    {
      id: 1,
      firstName: 'Lucía',
      lastName: 'García Pérez',
      fullName: 'Lucía García Pérez',
      email: 'lucia@alumnos.es',
      routeStatus: 'completed',
      completedStopsCount: 8,
      totalStops: 8,
      quizSubmitted: true,
      correctCount: 5,
      totalQuestions: 5,
      scoreTen: 10,
      passed: true,
      submittedAt: '2026-12-14T11:00:00.000Z',
    },
    {
      id: 2,
      firstName: 'Marc',
      lastName: 'Ferrer Soler',
      fullName: 'Marc Ferrer Soler',
      email: 'marc@alumnos.es',
      routeStatus: 'in_progress',
      completedStopsCount: 4,
      totalStops: 8,
      quizSubmitted: true,
      correctCount: 2,
      totalQuestions: 5,
      scoreTen: 4,
      passed: false,
      submittedAt: '2026-12-14T11:10:00.000Z',
    },
  ],
}

const STUDENT_USER: StudentUser = {
  kind: 'student',
  id: 1,
  name: 'Lucía García Pérez',
  firstName: 'Lucía',
  lastName: 'García Pérez',
  email: 'lucia@alumnos.es',
  role: 'alumno',
  classCode: 'VLC2026',
  className: '4ºB - IES Lluís Vives',
}

function renderTeacherApp(route = '/profesor') {
  return renderWithProviders(
    <Routes>
      <Route element={<RequireTeacher />}>
        <Route path="/profesor" element={<TeacherPanelPage />} />
        <Route path="/profesor/rutas" element={<TeacherRoutePickerPage />} />
        <Route path="/profesor/test" element={<TeacherQuizEditorPage />} />
        <Route path="/profesor/resultados" element={<TeacherResultsPage />} />
        <Route path="/profesor/vista-alumno" element={<TeacherStudentPreviewPage />} />
      </Route>
      <Route path="/inicio" element={<p>Inicio personal</p>} />
      <Route path="/" element={<p>Raíz</p>} />
    </Routes>,
    { route, user: TEST_TEACHER },
  )
}

describe('Panel del Profesor y Modo Educativo (PA 4254–4257)', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('PA 4254 & PA 4255: muestra el badge Docente: @edu.gva.es, la sesión activa y permite asignar Ruta botánica Jardín del Turia', async () => {
    const fetchSessions = vi.spyOn(educationService, 'fetchTeacherSessions').mockResolvedValue([SAMPLE_SESSION])
    vi.spyOn(educationService, 'fetchTeacherSession').mockResolvedValue(SAMPLE_SESSION)
    vi.spyOn(routesService, 'fetchRouteList').mockResolvedValue([TURIA_SUMMARY])
    vi.spyOn(routesService, 'fetchRouteDetail').mockResolvedValue({
      ...TURIA_SUMMARY,
      stops: TURIA_STOPS,
      path: TURIA_STOPS.map((s) => ({ latitude: s.latitude, longitude: s.longitude })),
    })
    const updateSession = vi.spyOn(educationService, 'updateTeacherSession').mockResolvedValue({
      ...SAMPLE_SESSION,
      activeRoute: {
        ...TURIA_SUMMARY,
        end: { latitude: 39.462, longitude: -0.358 },
        stops: TURIA_STOPS,
      },
    })

    renderTeacherApp('/profesor')

    expect(await screen.findByTestId('teacher-domain-badge')).toHaveTextContent('Docente: @edu.gva.es')
    expect(screen.getByText('4ºB - IES Lluís Vives')).toBeInTheDocument()
    expect(screen.getByText('Jardín de las Hespérides')).toBeInTheDocument()

    // Abrir selector de rutas educativas (+ Nueva Ruta Educativa)
    fireEvent.click(screen.getByRole('link', { name: /\+ nueva ruta educativa/i }))
    expect(await screen.findByRole('heading', { name: /configurar ruta educativa/i })).toBeInTheDocument()

    const searchInput = screen.getByPlaceholderText(/buscar ruta botánica/i)
    fireEvent.change(searchInput, { target: { value: 'Turia' } })
    expect(await screen.findByText('Ruta botánica Jardín del Turia')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^seleccionar$/i }))
    expect(await screen.findAllByText('Citrus × aurantium (Naranjo amargo)')).not.toHaveLength(0)

    fetchSessions.mockResolvedValueOnce([{
      ...SAMPLE_SESSION,
      activeRoute: {
        ...TURIA_SUMMARY,
        end: { latitude: 39.462, longitude: -0.358 },
        stops: TURIA_STOPS,
      },
    }])

    fireEvent.click(screen.getByRole('button', { name: /confirmar y asignar ruta/i }))
    await waitFor(() => expect(updateSession).toHaveBeenCalledWith('VLC2026', expect.objectContaining({ activeRouteId: 20 })))
    expect(await screen.findByRole('heading', { name: /panel del profesor/i })).toBeInTheDocument()
    expect(await screen.findByText('Ruta botánica Jardín del Turia')).toBeInTheDocument()
  })

  it('PA 4256: crea un cuestionario con título, pregunta de opción múltiple, mínimo de aciertos y actualiza el panel', async () => {
    const withTuria: educationService.ClassSessionSummary = {
      ...SAMPLE_SESSION,
      activeRoute: {
        ...TURIA_SUMMARY,
        end: { latitude: 39.462, longitude: -0.358 },
        stops: TURIA_STOPS,
      },
    }
    const fetchSessions = vi.spyOn(educationService, 'fetchTeacherSessions').mockResolvedValue([withTuria])
    vi.spyOn(educationService, 'fetchTeacherSession').mockResolvedValue(withTuria)
    vi.spyOn(educationService, 'fetchClassQuiz').mockResolvedValue(null)
    const saveQuiz = vi.spyOn(educationService, 'saveClassQuiz').mockResolvedValue({
      id: 99,
      classCode: 'VLC2026',
      routeId: 20,
      title: 'Cuestionario de 4ºB - Ruta del Turia',
      questionCount: 1,
      minCorrectAnswers: 1,
      submissionsCount: 0,
      questions: [{
        id: 'q1',
        type: 'multiple_choice',
        prompt: '¿Cuál es el nombre científico del naranjo amargo?',
        options: ['Citrus × aurantium', 'Ficus microcarpa', 'Olea europaea'],
        correctOptionIndex: 0,
      }],
      updatedAt: '2026-12-14T12:00:00.000Z',
    })

    renderTeacherApp('/profesor')
    fireEvent.click(await screen.findByRole('link', { name: /\+ crear\/asignar cuestionario/i }))

    expect(await screen.findByRole('heading', { name: /crear test final/i })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/título del cuestionario/i), {
      target: { value: 'Cuestionario de 4ºB - Ruta del Turia' },
    })
    fireEvent.change(screen.getByLabelText(/enunciado de la pregunta/i), {
      target: { value: '¿Cuál es el nombre científico del naranjo amargo?' },
    })
    fireEvent.change(screen.getByLabelText('Opción A'), { target: { value: 'Citrus × aurantium' } })
    fireEvent.change(screen.getByLabelText('Opción B'), { target: { value: 'Ficus microcarpa' } })
    fireEvent.change(screen.getByLabelText('Opción C'), { target: { value: 'Olea europaea' } })

    fetchSessions.mockResolvedValueOnce([{
      ...withTuria,
      activeQuiz: {
        id: 99,
        title: 'Cuestionario de 4ºB - Ruta del Turia',
        questionCount: 1,
        minCorrectAnswers: 1,
        submissionsCount: 0,
        updatedAt: '2026-12-14T12:00:00.000Z',
      },
    }])

    fireEvent.click(screen.getByRole('button', { name: /asignar a la sesión de clase/i }))
    await waitFor(() => expect(saveQuiz).toHaveBeenCalledWith('VLC2026', expect.objectContaining({
      title: 'Cuestionario de 4ºB - Ruta del Turia',
      minCorrectAnswers: 1,
    })))

    expect(await screen.findByText('Cuestionario de 4ºB - Ruta del Turia')).toBeInTheDocument()
    expect(screen.getByText('1 pregunta')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^editar$/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ver resultados/i })).toBeInTheDocument()
  })

  it('PA 4257: muestra calificaciones de alumnos, resumen de clase y crea nueva sesión sin borrar el histórico', async () => {
    const withQuiz: educationService.ClassSessionSummary = {
      ...SAMPLE_SESSION,
      activeQuiz: {
        id: 5,
        title: 'Cuestionario de 4ºB - Ruta del Turia',
        questionCount: 5,
        minCorrectAnswers: 3,
        submissionsCount: 2,
        updatedAt: '2026-12-14T12:00:00.000Z',
      },
    }
    vi.spyOn(educationService, 'fetchTeacherSessions').mockResolvedValue([withQuiz])
    vi.spyOn(educationService, 'fetchClassResults').mockResolvedValue(SAMPLE_RESULTS)
    const createSession = vi.spyOn(educationService, 'createTeacherSession').mockResolvedValue({
      ...SAMPLE_SESSION,
      id: 2,
      code: 'IES3A26',
      name: '3ºA - IES Lluís Vives',
      students: 0,
      activeRoute: null,
      activeQuiz: null,
    })

    renderTeacherApp('/profesor')
    fireEvent.click(await screen.findByRole('link', { name: /ver resultados/i }))

    expect(await screen.findByRole('heading', { name: /resumen de la clase/i })).toBeInTheDocument()
    expect(screen.getByText('Lucía García Pérez')).toBeInTheDocument()
    expect(screen.getByText('Marc Ferrer Soler')).toBeInTheDocument()
    expect(screen.getByText('10/10')).toBeInTheDocument()
    expect(screen.getByText('4/10')).toBeInTheDocument()
    expect(screen.getByText('Completada')).toBeInTheDocument()

    // Volver al panel y crear «Nueva sesión de clase» sin alterar el histórico
    fireEvent.click(screen.getByRole('link', { name: /volver al panel del profesor/i }))
    expect(await screen.findByRole('heading', { name: /panel del profesor/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /nueva sesión de clase/i }))
    fireEvent.change(screen.getByLabelText(/nombre del grupo escolar/i), { target: { value: '3ºA - IES Lluís Vives' } })
    fireEvent.click(screen.getByRole('button', { name: /^crear sesión$/i }))

    await waitFor(() => expect(createSession).toHaveBeenCalledWith({ name: '3ºA - IES Lluís Vives' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/se mantienen intactas en el histórico/i)
    // Ambas sesiones siguen disponibles en el selector
    expect(screen.getByRole('button', { name: /4ºB - IES Lluís Vives/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /3ºA - IES Lluís Vives/i })).toBeInTheDocument()
  })

  it('PA 4256 Observación: el alumno visualiza la ruta asignada y responde el test final en su dispositivo', async () => {
    vi.spyOn(educationService, 'fetchStudentSession').mockResolvedValue({
      student: {
        id: 1,
        firstName: 'Lucía',
        lastName: 'García Pérez',
        fullName: 'Lucía García Pérez',
        email: 'lucia@alumnos.es',
      },
      classSession: {
        code: 'VLC2026',
        name: '4ºB - IES Lluís Vives',
        status: 'active',
        pedagogicalNotes: 'Biología 4º ESO',
        pedagogicalStops: null,
      },
      activeRoute: {
        ...TURIA_SUMMARY,
        end: { latitude: 39.462, longitude: -0.358 },
        stops: TURIA_STOPS.slice(0, 2),
      },
      progress: {
        routeStatus: 'in_progress',
        completedStops: ['Citrus × aurantium (Naranjo amargo)'],
        totalStops: 2,
      },
      quiz: {
        id: 5,
        title: 'Cuestionario de 4ºB - Ruta del Turia',
        minCorrectAnswers: 1,
        questions: [
          {
            id: 'q1',
            type: 'multiple_choice',
            prompt: '¿Cuál es el nombre científico del naranjo amargo?',
            options: ['Citrus × aurantium', 'Ficus macrophylla'],
          },
        ],
      },
      submission: null,
    })

    const submitQuiz = vi.spyOn(educationService, 'submitStudentQuiz').mockResolvedValue({
      quizId: 5,
      answers: [0],
      correctCount: 1,
      totalQuestions: 1,
      minCorrectAnswers: 1,
      scoreTen: 10,
      passed: true,
      submittedAt: '2026-12-14T12:15:00.000Z',
    })
    vi.spyOn(educationService, 'fetchStudentSummary').mockResolvedValue({
      classCode: 'VLC2026',
      className: '4ºB - IES Lluís Vives',
      routeName: 'Ruta botánica Jardín del Turia',
      totalStops: 8,
      summary: SAMPLE_RESULTS.summary,
      speciesDiscovery: SAMPLE_RESULTS.speciesDiscovery,
    })

    renderWithProviders(
      <Routes>
        <Route path="/alumno/sesion" element={<StudentSessionPage />} />
      </Routes>,
      { route: '/alumno/sesion', user: STUDENT_USER },
    )

    expect(await screen.findByText('Ruta botánica Jardín del Turia')).toBeInTheDocument()

    // El alumno puede consultar el resumen agregado de la clase en todo momento y volver a su panel.
    fireEvent.click(screen.getByRole('button', { name: /resumen de clase/i }))
    expect(await screen.findByRole('heading', { name: /resumen de la clase/i })).toBeInTheDocument()
    expect(screen.getByText(/no se identifica a ningún alumno concreto/i)).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /volver a mi panel/i })[0]!)
    expect(await screen.findByText('Ruta botánica Jardín del Turia')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /responder cuestionario/i }))
    fireEvent.click(screen.getByRole('radio', { name: /citrus × aurantium/i }))
    fireEvent.click(screen.getByRole('button', { name: /enviar respuestas/i }))

    await waitFor(() => expect(submitQuiz).toHaveBeenCalledWith([0]))
    expect(await screen.findByText(/¡has superado el cuestionario!/i)).toBeInTheDocument()
  })
})
