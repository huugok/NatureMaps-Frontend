import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdventureState } from '../../services/adventure'
import { renderWithProviders } from '../../test/renderWithProviders'
import { AdventureAchievements } from './AdventureAchievements'
import { AdventureData } from './AdventureData'
import { AdventureHome } from './AdventureHome'
import { AdventureMissions } from './AdventureMissions'
import { AdventureCatalog } from './AdventureCatalog'
import { AdventureRoutes } from './AdventureRoutes'
import { CaptureResultPage } from './CaptureResultPage'
import { clearAdventureStateCache } from './adventureState'
import { backgroundMusic, startBackgroundMusic, stopBackgroundMusic } from './music'

function makeState(overrides: Partial<AdventureState> = {}): AdventureState {
  return {
    profile: {
      country: 'ES', birthDate: '2000-05-01', titleForm: 'ella', guideSeen: true,
      applied: { title: 'sabia-de-valencia', frame: null, background: null, melody: null },
    },
    xp: 74, level: 2, xpInLevel: 24, xpForNext: 100,
    achievements: [
      { id: 'lectora-curiosa', category: 'exploracion', progress: 1, goal: 5, unlocked: false, reward: 'sabia-de-valencia', pending: false },
      { id: 'superveloz', category: 'exploracion', progress: 1, goal: 1, unlocked: true, reward: 'viento-veloz', pending: false },
      { id: 'cazador', category: 'coleccion', progress: 0, goal: 10, unlocked: false, reward: 'cazadora-de-plantas', pending: true },
    ],
    missions: [
      { id: 'abre-aventura', period: 'diaria', progress: 1, goal: 1, xp: 10, icon: 'star', completed: true, claimed: false, pending: false },
      { id: 'caza-5', period: 'diaria', progress: 0, goal: 5, xp: 50, icon: 'leaf', completed: false, claimed: false, pending: true },
      { id: 'rutas-3', period: 'semanal', progress: 0, goal: 3, xp: 150, icon: 'route', completed: false, claimed: false, pending: false },
    ],
    rewards: [
      { id: 'sabia-de-valencia', type: 'title', unlocked: true, achievement: 'lectora-curiosa', level: null },
      { id: 'viento-veloz', type: 'frame', unlocked: true, achievement: 'superveloz', level: null },
      { id: 'herbario', type: 'frame', unlocked: false, achievement: 'botanico', level: null },
    ],
    capturesEnabled: false,
    ...overrides,
  }
}

/** Backend falso: responde según método y ruta y guarda las peticiones. */
function stubBackend(handlers: Record<string, (body: unknown) => unknown>) {
  const calls: { method: string; path: string; body: unknown }[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path: url.pathname, body })
    const handler = handlers[`${method} ${url.pathname}`]
    if (!handler) return Response.json({ error: 'no' }, { status: 404 })
    return Response.json(handler(body))
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

function renderAt(route: string | { pathname: string; state: unknown }) {
  return renderWithProviders(
    <Routes>
      <Route path="/aventura/juego" element={<AdventureHome />} />
      <Route path="/aventura/datos" element={<AdventureData />} />
      <Route path="/aventura/misiones" element={<AdventureMissions />} />
      <Route path="/aventura/logros" element={<AdventureAchievements />} />
      <Route path="/aventura/coleccion" element={<AdventureCatalog />} />
      <Route path="/aventura/rutas" element={<AdventureRoutes />} />
      <Route path="/aventura/captura" element={<CaptureResultPage />} />
      <Route path="/escanear" element={<p>Cámara</p>} />
      <Route path="/descubre" element={<p>Descubre València</p>} />
    </Routes>,
    { route: route as string },
  )
}

