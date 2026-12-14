import { ArrowLeft, Camera, Image as ImageIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { getSpeciesList } from '../../services/ficha'
import { getDiscoveryRoutes, getNearbyTarget, seedHunt } from '../../services/adventure'
import type { CaptureResult, DiscoveryRoute, NearbyTarget } from '../../services/adventure'
import { AuthError } from '../../services/auth'
import { identifyPlant } from '../../services/identify'
import { useAdventureState } from './adventureState'
import { captureKey, saveCapturePhoto } from './capturePhotos'
import { displayName, useSpeciesInfo } from './catalogNames'
import { directionBetween } from './nudges'
import { RouteOverlay, nearestRoute, projectStops } from './RouteOverlay'
import { STRIDE_METERS, VIRTUAL_ZONE_METERS, buildVirtualRoute, moveAlong, virtualPhotos } from './virtualRoute'
import { useSteps } from './useSteps'
import { FIELD_OF_VIEW, angleDelta, bearingBetween, offsetForDelta, useHeading } from './useHeading'
import { playStepSound, playThrowSound } from './music'
import type { CaptureResultState } from './CaptureResultPage'

/** A partir de esta distancia a la planta aparece la zona brillante. */
const ZONE_METERS = 20
/** Se vuelve a buscar la planta cercana cuando la persona se ha movido más de esto. */
const REFRESH_METERS = 25
/** Punto de partida de la ruta virtual (da igual dónde: solo cuentan los pasos). */
const VIRTUAL_PROGRESS_KEY = 'naturemaps:virtual-route'
const VIRTUAL_ORIGIN = { latitude: 39.4699, longitude: -0.3763 }

function meters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const dLat = (b.latitude - a.latitude) * 111_320
  const dLon = (b.longitude - a.longitude) * 85_000
  return Math.hypot(dLat, dLon)
}

type Position = { latitude: number; longitude: number }
type Phase = 'search' | 'zone' | 'photo'

/** Posición actual (GPS real, o la simulada en las pruebas), vigilada mientras la pantalla está abierta. */
function usePosition(): Position | null {
  const [position, setPosition] = useState<Position | null>(null)
  useEffect(() => {
    if (!navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      (pos) => setPosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])
  return position
}

/** Cámara trasera como fondo. Si no hay cámara (p. ej. un ordenador), el fondo es un degradado verde. */
function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    if (!navigator.mediaDevices?.getUserMedia) return
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((track) => track.stop()); return }
        stream = s
        if (videoRef.current) videoRef.current.srcObject = s
        setLive(true)
      })
      .catch(() => {})
    return () => { cancelled = true; stream?.getTracks().forEach((track) => track.stop()) }
  }, [])
  const snapshot = useCallback((): Promise<Blob | null> => {
    const video = videoRef.current
    if (!video || !live || !video.videoWidth) return Promise.resolve(null)
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  }, [live])
  return { videoRef, live, snapshot }
}

/**
 * Caza con semillas: aparece una zona brillante en el suelo, se le lanzan las semillas y, al
 * crecer la planta pintada, se desvanece y toca hacer la foto de la planta de verdad. Solo si es
 * la especie buscada se consigue (y entonces cuestan las semillas); si no, no se pierde nada.
 */
