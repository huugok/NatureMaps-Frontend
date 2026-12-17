import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authService from '../../services/auth'
import * as educationService from '../../services/education'
import { renderWithProviders, TEST_TEACHER, TEST_USER } from '../../test/renderWithProviders'
import type { SessionUser, StudentUser } from '../../types/auth'
import { useAuth } from '../../context/useAuth'
import { ModeSelect } from '../ModeSelect'
import { DemoAccessPage } from './DemoAccessPage'
import { LoginPage } from './LoginPage'
import { RegisterPage } from './RegisterPage'
import { HomeRedirect, PublicOnly, RequireAccount } from './RequireAccount'
import { ScopeSelectPage } from './ScopeSelectPage'
import { StudentAccessPage } from './StudentAccessPage'
import { StudentWelcomePage } from './StudentWelcomePage'
import { WelcomePage } from './WelcomePage'

const STUDENT: StudentUser = {
  kind: 'student', id: 9, name: 'Lucía García', firstName: 'Lucía', lastName: 'García', email: 'lucia@alumnos.es',
  role: 'alumno', classCode: 'VLC2026', className: '4º ESO B',
}

/** Inicio de pega: avisa de si el selector de modo del Inicio (Paseo | Aventura) debe verse. */
function InicioStub() {
  const { choosingMode } = useAuth()
  return (
    <>
      <p>Pantalla de inicio</p>
      {choosingMode && <p>Selector de modo</p>}
    </>
  )
}

const screens = (
  <Routes>
    <Route element={<PublicOnly />}>
      <Route path="/bienvenida" element={<WelcomePage />} />
      <Route path="/acceso" element={<ScopeSelectPage />} />
      <Route path="/login/personal" element={<LoginPage scope="personal" />} />
      <Route path="/login/academico" element={<LoginPage scope="academico" />} />
      <Route path="/registro/personal" element={<RegisterPage scope="personal" />} />
      <Route path="/registro/academico" element={<RegisterPage scope="academico" />} />
      <Route path="/demo/personal" element={<DemoAccessPage scope="personal" />} />
      <Route path="/demo/academico" element={<DemoAccessPage scope="academico" />} />
      <Route path="/alumno" element={<StudentAccessPage />} />
    </Route>
    <Route path="/alumno/listo" element={<StudentWelcomePage />} />
    <Route path="/" element={<HomeRedirect />} />
    <Route element={<RequireAccount />}>
      <Route path="/inicio" element={<InicioStub />} />
      <Route path="/profesor" element={<p>Panel del profesor</p>} />
      <Route path="/modo" element={<p>Elegir modo</p>} />
    </Route>
  </Routes>
)

function renderAt(route: string, user: SessionUser | null = null) {
  return renderWithProviders(screens, { route, user })
}

const prefs = () => JSON.parse(localStorage.getItem('naturemaps:prefs') ?? '{}') as { mode?: string | null }

