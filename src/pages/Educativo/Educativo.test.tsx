import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as education from '../../services/education'
import * as routesService from '../../services/routes'
import { renderWithProviders, TEST_TEACHER } from '../../test/renderWithProviders'
import type { StudentUser } from '../../types/auth'
import type { ClassSummary, StudentResult as StudentResultData, TestConfig } from '../../types/education'
import { ClassLayout, ClassPicker, ClassResults, ClassStudents, ClassTest, CreateClass, OwnQuestion, StudentResult, StudentTest, TeacherDashboard, TeacherLayout } from '.'

const CLASS: ClassSummary = { code: 'VLC4B', name: '4º Primaria B', students: 2, course: '4º Primaria', level: 'medio', routeId: 1, routeName: 'Ruta del Turia' }
const STUDENT: StudentUser = { kind: 'student', id: 9, name: 'Lucía García', firstName: 'Lucía', lastName: 'García', email: 'lucia@alumnos.es', role: 'alumno', classCode: 'VLC4B', className: '4º Primaria B' }

const teacherScreens = (
  <Routes>
    <Route element={<TeacherLayout />}>
      <Route path="/profesor" element={<TeacherDashboard />} />
      <Route path="/profesor/resultados" element={<ClassPicker tab="resultados" />} />
      <Route path="/profesor/clases/nueva" element={<CreateClass />} />
      <Route path="/profesor/clases/:code" element={<ClassLayout />}>
        <Route path="resultados" element={<ClassResults />} />
        <Route path="alumnos" element={<ClassStudents />} />
        <Route path="test" element={<ClassTest />} />
        <Route path="test/pregunta" element={<OwnQuestion />} />
      </Route>
    </Route>
  </Routes>
)

const studentScreens = (
  <Routes>
    <Route path="/alumno/test" element={<StudentTest />} />
    <Route path="/alumno/resultado" element={<StudentResult />} />
    <Route path="/alumno/listo" element={<p>Bienvenida alumno</p>} />
  </Routes>
)

const teacherAt = (route: string) => renderWithProviders(teacherScreens, { route, user: TEST_TEACHER })
const studentAt = (route: string) => renderWithProviders(studentScreens, { route, user: STUDENT })

afterEach(() => vi.restoreAllMocks())

describe('profesor: panel', () => {
  it('muestra los totales, el gráfico por clase y sus clases', async () => {
    vi.spyOn(education, 'fetchDashboard').mockResolvedValue({
      classes: 1, students: 2, finished: 1, average: 7.5,
      perClass: [{ code: 'VLC4B', name: '4º Primaria B', course: '4º Primaria', students: 2, finished: 1, average: 7.5 }],
    })
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    teacherAt('/profesor')
    expect(await screen.findByText('7,5', { selector: 'div' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /nota media de 4º primaria b/i })).toHaveAttribute('aria-valuenow', '7.5')
    expect(screen.getByRole('link', { name: /4º primaria b/i })).toHaveAttribute('href', '/profesor/clases/VLC4B/resultados')
    expect(screen.getByText(/ruta: ruta del turia · 2 alumnos/i)).toBeInTheDocument()
  })

  it('sin clases invita a crear la primera', async () => {
    vi.spyOn(education, 'fetchDashboard').mockResolvedValue({ classes: 0, students: 0, finished: 0, average: null, perClass: [] })
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([])
    teacherAt('/profesor')
    expect(await screen.findByRole('heading', { name: 'Crea tu primera clase' })).toBeInTheDocument()
  })
})

describe('profesor: crear clase', () => {
  it('pide nombre y curso, y crea la clase con la ruta y el código elegidos', async () => {
    vi.spyOn(routesService, 'fetchRouteList').mockResolvedValue([
      { id: 1, name: 'Ruta del Turia', theme: 'mixta', stopsCount: 8, distanceMeters: 3200 } as routesService.RouteSummary,
    ])
    const create = vi.spyOn(education, 'createClass').mockResolvedValue(CLASS)
    teacherAt('/profesor/clases/nueva')
    const submit = screen.getByRole('button', { name: /crear clase y añadir alumnos/i })
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Nombre de la clase'), { target: { value: '  4º Primaria B  ' } })
    fireEvent.click(screen.getByRole('radio', { name: '4º Primaria' }))
    expect(screen.getByText(/nivel del test:/i)).toHaveTextContent('Medio')
    fireEvent.click(await screen.findByRole('radio', { name: /ruta del turia/i }))
    fireEvent.click(screen.getByRole('radio', { name: 'Lo escribo yo' }))
    fireEvent.change(screen.getByLabelText('Código de clase'), { target: { value: 'vlc-4b' } })
    fireEvent.click(submit)

    await waitFor(() => expect(create).toHaveBeenCalledWith({ name: '4º Primaria B', course: '4º Primaria', routeId: 1, code: 'VLC4B' }))
  })
})