export function SeedHunt() {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const { state, error } = useAdventureState()
  const info = useSpeciesInfo(lang)
  const gps = usePosition()
  const camera = useCamera()
  const compass = useHeading()
  const [params] = useSearchParams()
  const virtual = params.get('virtual') === '1'
  // Caza de especies (sin semillas): al llegar a la planta se pasa directamente a hacer la foto.
  const [virtualIdx, setVirtualIdx] = useState<number | null>(null)
  const [virtualPos, setVirtualPos] = useState<Position>(VIRTUAL_ORIGIN)
  const startHeading = useRef(0)
  const headingRef = useRef<number | null>(null)
  const position = virtual ? (virtualIdx !== null ? virtualPos : null) : gps
  const [routes, setRoutes] = useState<DiscoveryRoute[]>([])
  const [nearby, setNearby] = useState<NearbyTarget | null>(null)
  const [virtualRoute, setVirtualRoute] = useState<DiscoveryRoute | null>(null)
  const [searched, setSearched] = useState(false)
  const lastQuery = useRef<Position | null>(null)
  const [phase, setPhase] = useState<Phase>('search')
  const [thrown, setThrown] = useState(0)
  const [flying, setFlying] = useState(0)
  const [faded, setFaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const swipeStart = useRef<number | null>(null)

  // Ruta virtual: cada paso (acelerómetro o botón) avanza media zancada hacia donde mira el móvil.
  // En el ordenador no hay brújula ni acelerómetro: el rumbo se simula con las flechas (o los botones ◀ ▶) y
  // se anda con ↑ (o «Dar un paso»), de modo que la ruta se ve y se recorre igual que en el móvil.
  const desktop = virtual && compass.heading === null && typeof navigator !== 'undefined' && !navigator.maxTouchPoints
  const [deskHeading, setDeskHeading] = useState(0)
  const heading = compass.heading ?? (desktop ? deskHeading : null)
  useEffect(() => { headingRef.current = heading }, [heading])
  const stepForward = useCallback(() => {
    playStepSound()
    setVirtualPos((p) => moveAlong({ latitude: p.latitude, longitude: p.longitude }, headingRef.current ?? startHeading.current, STRIDE_METERS))
  }, [])
  const steps = useSteps(virtual && virtualIdx !== null && phase === 'search', stepForward)
  const turn = useCallback((degrees: number) => setDeskHeading((h) => (h + degrees + 360) % 360), [])
  useEffect(() => {
    if (!desktop || virtualIdx === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'a') turn(-6)
      else if (event.key === 'ArrowRight' || event.key === 'd') turn(6)
      else if ((event.key === 'ArrowUp' || event.key === 'w') && phase === 'search') stepForward()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [desktop, virtualIdx, phase, turn, stepForward])
  // Foto de cada especie para la ruta virtual: cada parada se ve como su planta.
  const [photos, setPhotos] = useState<Map<number, string>>(new Map())
  useEffect(() => {
    if (!virtual) return
    let cancelled = false
    getSpeciesList(lang).then((list) => { if (!cancelled) setPhotos(virtualPhotos(list)) }).catch(() => {})
    return () => { cancelled = true }
  }, [virtual, lang])
  const startVirtual = (idx: number, savedHeading?: number) => {
    const remaining = (routes[idx]?.stops ?? []).filter((stop) => !stop.captured)
    startHeading.current = savedHeading ?? compass.heading ?? 0
    try {
      if (remaining.length) sessionStorage.setItem(VIRTUAL_PROGRESS_KEY, JSON.stringify({ idx, heading: startHeading.current }))
      else sessionStorage.removeItem(VIRTUAL_PROGRESS_KEY)
    } catch { /* sin almacenamiento: hay que elegir la ruta otra vez */ }
    setVirtualPos(VIRTUAL_ORIGIN)
    setVirtualRoute(remaining.length ? buildVirtualRoute(`virtual-${idx + 1}`, VIRTUAL_ORIGIN, startHeading.current, remaining, idx === 0 ? 1 : -1) : null)
    setVirtualIdx(idx)
  }
  // Al volver de una captura se sigue con la misma ruta: la siguiente parada sin cazar.
  useEffect(() => {
    if (!virtual || virtualIdx !== null || routes.length === 0) return
    try {
      const saved = JSON.parse(sessionStorage.getItem(VIRTUAL_PROGRESS_KEY) ?? 'null') as { idx: number; heading: number } | null
      if (saved && routes[saved.idx]) startVirtual(saved.idx, saved.heading)
    } catch { /* nada guardado */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [virtual, virtualIdx, routes])
  const virtualStop = virtualRoute?.stops[0] ?? null
  const target: NearbyTarget | null = virtual
    ? (virtualStop && virtualStop.latitude !== null && virtualStop.longitude !== null && position
      ? { speciesId: virtualStop.speciesId, scientificName: virtualStop.scientificName, locationId: 0, latitude: virtualStop.latitude, longitude: virtualStop.longitude, distanceMeters: meters(position, { latitude: virtualStop.latitude, longitude: virtualStop.longitude }) }
      : null)
    : nearby
  const zoneMeters = virtual ? VIRTUAL_ZONE_METERS : ZONE_METERS

  useEffect(() => {
    let cancelled = false
    getDiscoveryRoutes().then((data) => { if (!cancelled) setRoutes(data.routes) }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const perHunt = state?.seeds?.perHunt ?? 5
  const enoughSeeds = (state?.seeds?.seeds ?? 0) >= perHunt

  // Buscar la planta del catálogo sin cazar más cercana; se repite si la persona se mueve mucho.
  // Una vez dentro de la zona la planta queda fijada.
  useEffect(() => {
    if (virtual || !position || phase !== 'search') return
    if (lastQuery.current && meters(lastQuery.current, position) < REFRESH_METERS) return
    lastQuery.current = position
    getNearbyTarget(position.latitude, position.longitude)
      .then((res) => { setNearby(res.target); setSearched(true) })
      .catch(() => setSearched(true))
  }, [position, phase, virtual])

  const distance = position && target ? Math.round(meters(position, target)) : null
  useEffect(() => {
    if (phase === 'search' && distance !== null && distance <= zoneMeters && enoughSeeds) setPhase('zone')
  }, [phase, distance, enoughSeeds, zoneMeters])

  // En pruebas, si no hay ninguna planta real cerca se pasa solo a las plantas virtuales a unos pasos.
  useEffect(() => {
    if (!virtual && state?.testTools && searched && !nearby && phase === 'search') navigate('/aventura/caza?virtual=1', { replace: true })
  }, [virtual, state?.testTools, searched, nearby, phase, navigate])

  // Con la planta ya crecida la ilustración se desvanece y queda la cámara libre.
  useEffect(() => {
    if (phase !== 'zone' || thrown < perHunt) return
    const grown = setTimeout(() => { setPhase('photo'); if (!virtual) requestAnimationFrame(() => setFaded(true)) }, 1400)
    return () => clearTimeout(grown)
  }, [phase, thrown, perHunt, virtual])

  const throwSeed = () => {
    if (phase !== 'zone' || thrown >= perHunt || !inView) return
    playThrowSound()
    setFlying((n) => n + 1)
    setThrown((n) => n + 1)
  }
  const onPointerDown = (event: PointerEvent) => { swipeStart.current = event.clientY }
  const onPointerUp = (event: PointerEvent) => {
    const start = swipeStart.current
    swipeStart.current = null
    // Un toque o un deslizamiento hacia arriba lanzan una semilla.
    if (start === null || event.clientY - start < 30) throwSeed()
  }

  const finish = (result: CaptureResult) => {
    const name = target ? displayName(info.get(target.speciesId), target.scientificName, lang) : ''
    const resultState: CaptureResultState = { result, name, photo: null, virtual: virtual ? '/aventura/caza?virtual=1' : undefined }
    navigate('/aventura/captura', { state: resultState, replace: true })
  }

  const check = async (found: { scientificName: string } | { speciesId: number }, photo?: Blob) => {
    if (!target) return
    setBusy(true)
    setMessage(t('adv.hunt.checking'))
    try {
      const result = await seedHunt(target.speciesId, found)
      if (result.status === 'no-coincide') setMessage(t('adv.hunt.notThis'))
      else {
        if (photo) void saveCapturePhoto(captureKey(target.speciesId, target.scientificName), photo)
        finish(result)
      }
    } catch (e) {
      setMessage(e instanceof AuthError && e.status === 409 ? e.message : t('adv.hunt.error'))
    } finally {
      setBusy(false)
    }
  }

  const identifyBlob = async (blob: Blob) => {
    setBusy(true)
    setMessage(t('adv.hunt.checking'))
    try {
      const identified = await identifyPlant(blob, 'caza.jpg')
      const best = identified.results[0]
      if (!best) { setMessage(t('adv.hunt.notThis')); setBusy(false); return }
      await check({ scientificName: best.scientificName }, blob)
    } catch {
      setMessage(t('adv.hunt.error'))
      setBusy(false)
    }
  }

  const shoot = async () => {
    // En la ruta virtual la planta es de mentira: el disparador da la foto por buena.
    if (virtual && target) { void check({ speciesId: target.speciesId }); return }
    const blob = await camera.snapshot()
    if (blob) void identifyBlob(blob)
    else galleryRef.current?.click()
  }

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (state && !state.profile) return <Navigate to="/aventura/datos" replace />

  // Con brújula la zona se queda anclada donde está la planta: se mueve al girar el móvil y,
  // si queda fuera de la vista, una flecha indica hacia qué lado girar. Sin sensor (ordenador) queda fija.
  const delta = heading !== null && position && target ? angleDelta(bearingBetween(position, target), heading) : null
  const inView = delta === null || Math.abs(delta) <= FIELD_OF_VIEW / 2
  const offsetX = delta === null ? 0 : offsetForDelta(delta, typeof window === 'undefined' ? 390 : window.innerWidth)

  const route = virtual ? virtualRoute : position ? nearestRoute(routes, position) : null
  const screen = { width: typeof window === 'undefined' ? 390 : window.innerWidth, height: typeof window === 'undefined' ? 844 : window.innerHeight }
  const projected = route && position ? projectStops(route, position, heading, screen, virtual ? 20 : undefined) : []

  const name = target ? displayName(info.get(target.speciesId), target.scientificName, lang) : ''
  const direction = position && target ? directionBetween({ lat: position.latitude, lon: position.longitude }, { lat: target.latitude, lon: target.longitude }) : null

  return (
    <div className="fixed inset-0 z-[1200] overflow-hidden bg-gradient-to-b from-[#1F4D3A] to-[#0B2B22] text-white">
      <video ref={camera.videoRef} autoPlay playsInline muted aria-hidden="true" className={`absolute inset-0 size-full object-cover ${camera.live ? '' : 'hidden'}`} />
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label={t('adv.hunt.back')}
        className="absolute left-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-10 grid size-11 place-items-center rounded-full bg-black/45 active:scale-95"
      >
        <ArrowLeft size={22} aria-hidden="true" />
      </button>

      {phase === 'search' && projected.length > 0 && (
        <RouteOverlay stops={projected} nameOf={(id, scientific) => displayName(info.get(id), scientific, lang)} width={screen.width} height={screen.height} glowMeters={virtual ? VIRTUAL_ZONE_METERS + 1.5 : undefined} range={virtual ? 20 : undefined} />
      )}
      {phase === 'zone' && (
        <div
          className="absolute inset-0 touch-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          role="group"
          aria-label={t('adv.hunt.zone')}
        >
          <Zone thrown={thrown} perHunt={perHunt} flying={flying} offsetX={offsetX} hidden={!inView} />
          {!inView && delta !== null && (
            <p role="status" className="absolute inset-x-0 top-[45%] px-6 text-center font-bold text-pretty">{delta > 0 ? '→ ' : '← '}{t('adv.hunt.turn')}</p>
          )}
        </div>
      )}
      {phase === 'photo' && virtual && target && (
        <div className="pointer-events-none absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2" style={{ transform: `translate(calc(-50% + ${offsetX}px), -50%)` }}>
          <span aria-hidden="true" className="adv-ground absolute left-1/2 top-[88%] ml-[-8rem] h-24 w-64 rounded-[50%]" />
          <img src={photos.get(target.speciesId) ?? '/ar-plantas/planta5.jpg'} alt={name} className="relative size-64 rounded-full border-4 border-[#CFFF9E] object-cover shadow-[0_0_40px_10px_rgba(156,255,107,0.6)]" />
        </div>
      )}
      {phase === 'photo' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <Zone thrown={perHunt} perHunt={perHunt} flying={0} faded={faded || virtual} offsetX={offsetX} hidden={!inView} />
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/70 to-transparent p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-center">
        {error !== null && <p role="alert" className="font-bold">{t('adv.hunt.error')}</p>}
        {state && !enoughSeeds && (
          <>
            <p className="font-bold text-pretty">{t('adv.hunt.needSeeds', { n: perHunt })}</p>
            <Link to="/aventura/juego" className="rounded-full bg-white px-5 py-3 font-bold text-[#0B4F52]">{t('adv.hunt.back')}</Link>
          </>
        )}
        {state && enoughSeeds && phase === 'search' && virtual && virtualIdx === null && (
          <>
            <p className="font-bold text-pretty">{t('adv.virtual.intro')}</p>
            {(compass.needsPermission || steps.needsPermission) && (
              <button type="button" onClick={() => { void compass.request(); void steps.request() }} className="rounded-full border-2 border-white/80 px-4 py-1.5 text-caption font-bold active:scale-95">{t('adv.virtual.sensors')}</button>
            )}
            <div className="flex gap-3">
              {[0, 1].map((idx) => (
                <button key={idx} type="button" disabled={!routes[idx]} onClick={() => startVirtual(idx)} className="rounded-full bg-[#A34A2A] px-5 py-3 font-bold text-white active:scale-95 disabled:opacity-50">
                  {t(idx === 0 ? 'adv.virtual.route1' : 'adv.virtual.route2')}
                </button>
              ))}
            </div>
          </>
        )}
        {state && enoughSeeds && phase === 'search' && virtual && virtualIdx !== null && (
          !target ? <p className="font-bold text-pretty">{t('adv.virtual.noStops')}</p> : (
            <>
              <p className="font-bold text-pretty" aria-live="polite">
                {t('adv.virtual.follow')} · {t('adv.virtual.steps', { n: Math.max(0, Math.ceil(((distance ?? 0) - zoneMeters) / STRIDE_METERS)) })}
              </p>
              {(compass.needsPermission || steps.needsPermission) && (
                <button type="button" onClick={() => { void compass.request(); void steps.request() }} className="rounded-full border-2 border-white/80 px-4 py-1.5 text-caption font-bold active:scale-95">{t('adv.virtual.sensors')}</button>
              )}
              {desktop && (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => turn(-12)} aria-label={t('adv.virtual.turnLeft')} className="grid size-11 place-items-center rounded-full border-2 border-white/80 font-bold active:scale-95">◀</button>
                  <button type="button" onClick={stepForward} className="rounded-full bg-white px-6 py-3 font-bold text-[#0B4F52] active:scale-95">{t('adv.virtual.step')}</button>
                  <button type="button" onClick={() => turn(12)} aria-label={t('adv.virtual.turnRight')} className="grid size-11 place-items-center rounded-full border-2 border-white/80 font-bold active:scale-95">▶</button>
                </div>
              )}
              {desktop && <p className="text-caption text-white/80">{t('adv.virtual.desktop')}</p>}
              {!desktop && <button type="button" onClick={stepForward} className="rounded-full bg-white px-6 py-3 font-bold text-[#0B4F52] active:scale-95">{t('adv.virtual.step')}</button>}
            </>
          )
        )}
        {state && enoughSeeds && phase === 'search' && !virtual && (
          <p className="font-bold text-pretty" aria-live="polite">
            {!position ? t('adv.hunt.locating')
              : !searched ? t('adv.hunt.locating')
                : !target ? t('adv.hunt.nothing')
                  : t('adv.hunt.approach', { distance: distance ?? 0, direction: t(`adv.dir.${direction ?? 'n'}` as Parameters<typeof t>[0]), zone: ZONE_METERS })}
          </p>
        )}
        {phase === 'zone' && (
          <>
            <p className="font-bold text-pretty" aria-live="polite">{thrown < perHunt ? t('adv.hunt.zone') : t('adv.hunt.growing')}</p>
            <p className="text-small opacity-90">{t('adv.hunt.seedsLeft', { n: thrown, max: perHunt })}</p>
            {compass.needsPermission && (
              <button type="button" onClick={() => void compass.request()} className="rounded-full border-2 border-white/80 px-4 py-1.5 text-caption font-bold active:scale-95">{t('adv.hunt.compass')}</button>
            )}
            <button type="button" onClick={throwSeed} disabled={thrown >= perHunt} className="flex flex-col items-center gap-1 font-bold disabled:opacity-50 active:scale-95">
              <SeedPacket />
              <span>{t('adv.hunt.throw')}</span>
            </button>
          </>
        )}
        {phase === 'photo' && (
          <>
            <p className="font-display text-heading text-pretty" aria-live="polite">{t('adv.hunt.photo')}</p>
            {name && <p className="text-small opacity-90">{name}</p>}
            {message && <p role="status" className="font-bold text-pretty">{message}</p>}
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => galleryRef.current?.click()} disabled={busy} aria-label={t('adv.hunt.gallery')} className="grid size-12 place-items-center rounded-full bg-white/20 active:scale-95 disabled:opacity-50">
                <ImageIcon size={22} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => void shoot()} disabled={busy} aria-label={t('adv.hunt.shoot')} className="grid size-16 place-items-center rounded-full bg-white text-[#0B4F52] shadow-raised active:scale-95 disabled:opacity-50">
                <Camera size={28} aria-hidden="true" />
              </button>
              <span className="size-12" aria-hidden="true" />
            </div>
            {state?.testTools && target && (
              <button type="button" onClick={() => void check({ speciesId: target.speciesId })} disabled={busy} className="rounded-full border-2 border-dashed border-white/80 px-4 py-1.5 text-caption font-bold active:scale-95 disabled:opacity-50">
                {t('adv.hunt.simulate')}
              </button>
            )}
          </>
        )}
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void identifyBlob(file)
          }}
        />
      </div>
    </div>
  )
}

/** Botón en forma de sobre de semillas, como los del juego. */
function SeedPacket() {
  return (
    <svg aria-hidden="true" viewBox="0 0 56 76" width="56" height="76" className="drop-shadow-lg">
      <path d="M6 10 L50 10 L52 70 Q28 76 4 70 Z" fill="#F4E3B5" stroke="#8A5A2B" strokeWidth="3" strokeLinejoin="round" />
      <path d="M6 10 L50 10 L46 24 L10 24 Z" fill="#29A5AA" stroke="#0B4F52" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M28 58 C20 52 20 42 28 36 C36 42 36 52 28 58Z" fill="#4FA874" stroke="#2E6E48" strokeWidth="2" />
      <path d="M28 58 L28 40" stroke="#2E6E48" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

const STAGE_NAMES = ['', 'semilla', 'brote', 'tallo', 'hojas', 'flor']

/** Zona brillante en el suelo con la planta pintada que va creciendo con cada semilla lanzada. */
function Zone({ thrown, perHunt, flying, faded = false, offsetX = 0, hidden = false }: { thrown: number; perHunt: number; flying: number; faded?: boolean; offsetX?: number; hidden?: boolean }) {
  const stage = Math.min(5, Math.round((thrown / perHunt) * 5))
  return (
    <div className="absolute left-1/2 top-[52%]" style={{ opacity: faded || hidden ? 0 : 1, transform: `translate(calc(-50% + ${offsetX}px), -50%)`, transition: 'opacity 1.6s ease-out, transform 0.15s linear' }}>
      <div className="relative grid size-64 place-items-center">
        <span aria-hidden="true" className="adv-zone absolute inset-0 rounded-full" />
        <span aria-hidden="true" className="adv-ground absolute left-1/2 top-[68%] ml-[-7.5rem] h-24 w-60 rounded-[50%]" />
        <svg viewBox="0 0 120 140" width="170" height="200" role="img" aria-label={STAGE_NAMES[stage]} className="relative overflow-visible">
          <ellipse cx="60" cy="124" rx="34" ry="9" fill="#6B4423" opacity="0.85" />
          {stage >= 1 && <ellipse cx="60" cy="121" rx="5" ry="3" fill="#8B5A2B" />}
          {stage >= 2 && <path d="M60 121 C60 110 58 104 60 98" stroke="#4FA874" strokeWidth="3" strokeLinecap="round" fill="none" className="adv-grow" />}
          {stage >= 3 && <path d="M60 98 C58 80 62 62 60 44" stroke="#3E8E5A" strokeWidth="4.5" strokeLinecap="round" fill="none" className="adv-grow" />}
          {stage >= 4 && (
            <g className="adv-grow">
              <path d="M60 82 C42 80 28 68 30 54 C46 56 60 66 60 82Z" fill="#6CC08B" />
              <path d="M60 68 C78 66 92 54 88 40 C72 42 60 54 60 68Z" fill="#4FA874" />
            </g>
          )}
          {stage >= 5 && (
            <g className="adv-grow">
              <circle cx="60" cy="38" r="9" fill="#F2A7B8" />
              <circle cx="50" cy="30" r="8" fill="#F7C6D2" />
              <circle cx="70" cy="30" r="8" fill="#F7C6D2" />
              <circle cx="60" cy="22" r="8" fill="#F2A7B8" />
              <circle cx="60" cy="31" r="5" fill="#F4C24B" />
            </g>
          )}
        </svg>
        {flying > 0 && <span key={flying} aria-hidden="true" className="adv-throw adv-seed-glow absolute left-1/2 size-4 rounded-full" />}
        {flying > 0 && <span key={`land-${flying}`} aria-hidden="true" className="adv-landing absolute left-1/2 top-[66%] size-16 rounded-full" />}
      </div>
    </div>
  )
}