describe('acceso: inicio, modo y login', () => {
  beforeEach(() => {
    localStorage.clear()
    // Guardar el modo en la cuenta no sale a la red en los tests.
    vi.spyOn(authService, 'updateMode').mockImplementation(async (mode) => ({ ...(mode === 'educativo' ? TEST_TEACHER : TEST_USER), mode }))
  })
  afterEach(() => vi.restoreAllMocks())

  it('INICIO lleva a elegir entre Personal y Académico', () => {
    renderAt('/bienvenida')
    expect(screen.getByRole('heading', { name: /bienvenido, la botánica de valencia/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar' }))
    expect(screen.getByRole('heading', { name: /elige un modo para tu naturemaps/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /personal/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /académico/i }))
    expect(screen.getByRole('heading', { name: /acceso del profesorado/i })).toBeInTheDocument()
  })

  it('Personal: login correcto sin modo previo va al selector de modo del Inicio con el modo por defecto', async () => {
    const login = vi.spyOn(authService, 'login').mockResolvedValue(TEST_USER)
    const updateMode = vi.spyOn(authService, 'updateMode')
    renderAt('/login/personal')
    expect(screen.queryByRole('button', { name: /soy alumno/i })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: ' paseante@test.es ' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(screen.getByText('Selector de modo')).toBeInTheDocument()
    expect(screen.queryByText('Elegir modo')).not.toBeInTheDocument()
    expect(login).toHaveBeenCalledWith('paseante@test.es', 'secreta123')
    expect(prefs().mode).toBe('descubridor')
    expect(updateMode).toHaveBeenCalledWith('descubridor')
    expect(JSON.parse(localStorage.getItem(authService.SESSION_STORAGE_KEY)!)).toMatchObject({ role: 'usuario' })
  })

  it('Personal tras ScopeSelectPage: login correcto va al selector de modo del Inicio', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue(TEST_USER)
    renderAt('/acceso')
    fireEvent.click(screen.getByRole('button', { name: /personal/i }))
    expect(screen.getByRole('heading', { name: 'Inicia sesión en NatureMaps' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'paseante@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(screen.getByText('Selector de modo')).toBeInTheDocument()
    expect(screen.queryByText('Elegir modo')).not.toBeInTheDocument()
    expect(prefs().mode).toBe('descubridor')
  })

  it('Personal: aunque ya tuviera un modo, sale el selector de modo del Inicio', async () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'aventura' }))
    vi.spyOn(authService, 'login').mockResolvedValue(TEST_USER)
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'paseante@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(screen.getByText('Selector de modo')).toBeInTheDocument()
    expect(prefs().mode).toBe('aventura')
  })

  it('Académico: el profesor entra en el modo educativo sin sobrescribir su modo personal en BD', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue(TEST_TEACHER)
    const updateMode = vi.spyOn(authService, 'updateMode')
    renderAt('/login/academico')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'profe@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Panel del profesor')).toBeInTheDocument()
    expect(prefs().mode).toBe('educativo')
    expect(updateMode).not.toHaveBeenCalled()
  })

  it('profesor que alterna Académico y Personal conserva su modo personal y nunca cae a /modo', async () => {
    const teacherWithPersonalMode: SessionUser = { ...TEST_TEACHER, mode: 'aventura' }
    const login = vi.spyOn(authService, 'login').mockResolvedValue(teacherWithPersonalMode)
    const updateMode = vi.spyOn(authService, 'updateMode')

    const academicRender = renderAt('/login/academico')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'profe@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Panel del profesor')).toBeInTheDocument()
    expect(prefs().mode).toBe('educativo')
    expect(updateMode).not.toHaveBeenCalled()
    academicRender.unmount()

    const personalRender = renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'profe@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(prefs().mode).toBe('aventura')
    personalRender.unmount()

    // Incluso si en BD quedó un modo «educativo» heredado, entrar por Personal usa el fallback sin ir a /modo.
    localStorage.clear()
    login.mockResolvedValueOnce({ ...TEST_TEACHER, mode: 'educativo' })
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'profe@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(prefs().mode).toBe('descubridor')
    expect(updateMode).toHaveBeenCalledWith('descubridor')
  })

  it('Académico: una cuenta que no es de profesor no entra', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue(TEST_USER)
    const logout = vi.spyOn(authService, 'logout').mockResolvedValue()
    renderAt('/login/academico')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'paseante@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/no es de profesor/i)
    expect(logout).toHaveBeenCalled()
    expect(localStorage.getItem(authService.SESSION_STORAGE_KEY)).toBeNull()
  })

  it('el título es «Inicia sesión en NatureMaps»', () => {
    renderAt('/login/personal')
    expect(screen.getByRole('heading', { name: 'Inicia sesión en NatureMaps' })).toBeInTheDocument()
  })

  it('PA 4226: con campos vacíos marca cada uno como obligatorio y no llama al servidor', () => {
    const login = vi.spyOn(authService, 'login')
    renderAt('/login/personal')
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    const email = screen.getByLabelText(/correo electrónico/i)
    const password = screen.getByLabelText(/^contraseña$/i)
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(password).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(email).toHaveFocus()
    expect(login).not.toHaveBeenCalled()
    // Al escribir, el campo deja de estar marcado.
    fireEvent.change(email, { target: { value: 'a' } })
    expect(email).not.toHaveAttribute('aria-invalid')
  })

  it('PA 4226: avisa de que el formato del correo no es válido', () => {
    const login = vi.spyOn(authService, 'login')
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'laura.garcia.ejemplo.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'Natura2026!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(screen.getByLabelText(/correo electrónico/i)).toHaveAccessibleDescription('El formato del correo electrónico no es válido.')
    expect(login).not.toHaveBeenCalled()
  })

  it('PA 4226: sin internet lo dice claramente, no borra nada y al reconectar entra', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const login = vi.spyOn(authService, 'login').mockRejectedValueOnce(new authService.AuthError(0, 'Sin conexión'))
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'laura.garcia@ejemplo.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'Natura2026!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión a internet. Conéctate y vuelve a intentarlo.')
    expect(screen.getByLabelText(/^contraseña$/i)).toHaveValue('Natura2026!')
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled()

    onLine.mockReturnValue(true)
    login.mockResolvedValueOnce({ ...TEST_USER, mode: 'esencial' })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
  })

  it('si el servidor no responde pero hay internet, lo dice así', async () => {
    vi.spyOn(authService, 'login').mockRejectedValue(new authService.AuthError(0, 'Sin conexión'))
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'x@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se pudo conectar con el servidor/i)
  })

  it('PA 4225: credenciales rechazadas → mensaje genérico, contraseña vacía y correo intacto', async () => {
    vi.spyOn(authService, 'login').mockRejectedValue(new authService.AuthError(401, 'Correo o contraseña incorrectos'))
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'laura.garcia@ejemplo.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'ClaveFalsa123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
    expect(screen.getByLabelText(/^contraseña$/i)).toHaveValue('')
    expect(screen.getByLabelText(/correo electrónico/i)).toHaveValue('laura.garcia@ejemplo.es')
    expect(screen.getByRole('heading', { name: 'Inicia sesión en NatureMaps' })).toBeInTheDocument()
  })

  it('PA 4222: tras iniciar sesión sale siempre el selector de modo del Inicio; el guardado rige hasta que se elija', async () => {
    const login = vi.spyOn(authService, 'login').mockResolvedValue({ ...TEST_USER, mode: 'aventura' })
    const updateMode = vi.spyOn(authService, 'updateMode')
    renderAt('/login/personal')
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: ' laura.garcia@ejemplo.es ' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'Natura2026!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(screen.getByText('Selector de modo')).toBeInTheDocument()
    expect(login).toHaveBeenCalledWith('laura.garcia@ejemplo.es', 'Natura2026!')
    expect(prefs().mode).toBe('aventura')
    expect(updateMode).not.toHaveBeenCalled()
  })

  it('el botón del ojo muestra y oculta la contraseña', () => {
    renderAt('/login/personal')
    const password = screen.getByLabelText(/^contraseña$/i)
    expect(password).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(password).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('con sesión iniciada no se vuelve a las pantallas de acceso', () => {
    localStorage.setItem('naturemaps:prefs', JSON.stringify({ mode: 'descubridor' }))
    renderAt('/login/personal', TEST_USER)
    expect(screen.getByText('Pantalla de inicio')).toBeInTheDocument()
  })

  it('sin sesión no se entra en la app', () => {
    renderWithProviders(
      <Routes>
        <Route path="/bienvenida" element={<p>Inicio de NatureMaps</p>} />
        <Route element={<RequireAccount />}>
          <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
        </Route>
      </Routes>,
      { route: '/inicio', user: null },
    )
    expect(screen.getByText('Inicio de NatureMaps')).toBeInTheDocument()
  })
})