describe('profesor: clase', () => {
  const config: TestConfig = {
    level: 'medio', suggestedLevel: 'medio', course: '4º Primaria', published: false, configured: false,
    questions: [
      { id: 1, type: 'multiple', prompt: '¿Qué absorbe el agua?', options: ['Raíz', 'Hoja'], correctIndex: 0, explanation: null, own: false, shared: null, selected: true, position: 1 },
      { id: 2, type: 'true_false', prompt: 'Los pinos pierden la hoja', options: ['Verdadero', 'Falso'], correctIndex: 1, explanation: null, own: true, shared: false, selected: false, position: null },
    ],
  }

  it('publica el test con las preguntas elegidas', async () => {
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    vi.spyOn(education, 'fetchTestConfig').mockResolvedValue(config)
    const save = vi.spyOn(education, 'saveTest').mockResolvedValue({ ...config, published: true })
    teacherAt('/profesor/clases/VLC4B/test')
    const publish = await screen.findByRole('button', { name: 'Publicar test (1 pregunta)' })
    fireEvent.click(screen.getByRole('switch', { name: /pinos pierden la hoja/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Publicar test (2 preguntas)' }))
    expect(publish).toBeDefined()
    await waitFor(() => expect(save).toHaveBeenCalledWith('VLC4B', [1, 2], true, 'medio'))
    expect(await screen.findByText(/tus alumnos ya pueden hacerlo/i)).toBeInTheDocument()
  })

  it('crea una pregunta propia de verdadero/falso', async () => {
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    const create = vi.spyOn(education, 'createQuestion').mockResolvedValue(config.questions[1]!)
    teacherAt('/profesor/clases/VLC4B/test/pregunta')
    fireEvent.click(await screen.findByRole('radio', { name: 'Verdadero / Falso' }))
    fireEvent.change(screen.getByLabelText('Enunciado'), { target: { value: 'Los pinos pierden la hoja' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Falso' }))
    fireEvent.click(screen.getByRole('button', { name: 'Añadir al test' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith('VLC4B', { type: 'true_false', prompt: 'Los pinos pierden la hoja', explanation: undefined, saveToBank: true, correct: false }))
  })

  it('opción múltiple: exige dos opciones y manda la posición de la correcta', async () => {
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    const create = vi.spyOn(education, 'createQuestion').mockResolvedValue(config.questions[0]!)
    teacherAt('/profesor/clases/VLC4B/test/pregunta')
    const save = await screen.findByRole('button', { name: 'Añadir al test' })
    fireEvent.change(screen.getByLabelText('Enunciado'), { target: { value: '¿Qué absorbe el agua?' } })
    fireEvent.change(screen.getByLabelText('Opción A'), { target: { value: 'Hoja' } })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Opción B'), { target: { value: 'Raíz' } })
    fireEvent.click(screen.getByRole('radio', { name: /opción b como correcta/i }))
    fireEvent.click(save)
    await waitFor(() => expect(create).toHaveBeenCalledWith('VLC4B', expect.objectContaining({ type: 'multiple', options: ['Hoja', 'Raíz'], correctIndex: 1 })))
  })

  it('alumnos: añade uno nuevo con nombre, apellidos y correo', async () => {
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    const students = vi.spyOn(education, 'fetchClassStudents').mockResolvedValue([
      { id: 1, firstName: 'Ana', lastName: 'Soler', email: 'ana@x.es', finished: true, grade: 8, correct: 4, total: 5 },
      { id: 2, firstName: 'Leo', lastName: 'Ruiz', email: 'leo@x.es', finished: false, grade: null, correct: null, total: null },
    ])
    const add = vi.spyOn(education, 'addStudent').mockResolvedValue({ id: 3, firstName: 'Eva', lastName: 'Gil', email: 'eva@x.es', finished: false, grade: null, correct: null, total: null })
    teacherAt('/profesor/clases/VLC4B/alumnos')
    expect(await screen.findByText(/test hecho · 8/i)).toBeInTheDocument()
    expect(screen.getByText('Pendiente')).toBeInTheDocument()
    expect(screen.getByLabelText('Código de la clase')).toHaveTextContent('VLC4B')

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Eva' } })
    fireEvent.change(screen.getByLabelText('Apellidos'), { target: { value: 'Gil' } })
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'eva@x.es' } })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir alumno' }))
    await waitFor(() => expect(add).toHaveBeenCalledWith('VLC4B', { firstName: 'Eva', lastName: 'Gil', email: 'eva@x.es' }))
    await waitFor(() => expect(students).toHaveBeenCalledTimes(2))
  })

  it('resultados: distribución y preguntas para repasar', async () => {
    vi.spyOn(education, 'fetchClasses').mockResolvedValue([CLASS])
    vi.spyOn(education, 'fetchClassResults').mockResolvedValue({
      class: CLASS, students: 2, finished: 2, average: 6.5, accuracy: 70, averageMinutes: 4,
      distribution: ['≤4', '5', '6', '7', '8', '9', '10'].map((label, i) => ({ label, count: i === 3 ? 2 : 0 })),
      perQuestion: [
        { questionId: 1, prompt: '¿Qué absorbe el agua?', accuracy: 90, needsReview: false },
        { questionId: 2, prompt: 'Los pinos pierden la hoja', accuracy: 30, needsReview: true },
      ],
    })
    teacherAt('/profesor/clases/VLC4B/resultados')
    expect(await screen.findByRole('img', { name: 'Nota 7: 2 alumnos' })).toBeInTheDocument()
    const repasar = screen.getByText('Los pinos pierden la hoja').closest('li')!
    expect(within(repasar).getByText('Repasar en clase')).toBeInTheDocument()
    expect(screen.getByText('6,5')).toBeInTheDocument()
  })
})

describe('alumno: test y resultado', () => {
  const test = {
    published: true, className: '4º Primaria B', classCode: 'VLC4B', routeName: 'Ruta del Turia', result: null,
    questions: [
      { id: 1, type: 'true_false' as const, prompt: 'Las hojas hacen la fotosíntesis', options: ['Verdadero', 'Falso'] },
      { id: 2, type: 'multiple' as const, prompt: '¿Qué absorbe el agua?', options: ['Raíz', 'Hoja'] },
    ],
  }

  it('corrige cada respuesta al momento y envía el test al terminar', async () => {
    vi.spyOn(education, 'fetchStudentTest').mockResolvedValue(test)
    const check = vi.spyOn(education, 'checkAnswer')
      .mockResolvedValueOnce({ correct: true, correctIndex: 0, explanation: 'Con la luz.' })
      .mockResolvedValueOnce({ correct: false, correctIndex: 0, explanation: null })
    const submit = vi.spyOn(education, 'submitTest').mockResolvedValue({ correct: 1, total: 2, grade: 5, durationSeconds: 30, finishedAt: '', review: [] })
    studentAt('/alumno/test')

    expect(await screen.findByRole('heading', { name: 'Pregunta 1 de 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Verdadero' }))
    expect((await screen.findByText('¡Correcto!')).closest('p')).toHaveTextContent('Con la luz.')
    expect(check).toHaveBeenCalledWith(1, 0)
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    expect(await screen.findByRole('heading', { name: 'Pregunta 2 de 2' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hoja' }))
    expect(await screen.findByText(/no es esa/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Terminar' }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith([{ questionId: 1, choice: 0 }, { questionId: 2, choice: 1 }], expect.any(Number)))
  })

  it('muestra la nota y lo que hay que repasar', async () => {
    const result: StudentResultData = {
      correct: 1, total: 2, grade: 5, durationSeconds: 95, finishedAt: '',
      review: [
        { id: 1, type: 'true_false', prompt: 'Las hojas hacen la fotosíntesis', options: ['Verdadero', 'Falso'], choice: 0, correctIndex: 0, correct: true, explanation: null },
        { id: 2, type: 'multiple', prompt: '¿Qué absorbe el agua?', options: ['Raíz', 'Hoja'], choice: 1, correctIndex: 0, correct: false, explanation: 'Por los pelos absorbentes.' },
      ],
    }
    vi.spyOn(education, 'fetchStudentTest').mockResolvedValue({ ...test, result })
    studentAt('/alumno/resultado')
    expect(await screen.findByText('Nota 5')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '1 aciertos de 2' })).toBeInTheDocument()
    expect(screen.getByText('Has tardado 1 min 35 s')).toBeInTheDocument()
    const repasar = screen.getByRole('heading', { name: 'Para repasar' }).parentElement!.nextElementSibling as HTMLElement
    expect(within(repasar).getByText('¿Qué absorbe el agua?')).toBeInTheDocument()
    expect(within(repasar).getByText('Raíz')).toBeInTheDocument()
    expect(within(repasar).queryByText('Las hojas hacen la fotosíntesis')).not.toBeInTheDocument()
  })
})