describe('modo aventura', () => {
  beforeEach(() => { localStorage.clear(); clearAdventureStateCache(); stopBackgroundMusic() })
  afterEach(() => vi.unstubAllGlobals())

  it('la pantalla principal muestra perfil, nivel, título, misión diaria y la registra al abrir', async () => {
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: true, xp: 0, newAchievements: [], state: makeState() }),
    })
    renderAt('/aventura/juego')
    expect(await screen.findByText('Paseante')).toBeInTheDocument()
    expect(screen.getByText('Nivel 2')).toBeInTheDocument()
    expect(screen.getAllByText('Sabia de València').length).toBeGreaterThan(1) // título puesto y premio
    expect(screen.getByRole('progressbar', { name: /24 de 100/ })).toBeInTheDocument()
    expect(screen.getByText('Abre el modo aventura')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /mi colección/i })).toHaveAttribute('href', '/aventura/coleccion')
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.body && (c.body as { kind: string }).kind === 'mode_opened')).toBe(true))
  })

  it('sin perfil manda a completar los datos', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState({ profile: null }) })
    renderAt('/aventura/juego')
    expect(await screen.findByRole('heading', { name: 'Antes de empezar' })).toBeInTheDocument()
  })

  it('al tocar un premio pregunta si aplicarlo y lo aplica', async () => {
    const applied = makeState()
    applied.profile!.applied.frame = 'viento-veloz'
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
      'PUT /aventura/premios/frame': () => applied,
    })
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: /viento veloz · marco/i }))
    const dialog = screen.getByRole('dialog', { name: '¿Aplicar este premio?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ reward: 'viento-veloz' }))
    expect(await screen.findByRole('button', { name: /viento veloz · marco · en uso/i })).toBeInTheDocument()
  })

  it('un premio bloqueado explica cómo se consigue y no se aplica', async () => {
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
    })
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: /herbario · marco · bloqueado/i }))
    expect(screen.getByText('Se consigue con el logro «Botánica»')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull()
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
  })

  it('la guía sale la primera vez y al saltarla se guarda como vista', async () => {
    const fresh = makeState()
    fresh.profile!.guideSeen = false
    const calls = stubBackend({
      'GET /aventura/estado': () => fresh,
      'POST /aventura/eventos': () => ({ recorded: true, xp: 0, newAchievements: [], state: fresh }),
      'PATCH /aventura/perfil': () => makeState(),
    })
    renderAt('/aventura/juego')
    const guide = await screen.findByRole('dialog', { name: 'Guía del modo aventura' })
    expect(within(guide).getByText('Paso 1 de 5')).toBeInTheDocument()
    fireEvent.click(within(guide).getByRole('button', { name: 'Siguiente' }))
    expect(within(guide).getByText('Paso 2 de 5')).toBeInTheDocument()
    fireEvent.click(within(guide).getByRole('button', { name: 'Saltar guía' }))
    expect(screen.queryByRole('dialog', { name: 'Guía del modo aventura' })).toBeNull()
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ guideSeen: true }))
  })

  it('los datos piden confirmación antes de guardar', async () => {
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState({ profile: null }),
      'PUT /aventura/perfil': () => makeState(),
    })
    renderAt('/aventura/datos')
    const submit = await screen.findByRole('button', { name: 'Empezar aventura' })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Fecha de nacimiento'), { target: { value: '2001-03-04' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Él' }))
    expect(screen.getByText('Así se verá: Explorador del Turia')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /confirmo/i }))
    fireEvent.click(submit)
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ country: 'ES', birthDate: '2001-03-04', titleForm: 'el', confirm: true }))
  })

  it('recoge una misión completada y marca las pendientes de la caza', async () => {
    const claimed = makeState()
    claimed.missions[0] = { ...claimed.missions[0], claimed: true }
    const calls = stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/misiones/abre-aventura/recoger': () => claimed,
    })
    renderAt('/aventura/misiones')
    expect(await screen.findByText('Llega con la caza de especies')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Recoger' }))
    expect(await screen.findByText('Recogida')).toBeInTheDocument()
    // Estallido de recompensa con la XP ganada.
    expect(screen.getByText('+10 XP')).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/aventura/misiones/abre-aventura/recoger')).toBe(true)
    fireEvent.click(screen.getByRole('tab', { name: 'Semanales' }))
    expect(screen.getByRole('link', { name: 'Ver rutas' })).toHaveAttribute('href', '/rutas')
  })

  it('con el backend local, las misiones de caza se pueden simular desde Misiones', async () => {
    const hunting = (progress: number) => {
      const state = makeState({ testTools: true, capturesEnabled: true })
      state.missions[1] = { ...state.missions[1], pending: false, progress }
      return state
    }
    const calls = stubBackend({
      'GET /aventura/estado': () => hunting(0),
      'POST /aventura/pruebas': () => ({ recorded: true, xp: 15, newAchievements: [], state: hunting(1) }),
    })
    renderAt('/aventura/misiones')
    expect(await screen.findByRole('link', { name: 'Ir a cazar' })).toHaveAttribute('href', '/escanear')
    fireEvent.click(screen.getByRole('button', { name: 'Simular caza' }))
    expect(await screen.findByText('1/5')).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/aventura/pruebas')?.body).toEqual({ action: 'caza' })
  })

  it('sin el backend local no se ofrece simular la caza', async () => {
    const state = makeState({ capturesEnabled: true })
    state.missions[1] = { ...state.missions[1], pending: false }
    stubBackend({ 'GET /aventura/estado': () => state })
    renderAt('/aventura/misiones')
    await screen.findByRole('link', { name: 'Ir a cazar' })
    expect(screen.queryByRole('button', { name: 'Simular caza' })).not.toBeInTheDocument()
  })

  it('el panel de pruebas solo sale con el backend local y avisa del nivel, el logro y el premio', async () => {
    const before = makeState({ testTools: true })
    const after = makeState({ testTools: true, level: 3, xp: 150, xpInLevel: 0, xpForNext: 150 })
    after.achievements[0] = { ...after.achievements[0], progress: 5, unlocked: true }
    after.rewards[2] = { ...after.rewards[2], unlocked: true }
    const calls = stubBackend({
      'GET /aventura/estado': () => before,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: before }),
      'POST /aventura/pruebas': () => ({ recorded: true, xp: 76, newAchievements: [], state: after }),
    })
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: 'Terminar una ruta de 3 km' }))
    const party = await screen.findByRole('dialog', { name: 'Lectora curiosa' })
    expect(within(party).getByText('¡Logro conseguido!')).toBeInTheDocument()
    expect(within(party).getByText('¡Has subido al nivel 3!')).toBeInTheDocument()
    expect(within(party).getByText(/Premio desbloqueado/)).toBeInTheDocument()
    fireEvent.click(within(party).getByRole('button', { name: 'Seguir jugando' }))
    expect(screen.queryByRole('dialog', { name: 'Lectora curiosa' })).not.toBeInTheDocument()
    expect(calls.find((c) => c.path === '/aventura/pruebas')?.body).toEqual({ action: 'ruta' })
  })

  it('el panel de pruebas simula el aviso de planta cercana sin murciélago flotante', async () => {
    const state = makeState({ testTools: true, capturesEnabled: true })
    stubBackend({ 'GET /aventura/estado': () => state })
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: 'Probar aviso de planta cercana' }))
    expect(await screen.findByText(/120\s*m/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /murciélago/i })).not.toBeInTheDocument()
  })

  it('la caza de prueba avisa cuando el backend dice que no queda energía', async () => {
    const state = makeState({ testTools: true })
    stubBackend({
      'GET /aventura/estado': () => state,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state }),
    })
    const fetchMock = vi.mocked(fetch)
    const base = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (input, init) => (new URL(String(input)).pathname === '/aventura/pruebas'
      ? Response.json({ error: 'Sin energía: hoy ya has cazado 5 plantas' }, { status: 409 })
      : base(input, init)))
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: 'Cazar una planta del catálogo (sin cámara)' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin energía: hoy ya has cazado 5 plantas')
  })

  it('la melodía aplicada suena en bucle de fondo y se puede silenciar', async () => {
    const state = makeState()
    state.profile = { ...state.profile!, guideSeen: true, applied: { ...state.profile!.applied, melody: 'paseo-por-el-turia' } }
    stubBackend({
      'GET /aventura/estado': () => state,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state }),
    })
    renderAt('/aventura/juego')
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones' }))
    const mute = await screen.findByRole('button', { name: 'Silenciar la música' })
    expect(mute).toHaveAttribute('aria-pressed', 'true')
    expect(backgroundMusic()).toBe('paseo-por-el-turia')
    fireEvent.click(mute)
    expect(screen.getByRole('button', { name: 'Poner la música' })).toHaveAttribute('aria-pressed', 'false')
    expect(backgroundMusic()).toBeNull()
    expect(localStorage.getItem('naturemaps:adv-music')).toBe('off')
  })

  it('la música de la entrada sigue sonando en el inicio, avisa y se puede parar', async () => {
    const state = makeState()
    state.profile = { ...state.profile!, guideSeen: true }
    stubBackend({
      'GET /aventura/estado': () => state,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state }),
    })
    startBackgroundMusic('intro')
    renderAt('/aventura/juego')
    expect(await screen.findByText(/La música sigue sonando/)).toBeInTheDocument()
    expect(backgroundMusic()).toBe('intro')
    fireEvent.click(screen.getByRole('button', { name: 'Opciones' }))
    fireEvent.click(screen.getByRole('button', { name: 'Silenciar la música' }))
    expect(backgroundMusic()).toBeNull()
    expect(screen.getByRole('button', { name: 'Poner la música' })).toBeInTheDocument()
  })

  it('Logros se pinta al momento con el estado de la pantalla anterior', async () => {
    stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
    })
    const first = renderAt('/aventura/juego')
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Cargando…' })).not.toBeInTheDocument())
    first.unmount()
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    renderAt('/aventura/logros')
    expect(screen.getByText(/de \d+ conseguidos/)).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Cargando…' })).not.toBeInTheDocument()
  })

  it('sin estado previo, Logros enseña el hueco de carga en vez de una pantalla vacía', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    renderAt('/aventura/logros')
    expect(screen.getByRole('status', { name: 'Cargando…' })).toBeInTheDocument()
  })

  it('al entrar anima a recoger la misión completada y lleva a Misiones', async () => {
    stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
    })
    renderAt('/aventura/juego')
    const popup = await screen.findByRole('dialog', { name: '¡Tienes una recompensa esperando!' })
    expect(within(popup).getByText('+10 XP')).toBeInTheDocument()
    fireEvent.click(within(popup).getByRole('button', { name: 'Recoger' }))
    expect(await screen.findByRole('tab', { name: 'Diarias' })).toBeInTheDocument()
  })

  it('no repite el pop-up de ánimo hasta que pasa la pausa', async () => {
    localStorage.setItem('naturemaps:adv-nudge', JSON.stringify({ at: Date.now(), id: 'recoger-abre-aventura' }))
    stubBackend({
      'GET /aventura/estado': () => makeState(),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
    })
    renderAt('/aventura/juego')
    await screen.findByText('Nivel 2')
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sin el backend local no hay panel de pruebas', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState() })
    renderAt('/aventura/juego')
    await screen.findByText('Nivel 2')
    expect(screen.queryByRole('region', { name: 'Pruebas (solo en local)' })).not.toBeInTheDocument()
  })

  it('el detalle de Lectora curiosa lleva a Descubre València', async () => {
    stubBackend({ 'GET /aventura/estado': () => makeState() })
    renderAt('/aventura/logros')
    fireEvent.click(await screen.findByRole('button', { name: /lectora curiosa/i }))
    const dialog = screen.getByRole('dialog', { name: 'Lectora curiosa' })
    expect(within(dialog).getByText(/Al conseguirlo:.*Sabia de València/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ir a Descubre València' }))
    expect(await screen.findByText('Descubre València')).toBeInTheDocument()
  })

  it('con la caza activa, el pop-up señala la planta del catálogo más cercana y su dirección', async () => {
    const state = makeState({ capturesEnabled: true })
    stubBackend({
      'GET /aventura/estado': () => state,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state }),
      'GET /aventura/cerca': () => ({ target: { speciesId: 7, scientificName: 'Citrus × aurantium', locationId: 1, latitude: 39.4710, longitude: -0.3760, distanceMeters: 120 } }),
      'GET /species': () => ({ species: [] }),
    })
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 39.4699, longitude: -0.3760 } } as GeolocationPosition) },
    })
    renderAt('/aventura/juego')
    const popup = await screen.findByRole('dialog', { name: '¡Planta a la vista!' })
    expect(within(popup).getByText(/está a 120 m al norte/)).toBeInTheDocument()
    fireEvent.click(within(popup).getByRole('button', { name: 'Ir a cazarla' }))
    expect(await screen.findByText('Cámara')).toBeInTheDocument()
  })

  it('el catálogo enseña un indicador de carga y casillas vacías hasta que llegan los datos', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    renderAt('/aventura/coleccion')
    expect(await screen.findByRole('status')).toHaveTextContent('Cargando…')
  })

  it('el catálogo enseña lo cazado y deja el resto en gris con candado', async () => {
    stubBackend({
      'GET /aventura/catalogo': () => ({
        species: [
          { speciesId: 1, scientificName: 'Platanus x hispanica', locations: 900, captured: true, capturedAt: '2026-12-05T10:00:00Z' },
          { speciesId: 2, scientificName: 'Melia azedarach', locations: 800, captured: false, capturedAt: null },
        ],
        captured: 1, total: 120, energy: { left: 3, max: 5 },
      }),
      'GET /species': () => ({ species: [] }),
    })
    renderAt('/aventura/coleccion')
    expect(await screen.findByText('1/120 especies')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Energía de hoy: 3 de 5' })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: 'Platanus x hispanica' })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: '2 · Sin cazar' })).toBeInTheDocument()
  })

  it('una planta cazada enseña su nombre y al tocarla se abre su ficha', async () => {
    stubBackend({
      'GET /aventura/catalogo': () => ({
        species: [{ speciesId: 1, scientificName: 'Platanus x hispanica', locations: 900, captured: true, capturedAt: '2026-12-05T10:00:00Z' }],
        captured: 1, total: 120, energy: { left: 3, max: 5 },
      }),
      'GET /species': () => ({ species: [{ id: 1, scientificName: 'Platanus x hispanica', names: [] }], returned: 1 }),
    })
    const onSelect = vi.fn()
    renderWithProviders(<AdventureCatalog onSelectSpecies={onSelect} />, { route: '/aventura/coleccion' })
    fireEvent.click(await screen.findByRole('button', { name: 'Platanus x hispanica' }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }))
  })

  it('con semillas se compra una pista de una planta sin cazar y se cobra', async () => {
    const withSeeds = makeState({ seeds: { unlocked: true, packs: 0, seeds: 6, perHunt: 5 } })
    const calls = stubBackend({
      'GET /aventura/estado': () => withSeeds,
      'GET /aventura/catalogo': () => ({
        species: [{ speciesId: 2, scientificName: 'Melia azedarach', locations: 800, captured: false, capturedAt: null }],
        captured: 0, total: 120, energy: { left: 5, max: 5 },
      }),
      'GET /species': () => ({ species: [] }),
      'POST /aventura/pistas': () => ({
        hint: { level: 'zona', speciesId: 2, cost: 2, zone: { latitude: 39.47, longitude: -0.376, radiusMeters: 250 } },
        state: { ...withSeeds, seeds: { unlocked: true, packs: 0, seeds: 4, perHunt: 5 } },
      }),
    })
    renderAt('/aventura/coleccion')
    fireEvent.click(await screen.findByRole('button', { name: 'Planta 1: pulsa para una pista' }))
    expect(screen.getByRole('button', { name: 'Ubicación exacta (4)' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Zona aproximada (2)' }))
    expect(await screen.findByText(/Búscala en esta zona \(unos 250 m/)).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/aventura/pistas')?.body).toEqual({ speciesId: 2, level: 'zona' })
    expect(screen.getByRole('link', { name: 'Ver en el mapa' })).toHaveAttribute('href', expect.stringContaining('openstreetmap.org'))
  })

  it('una planta fuera del catálogo no suma y ofrece hacer otra foto', async () => {
    stubBackend({})
    const result = { status: 'fuera-del-catalogo', speciesId: null, xp: 0, newAchievements: [], energy: { left: 5, max: 5 }, state: makeState() }
    renderAt({ pathname: '/aventura/captura', state: { result, name: 'Adelfa', photo: null } })
    expect(screen.getByRole('heading', { name: 'Planta aceptada' })).toBeInTheDocument()
    expect(screen.getByText(/Es Adelfa. Cuenta para tus misiones de caza/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hacer otra foto' }))
    expect(await screen.findByText('Cámara')).toBeInTheDocument()
  })

  it('una planta registrada enseña la XP ganada y los logros nuevos', () => {
    stubBackend({})
    const result = { status: 'registrada', speciesId: 1, xp: 15, newAchievements: ['cazador'], energy: { left: 4, max: 5 }, state: makeState() }
    renderAt({ pathname: '/aventura/captura', state: { result, name: 'Plátano de sombra', photo: null } })
    expect(screen.getByRole('heading', { name: '¡Planta registrada!' })).toBeInTheDocument()
    expect(screen.getByText('+15 XP')).toBeInTheDocument()
    expect(screen.getByText('¡Nuevo logro: Cazadora!')).toBeInTheDocument()
  })

  it('una planta registrada se enseña como carta botánica con su rareza y el estallido de pétalos', async () => {
    stubBackend({
      'GET /aventura/catalogo': () => ({
        species: [1, 2, 3, 4, 5, 6].map((n) => ({ speciesId: n, scientificName: `Sp ${n}`, locations: n * 10, captured: false, capturedAt: null })),
        captured: 0, total: 120, energy: { left: 5, max: 5 },
      }),
    })
    const result = { status: 'registrada', speciesId: 1, xp: 15, newAchievements: [], energy: { left: 4, max: 5 }, state: makeState() }
    renderAt({ pathname: '/aventura/captura', state: { result, name: 'Naranjo', photo: null } })
    expect(screen.getByText('Naranjo')).toBeInTheDocument()
    expect(screen.getByTestId('capture-bloom')).toBeInTheDocument()
    expect(await screen.findByText('Rara en València')).toBeInTheDocument()
  })

  it('la carta enseña la foto del catálogo cuando la planta llega de la ruta sin foto propia', async () => {
    stubBackend({
      'GET /aventura/catalogo': () => ({
        species: [{ speciesId: 1, scientificName: 'Citrus x aurantium', locations: 10, captured: true, capturedAt: null }],
        captured: 1, total: 120, energy: { left: 5, max: 5 },
      }),
      'GET /species': () => ({ returned: 1, species: [{ id: 1, scientificName: 'Citrus x aurantium', names: [], image: { url: 'https://example.org/naranjo.jpg' } }] }),
    })
    const result = { status: 'registrada', speciesId: 1, xp: 15, newAchievements: [], energy: { left: 4, max: 5 }, state: makeState() }
    const { container } = renderAt({ pathname: '/aventura/captura', state: { result, name: 'Naranjo', photo: null } })
    await waitFor(() => expect(container.querySelector('.botanic-card img[src="https://example.org/naranjo.jpg"]')).not.toBeNull())
  })

  it('sobres de semillas: aviso del primero, contador, abrir con animación y +semillas', async () => {
    const before = makeState({ capturesEnabled: true, seeds: { unlocked: true, packs: 1, seeds: 0, perHunt: 5 } })
    const after = makeState({ capturesEnabled: true, seeds: { unlocked: true, packs: 0, seeds: 8, perHunt: 5 } })
    const calls = stubBackend({
      'GET /aventura/estado': () => before,
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: before }),
      'GET /aventura/catalogo': () => ({ species: [], captured: 0, total: 120, energy: { left: 5, max: 5 } }),
      'GET /aventura/cerca': () => ({ target: null }),
      'POST /aventura/sobres/abrir': () => ({ seeds: 8, bonus: true, state: after }),
    })
    renderAt('/aventura/juego')
    const intro = await screen.findByRole('dialog', { name: '¡Has ganado tu primer sobre de semillas!' })
    fireEvent.click(within(intro).getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByRole('dialog', { name: '¡Has ganado tu primer sobre de semillas!' })).not.toBeInTheDocument()
    expect(screen.getByText('1 sobre sin abrir')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Abrir sobre' }))
    const dialog = await screen.findByRole('dialog', { name: 'Sobre de semillas' })
    const pack = within(dialog).getByRole('button', { name: 'Girar el sobre' })
    fireEvent.click(pack)
    expect(within(dialog).getByText('Con estas semillas harás crecer la planta de la zona brillante y podrás cazarla con una foto.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abrir el sobre' }))
    expect(await within(dialog).findByText('¡8 semillas!', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(within(dialog).getByText('¡Extra de suerte! Incluye 3 de regalo.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '¡Genial!' }))
    expect(await screen.findByText('8 semillas')).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/aventura/sobres/abrir')).toBe(true)
  })

  it('sin ningún sobre ganado no aparece la tarjeta de semillas', async () => {
    stubBackend({
      'GET /aventura/estado': () => makeState({ capturesEnabled: true, seeds: { unlocked: false, packs: 0, seeds: 0, perHunt: 5 } }),
      'POST /aventura/eventos': () => ({ recorded: false, xp: 0, newAchievements: [], state: makeState() }),
      'GET /aventura/catalogo': () => ({ species: [], captured: 0, total: 120, energy: { left: 5, max: 5 } }),
      'GET /aventura/cerca': () => ({ target: null }),
    })
    renderAt('/aventura/juego')
    await screen.findByText('Mi colección')
    expect(screen.queryByRole('region', { name: 'Semillas' })).not.toBeInTheDocument()
  })

  it('rutas de descubrimiento: cinco rutas con cinco plantas, progreso y ver en el mapa', async () => {
    const stop = (speciesId: number, scientificName: string, captured: boolean) => ({ speciesId, scientificName, captured, locationId: 1, latitude: 39.47, longitude: -0.37 })
    const names = ['Citrus aurantium', 'Phoenix dactylifera', 'Olea europaea', 'Punica granatum', 'Cercis siliquastrum']
    const route = (id: string, done: number) => {
      const stops = names.map((n, i) => stop(i + 1, n, i < done))
      return { id, start: { latitude: 39.47, longitude: -0.37 }, stops, captured: done, total: 5, completed: done === 5 }
    }
    stubBackend({
      'GET /aventura/rutas': () => ({ routes: [route('casco-antiguo', 2), route('jardin-del-turia', 5), route('ciudad-de-las-artes', 0), route('malvarrosa', 0), route('jardin-botanico', 0)] }),
      'GET /species': () => [],
    })
    renderAt('/aventura/rutas')
    const casco = await screen.findByRole('region', { name: 'Casco antiguo' })
    expect(within(casco).getByText('2/5')).toBeInTheDocument()
    expect(within(casco).getAllByLabelText('Cazada')).toHaveLength(2)
    expect(within(casco).getByRole('link', { name: 'Ver Olea europaea en el mapa' })).toHaveAttribute('href', '/mapa?verEspecie=3')
    expect(within(casco).getByRole('link', { name: 'Ir a cazar' })).toHaveAttribute('href', '/escanear')
    const turia = screen.getByRole('region', { name: 'Jardín del Turia' })
    expect(within(turia).getByText('¡Ruta completada! Has ganado un sobre de semillas.')).toBeInTheDocument()
    expect(screen.getAllByRole('region')).toHaveLength(5)
  })
})