describe('registro', () => {
  beforeEach(() => {
    localStorage.clear()
    // Guardar el modo en la cuenta no sale a la red en los tests.
    vi.spyOn(authService, 'updateMode').mockImplementation(async (mode) => ({ ...(mode === 'educativo' ? TEST_TEACHER : TEST_USER), mode }))
  })
  afterEach(() => vi.restoreAllMocks())

  function fill() {
    fireEvent.change(screen.getByLabelText(/^nombre$/i), { target: { value: 'Ana' } })
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'ana@test.es' } })
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'secreta123' } })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), { target: { value: 'secreta123' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /acepto las condiciones de uso/i }))
  }

  it('Personal: crea una cuenta normal, sin casilla de profesor, y va al selector de modo del Inicio', async () => {
    const register = vi.spyOn(authService, 'register').mockResolvedValue(TEST_USER)
    renderAt('/registro/personal')
    expect(screen.queryByRole('checkbox', { name: /certifico que soy profesor/i })).not.toBeInTheDocument()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(screen.getByText('Selector de modo')).toBeInTheDocument()
    expect(prefs().mode).toBe('descubridor')
    expect(register).toHaveBeenCalledWith({ name: 'Ana', email: 'ana@test.es', password: 'secreta123', isTeacher: false, acceptTerms: true })
  })

  it('PA 4224: valida la contraseña antes de enviar (corta o que no coincide)', () => {
    const register = vi.spyOn(authService, 'register')
    renderAt('/registro/personal')
    fill()
    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: '123' } })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(screen.getByLabelText(/^contraseña$/i)).toHaveAccessibleDescription(/al menos 8 caracteres/i)

    fireEvent.change(screen.getByLabelText(/^contraseña$/i), { target: { value: 'Botanica99*' } })
    fireEvent.change(screen.getByLabelText(/confirmar contraseña/i), { target: { value: 'Botanica00*' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(screen.getByLabelText(/confirmar contraseña/i)).toHaveAccessibleDescription('Las contraseñas no coinciden.')
    expect(register).not.toHaveBeenCalled()
  })

  it('PA 4226: con el formulario vacío marca todos los campos obligatorios', () => {
    const register = vi.spyOn(authService, 'register')
    renderAt('/registro/personal')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    for (const label of [/^nombre$/i, /correo electrónico/i, /^contraseña$/i, /confirmar contraseña/i]) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
    }
    expect(screen.getByRole('checkbox', { name: /acepto las condiciones de uso/i })).toHaveAttribute('aria-invalid', 'true')
    expect(register).not.toHaveBeenCalled()
  })

  it('PA 4223: tras registrarse entra a inicio y al cambiar el modo en /modo se guarda en la cuenta', async () => {
    vi.spyOn(authService, 'register').mockResolvedValue({ ...TEST_USER, mode: null })
    const updateMode = vi.spyOn(authService, 'updateMode').mockImplementation(async (mode) => ({ ...TEST_USER, mode }))
    renderWithProviders(
      <Routes>
        <Route path="/registro/personal" element={<RegisterPage scope="personal" />} />
        <Route path="/modo" element={<ModeSelect />} />
        <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
      </Routes>,
      { route: '/registro/personal', user: null },
    )
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(updateMode).toHaveBeenCalledWith('descubridor')

    renderWithProviders(
      <Routes>
        <Route path="/modo" element={<ModeSelect />} />
        <Route path="/inicio" element={<p>Pantalla de inicio</p>} />
      </Routes>,
      { route: '/modo', user: { ...TEST_USER, mode: 'descubridor' } },
    )
    fireEvent.click(await screen.findByRole('button', { name: /aventura/i }))
    expect(await screen.findAllByText('Pantalla de inicio')).not.toHaveLength(0)
    expect(updateMode).toHaveBeenCalledWith('aventura')
    await waitFor(() => expect(JSON.parse(localStorage.getItem(authService.SESSION_STORAGE_KEY)!).mode).toBe('aventura'))
  })

  it('Académico: hay que certificar que se es profesor y entra en el modo educativo', async () => {
    const register = vi.spyOn(authService, 'register').mockResolvedValue(TEST_TEACHER)
    renderAt('/registro/academico')
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    const teacher = screen.getByRole('checkbox', { name: /certifico que soy profesor/i })
    expect(teacher).toHaveAttribute('aria-invalid', 'true')
    expect(teacher).toHaveAccessibleDescription(/confirmar que eres profesor/i)
    fireEvent.click(teacher)
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(await screen.findByText('Panel del profesor')).toBeInTheDocument()
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ isTeacher: true }))
    expect(prefs().mode).toBe('educativo')
  })

  it('sin aceptar las condiciones y la privacidad no envía nada y marca la casilla', () => {
    const register = vi.spyOn(authService, 'register')
    renderAt('/registro/personal')
    fill()
    const terms = screen.getByRole('checkbox', { name: /acepto las condiciones de uso/i })
    fireEvent.click(terms)
    expect(terms).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(terms).toHaveAttribute('aria-invalid', 'true')
    expect(terms).toHaveAccessibleDescription('Debes aceptar las condiciones de uso y la política de privacidad.')
    expect(terms).toHaveFocus()
    expect(register).not.toHaveBeenCalled()
  })

  it('abre las condiciones y la privacidad sin marcar la casilla ni perder lo escrito', () => {
    renderAt('/registro/personal')
    fireEvent.change(screen.getByLabelText(/^nombre$/i), { target: { value: 'Ana' } })
    const terms = screen.getByRole('checkbox', { name: /acepto las condiciones de uso/i })

    fireEvent.click(screen.getByRole('button', { name: 'condiciones de uso' }))
    const dialog = screen.getByRole('dialog', { name: 'Condiciones de uso' })
    expect(dialog).toHaveTextContent(/identificación de plantas por foto es orientativa/i)
    expect(screen.getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'política de privacidad' }))
    expect(screen.getByRole('dialog', { name: 'Política de privacidad' })).toHaveTextContent(/no los vendemos/i)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(terms).not.toBeChecked()
    expect(screen.getByLabelText(/^nombre$/i)).toHaveValue('Ana')
  })

  it('avisa si el correo ya tiene cuenta', async () => {
    vi.spyOn(authService, 'register').mockRejectedValue(new authService.AuthError(409, 'Ya existe'))
    renderAt('/registro/personal')
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/ya existe una cuenta con ese correo/i)
  })
})

