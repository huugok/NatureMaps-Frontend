import { ArrowLeft, Camera, Image as ImageIcon, Sprout } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { getDiscoveryRoutes, getNearbyTarget, seedHunt } from '../../services/adventure'
import type { CaptureResult, DiscoveryRoute, NearbyTarget } from '../../services/adventure'
import { AuthError } from '../../services/auth'
import { identifyPlant } from '../../services/identify'
import { useAdventureState } from './adventureState'
import { displayName, useSpeciesInfo } from './catalogNames'
import { directionBetween } from './nudges'
import { RouteOverlay, nearestRoute, projectStops } from './RouteOverlay'
import { simulatedPosition, walkSimulated } from '../../services/simulatedLocation'
import { FIELD_OF_VIEW, angleDelta, bearingBetween, offsetForDelta, useHeading } from './useHeading'
import { playRewardSound } from './music'
import type { CaptureResultState } from './CaptureResultPage'

/** A partir de esta distancia a la planta aparece la zona brillante. */
const ZONE_METERS = 20
/** Se vuelve a buscar la planta cercana cuando la persona se ha movido más de esto. */
const REFRESH_METERS = 25
/** Cada toque de «Avanzar» (solo con posición simulada) mueve esta distancia. */
const STEP_METERS = 2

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
  const position = usePosition()
  const camera = useCamera()
  const compass = useHeading()
  const [routes, setRoutes] = useState<DiscoveryRoute[]>([])
  const [target, setTarget] = useState<NearbyTarget | null>(null)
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
    if (!position || phase !== 'search') return
    if (lastQuery.current && meters(lastQuery.current, position) < REFRESH_METERS) return
    lastQuery.current = position
    getNearbyTarget(position.latitude, position.longitude)
      .then((res) => { setTarget(res.target); setSearched(true) })
      .catch(() => setSearched(true))
  }, [position, phase])

  const distance = position && target ? Math.round(meters(position, target)) : null
  useEffect(() => {
    if (phase === 'search' && distance !== null && distance <= ZONE_METERS && enoughSeeds) setPhase('zone')
  }, [phase, distance, enoughSeeds])

  // Con la planta ya crecida la ilustración se desvanece y queda la cámara libre.
  useEffect(() => {
    if (phase !== 'zone' || thrown < perHunt) return
    const grown = setTimeout(() => { setPhase('photo'); requestAnimationFrame(() => setFaded(true)) }, 1400)
    return () => clearTimeout(grown)
  }, [phase, thrown, perHunt])

  const throwSeed = () => {
    if (phase !== 'zone' || thrown >= perHunt || !inView) return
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
    const resultState: CaptureResultState = { result, name, photo: null }
    if (result.status === 'registrada') playRewardSound()
    navigate('/aventura/captura', { state: resultState, replace: true })
  }

  const check = async (found: { scientificName: string } | { speciesId: number }) => {
    if (!target) return
    setBusy(true)
    setMessage(t('adv.hunt.checking'))
    try {
      const result = await seedHunt(target.speciesId, found)
      if (result.status === 'no-coincide') setMessage(t('adv.hunt.notThis'))
      else finish(result)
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
      await check({ scientificName: best.scientificName })
    } catch {
      setMessage(t('adv.hunt.error'))
      setBusy(false)
    }
  }

  const shoot = async () => {
    const blob = await camera.snapshot()
    if (blob) void identifyBlob(blob)
    else galleryRef.current?.click()
  }

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (state && !state.profile) return <Navigate to="/aventura/datos" replace />

  // Con brújula la zona se queda anclada donde está la planta: se mueve al girar el móvil y,
  // si queda fuera de la vista, una flecha indica hacia qué lado girar. Sin sensor (ordenador) queda fija.
  const delta = compass.heading !== null && position && target ? angleDelta(bearingBetween(position, target), compass.heading) : null
  const inView = delta === null || Math.abs(delta) <= FIELD_OF_VIEW / 2
  const offsetX = delta === null ? 0 : offsetForDelta(delta, typeof window === 'undefined' ? 390 : window.innerWidth)

  const route = position ? nearestRoute(routes, position) : null
  const screen = { width: typeof window === 'undefined' ? 390 : window.innerWidth, height: typeof window === 'undefined' ? 844 : window.innerHeight }
  const projected = route && position ? projectStops(route, position, compass.heading, screen) : []

  // Solo con posición simulada (pruebas): «Avanzar» da un paso hacia donde mira el móvil, para andar por casa.
  const simulating = simulatedPosition() !== null
  const advance = () => {
    const toward = compass.heading ?? (position && target ? bearingBetween(position, target) : 0)
    const rad = (toward * Math.PI) / 180
    walkSimulated(Math.cos(rad) * STEP_METERS, Math.sin(rad) * STEP_METERS)
  }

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
        <RouteOverlay stops={projected} nameOf={(id, scientific) => displayName(info.get(id), scientific, lang)} />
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
      {phase === 'photo' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <Zone thrown={perHunt} perHunt={perHunt} flying={0} faded={faded} offsetX={offsetX} hidden={!inView} />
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
        {state && enoughSeeds && phase === 'search' && (
          <p className="font-bold text-pretty" aria-live="polite">
            {!position ? t('adv.hunt.locating')
              : !searched ? t('adv.hunt.locating')
                : !target ? t('adv.hunt.nothing')
                  : t('adv.hunt.approach', { distance: distance ?? 0, direction: t(`adv.dir.${direction ?? 'n'}` as Parameters<typeof t>[0]), zone: ZONE_METERS })}
          </p>
        )}
        {state && enoughSeeds && phase === 'search' && simulating && (
          <button type="button" onClick={advance} className="rounded-full bg-white px-6 py-3 font-bold text-[#0B4F52] active:scale-95">{t('adv.hunt.advance', { n: STEP_METERS })}</button>
        )}
        {phase === 'zone' && (
          <>
            <p className="font-bold text-pretty" aria-live="polite">{thrown < perHunt ? t('adv.hunt.zone') : t('adv.hunt.growing')}</p>
            <p className="text-small opacity-90">{t('adv.hunt.seedsLeft', { n: thrown, max: perHunt })}</p>
            {compass.needsPermission && (
              <button type="button" onClick={() => void compass.request()} className="rounded-full border-2 border-white/80 px-4 py-1.5 text-caption font-bold active:scale-95">{t('adv.hunt.compass')}</button>
            )}
            <button type="button" onClick={throwSeed} disabled={thrown >= perHunt} className="rounded-full bg-[#29A5AA] px-6 py-3 font-bold disabled:opacity-50 active:scale-95">
              <Sprout size={18} aria-hidden="true" className="mr-1.5 inline" />{t('adv.hunt.throw')}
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

const STAGE_NAMES = ['', 'semilla', 'brote', 'tallo', 'hojas', 'flor']

/** Zona brillante en el suelo con la planta pintada que va creciendo con cada semilla lanzada. */
function Zone({ thrown, perHunt, flying, faded = false, offsetX = 0, hidden = false }: { thrown: number; perHunt: number; flying: number; faded?: boolean; offsetX?: number; hidden?: boolean }) {
  const stage = Math.min(5, Math.round((thrown / perHunt) * 5))
  return (
    <div className="absolute left-1/2 top-[52%]" style={{ opacity: faded || hidden ? 0 : 1, transform: `translate(calc(-50% + ${offsetX}px), -50%)`, transition: 'opacity 1.6s ease-out, transform 0.15s linear' }}>
      <div className="relative grid size-64 place-items-center">
        <span aria-hidden="true" className="adv-zone absolute inset-0 rounded-full" />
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
        {flying > 0 && <span key={flying} aria-hidden="true" className="adv-throw absolute left-1/2 size-3 rounded-full bg-[#8B5A2B] shadow" />}
      </div>
    </div>
  )
}