describe('acceso de alumnos', () => {
  beforeEach(() => {
    vi.spyOn(educationService, 'fetchStudentTest').mockResolvedValue({
      published: true, className: '4º ESO B', classCode: 'VLC2026', routeName: 'Ruta del Turia',
      questions: [{ id: 1, type: 'true_false', prompt: '¿Las hojas hacen la fotosíntesis?', options: ['Verdadero', 'Falso'] }], result: null,
    })
    localStorage.clear()
    // Guardar el modo en la cuenta no sale a la red en los tests.
    vi.spyOn(authService, 'updateMode').mockImplementation(async (mode) => ({ ...(mode === 'educativo' ? TEST_TEACHER : TEST_USER), mode }))
  })
  afterEach(() => vi.restoreAllMocks())

  it('desde Académico, «Soy alumno» abre el acceso con código de clase', () => {
    renderAt('/login/academico')
    fireEvent.click(screen.getByRole('button', { name: /soy alumno/i }))
    expect(screen.getByRole('heading', { name: /acceso de alumnos/i })).toBeInTheDocument()
  })

  it('con código y correo dados de alta muestra el acceso correcto y la entrada al test final', async () => {
    const studentLogin = vi.spyOn(authService, 'studentLogin').mockResolvedValue(STUDENT)
    renderAt('/alumno')
    fireEvent.change(screen.getByLabelText(/código de clase/i), { target: { value: 'vlc-2026' } })
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'lucia@alumnos.es' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Inicio de sesión correcto' })).toBeInTheDocument()
    expect(studentLogin).toHaveBeenCalledWith('VLC2026', 'lucia@alumnos.es')
    expect(screen.getByText(/hola, lucía\. estás en la clase «4º eso b» \(vlc2026\)/i)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Empezar el test' })).toBeInTheDocument()
  })

  it('si el correo no está en esa clase lo dice sin entrar', async () => {
    vi.spyOn(authService, 'studentLogin').mockRejectedValue(new authService.AuthError(401, 'No hay alumno'))
    renderAt('/alumno')
    fireEvent.change(screen.getByLabelText(/código de clase/i), { target: { value: 'VLC2026' } })
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'otro@alumnos.es' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/no hay ningún alumno con ese correo en esa clase/i)
  })

  it('valida el formato del código de clase', () => {
    const studentLogin = vi.spyOn(authService, 'studentLogin')
    renderAt('/alumno')
    fireEvent.change(screen.getByLabelText(/código de clase/i), { target: { value: 'ab' } })
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: 'lucia@alumnos.es' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    const code = screen.getByLabelText(/código de clase/i)
    expect(code).toHaveAttribute('aria-invalid', 'true')
    expect(code).toHaveAccessibleDescription(/entre 4 y 12/i)
    expect(studentLogin).not.toHaveBeenCalled()
  })

  it('un alumno no entra en el resto de la app y puede cerrar sesión', async () => {
    const logout = vi.spyOn(authService, 'logout').mockResolvedValue()
    renderAt('/inicio', STUDENT)
    expect(screen.getByRole('heading', { name: 'Inicio de sesión correcto' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cerrar sesión/i }))
    await waitFor(() => expect(logout).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { name: /bienvenido/i })).toBeInTheDocument()
  })
})

describe('cuenta demo', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(authService, 'updateMode').mockImplementation(async (mode) => ({ ...(mode === 'educativo' ? TEST_TEACHER : TEST_USER), mode }))
  })
  afterEach(() => vi.restoreAllMocks())

  it('Personal: permite entrar con cuenta demo poniendo solo el nombre', async () => {
    const demoLogin = vi.spyOn(authService, 'demoLogin').mockResolvedValue({ ...TEST_USER, name: 'Hugo' })
    renderAt('/login/personal')
    fireEvent.click(screen.getByRole('button', { name: /entrar con cuenta demo/i }))
    expect(screen.getByRole('heading', { name: 'Cuenta demo' })).toBeInTheDocument()

    // Sin nombre marca el campo como obligatorio.
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByLabelText(/^nombre$/i)).toHaveAttribute('aria-invalid', 'true')
    expect(demoLogin).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/^nombre$/i), { target: { value: ' Hugo ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Pantalla de inicio')).toBeInTheDocument()
    expect(demoLogin).toHaveBeenCalledWith('Hugo', false)
  })

  it('Académico: la cuenta demo entra como profesor al panel educativo', async () => {
    const demoLogin = vi.spyOn(authService, 'demoLogin').mockResolvedValue({ ...TEST_TEACHER, name: 'Profe Invitado' })
    renderAt('/demo/academico')
    fireEvent.change(screen.getByLabelText(/^nombre$/i), { target: { value: 'Profe Invitado' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Panel del profesor')).toBeInTheDocument()
    expect(demoLogin).toHaveBeenCalledWith('Profe Invitado', true)
  })
})
