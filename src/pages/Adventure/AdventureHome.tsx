import { Award, ChevronDown, ChevronRight, Circle, Image, Leaf, Lock, MapPinned, Music, Settings as SettingsIcon, UserRound, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthError } from '../../services/auth'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { applyReward, claimMission, getAdventureCatalog, runAdventureTest, sendAdventureEvent, updateAdventureProfile } from '../../services/adventure'
import type { AdventureCatalog, AdventureState, TitleForm, AdventureTestAction, Mission, Reward, RewardType } from '../../services/adventure'
import { MissionRow } from './MissionRow'
import { useClaimFx } from './useClaimFx'
import { AdventureButton, AdventureDialog, AdventureError, AdventureShell, AdventureLoading } from './AdventureShell'
import { useAdventureState } from './adventureState'
import { useAdventureFeedback } from './useAdventureFeedback'
import { Avatar } from './Avatar'
import { EnergyChip } from './EnergyChip'
import { NearbyCard } from './NearbyCard'
import { Companion } from './Companion'
import { SeedPacks } from './SeedPacks'
import { useNearbyTarget } from './useNearbyTarget'
import type { NearbyNudge } from './nudges'
import { readProfilePhoto, resizePhoto, saveProfilePhoto } from './profilePhoto'
import { backgroundMusic, musicEnabled, setMusicEnabled, startBackgroundMusic, stopBackgroundMusic, subscribeBackgroundMusic } from './music'
import { ACHIEVEMENT_COLORS, achievementName, baseTitle, formText, rewardName } from './names'

const REWARD_ICONS: Record<RewardType, typeof Award> = { title: Award, frame: Circle, background: Image, melody: Music }
const REWARD_ORDER: RewardType[] = ['title', 'frame', 'background', 'melody']
const GUIDE_STEPS = 5

/** Pantalla principal del modo aventura (pantalla 2 del diseño). */
export function AdventureHome() {
  const { state, setState, error, reload } = useAdventureState()
  const opened = useRef(false)
  // Logros, nivel y premios ganados, y los pop-ups que animan a seguir jugando.
  // NM-29: la planta del catálogo más cercana entra en los pop-ups, con distancia y dirección.
  const { nearby, settled } = useNearbyTarget(Boolean(state?.capturesEnabled && state.profile?.guideSeen))
  const { update, requestNudge, overlays } = useAdventureFeedback({
    state, setState, nearby, ready: Boolean(state?.profile?.guideSeen) && settled,
  })

  // Abrir el modo cuenta para la misión diaria (el backend lo apunta una vez al día).
  useEffect(() => {
    if (!state?.profile || opened.current) return
    opened.current = true
    sendAdventureEvent({ kind: 'mode_opened' }).then((result) => update(result.state)).catch(requestNudge)
  }, [state, update, requestNudge])

  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (error !== null) return <AdventureShell title=" "><AdventureError onRetry={reload} /></AdventureShell>
  if (!state) return <AdventureShell title=" "><AdventureLoading rows={4} /></AdventureShell>
  if (!state.profile) return <Navigate to="/aventura/datos" replace />
  return <><AdventureHomeView state={state} onChange={update} nearby={nearby} />{overlays}</>
}

function AdventureHomeView({ state, onChange, nearby }: { state: AdventureState; onChange: (s: AdventureState) => void; nearby: NearbyNudge | null }) {
  const { t, lang } = useApp()
  const { user } = useAuth()
  const navigate = useNavigate()
  // Solo pruebas: aviso de planta cercana simulado para ver al compañero sin salir de casa.
  const [fakeNearby, setFakeNearby] = useState<NearbyNudge | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])
  const profile = state.profile!
  const form = profile.titleForm
  const [guide, setGuide] = useState<number | null>(profile.guideSeen ? null : 1)
  const [dialog, setDialog] = useState<Reward | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [photo, setPhoto] = useState<string | null>(() => readProfilePhoto(user?.id))
  const [catalog, setCatalog] = useState<AdventureCatalog | null>(null)

  // Colección y energía (NM-29). Se recarga cuando cambia la XP (p. ej. tras una caza).
  useEffect(() => {
    if (!state.capturesEnabled) return
    let cancelled = false
    getAdventureCatalog().then((data) => { if (!cancelled) setCatalog(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [state.capturesEnabled, state.xp])

  const pickPhoto = async (file: File) => {
    setMessage(null)
    try {
      const dataUrl = await resizePhoto(file)
      if (!user || !saveProfilePhoto(user.id, dataUrl)) throw new Error('No se pudo guardar')
      setPhoto(dataUrl)
    } catch {
      setMessage(t('adv.photo.error'))
    }
  }

  const daily = state.missions.filter((m) => m.period === 'diaria' && !m.pending)
  const dailyMission = daily.find((m) => !m.claimed) ?? null
  const title = profile.applied.title ? rewardName(profile.applied.title, lang, form) : baseTitle(lang, form)
  const percent = Math.round((state.xpInLevel / state.xpForNext) * 100)

  const finishGuide = () => {
    setGuide(null)
    updateAdventureProfile({ guideSeen: true }).then(onChange).catch(() => {})
  }

  const { justClaimed, celebrateClaim } = useClaimFx()
  // Durante el estallido se sigue viendo la misión recién recogida; luego pasa a la siguiente.
  const shownMission = (justClaimed ? daily.find((m) => m.id === justClaimed) : undefined) ?? dailyMission
  const simulateHunt = async () => {
    setMessage(null)
    try {
      onChange((await runAdventureTest('caza')).state)
    } catch (e) {
      setMessage(e instanceof AuthError && e.status === 409 ? e.message : t('adv.test.error'))
    }
  }

  const claim = async (mission: Mission) => {
    setMessage(null)
    try {
      onChange(await claimMission(mission.id))
      celebrateClaim(mission.id)
    } catch {
      setMessage(t('adv.missions.error'))
    }
  }

  const changeReward = async (reward: Reward, apply: boolean) => {
    setBusy(true)
    setMessage(null)
    try {
      onChange(await applyReward(reward.type, apply ? reward.id : null))
      if (reward.type === 'melody') {
        if (apply) { setMusicEnabled(true); startBackgroundMusic(reward.id) } else stopBackgroundMusic()
      }
      setDialog(null)
    } catch {
      setMessage(t('adv.reward.error'))
    } finally {
      setBusy(false)
    }
  }

  const melody = profile.applied.melody
  const track = useSyncExternalStore(subscribeBackgroundMusic, backgroundMusic)
  const playing = track !== null
  // Si venía sonando la música de la entrada, sigue sonando en el inicio y se avisa de cómo pararla.
  const [introHint, setIntroHint] = useState(() => backgroundMusic() === 'intro')
  // La melodía aplicada suena en bucle mientras se está en el modo (salvo que la hayan pausado); sin melodía
  // aplicada sigue la música de la entrada si estaba sonando.
  useEffect(() => {
    if (melody && musicEnabled()) startBackgroundMusic(melody)
    else if (!melody && backgroundMusic() !== 'intro') stopBackgroundMusic()
  }, [melody])
  const toggleMusic = () => {
    setIntroHint(false)
    setMusicEnabled(!playing)
    if (playing) stopBackgroundMusic()
    else startBackgroundMusic(melody ?? 'intro')
  }

  const inUse = (reward: Reward) => profile.applied[reward.type] === reward.id
  const rewards = [...state.rewards].sort((a, b) => REWARD_ORDER.indexOf(a.type) - REWARD_ORDER.indexOf(b.type) || Number(b.unlocked) - Number(a.unlocked))

  return (
    <AdventureShell
      title={t('adv.home.title')}
      background={profile.applied.background}
      actions={
        // Flecha desplegable fija arriba a la derecha que muestra u oculta los botones circulares.
        <div ref={menuRef} className="fixed right-4 top-[calc(20px+var(--app-top-inset)+env(safe-area-inset-top,0px))] z-[1100] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Opciones"
            aria-expanded={menuOpen}
            className={`grid size-11 place-items-center rounded-full adv-icon-btn backdrop-blur-md transition active:scale-95 ${menuOpen || playing ? 'ring-2 ring-[#29A5AA]' : ''}`}
          >
            <ChevronDown size={20} aria-hidden="true" className={`transition-transform duration-200 ${menuOpen ? 'rotate-180' : ''}`} />
          </button>
          {menuOpen && (
            <div className="mt-2 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleMusic}
                aria-label={playing ? t('adv.reward.pause') : t('adv.reward.play')}
                aria-pressed={playing}
                className={`liquid-glass-pill grid size-11 place-items-center rounded-full text-[#0B4F52] transition active:scale-95 ${playing ? 'ring-2 ring-[#29A5AA]' : ''}`}
              >
                {playing ? <Music size={20} aria-hidden="true" className="text-[#29A5AA] animate-pulse" /> : <VolumeX size={20} aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); navigate('/perfil') }}
                aria-label={t('profile.title')}
                className="liquid-glass-pill grid size-11 place-items-center rounded-full text-[#0B4F52] transition active:scale-95"
              >
                <UserRound size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); navigate('/ajustes') }}
                aria-label={t('settings.title')}
                className="liquid-glass-pill grid size-11 place-items-center rounded-full text-[#0B4F52] transition active:scale-95"
              >
                <SettingsIcon size={20} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      }
    >
      <GuideSection step={1} active={guide}>
        <section aria-label={user?.name ?? ''} className="adv-glass flex items-center gap-4 rounded-card p-4">
          <Avatar name={user?.name ?? '?'} frame={profile.applied.frame} photo={photo} onPickPhoto={(file) => void pickPhoto(file)} pickLabel={t('adv.photo.change')} />
          <div className="min-w-0 flex-1">
            <p className="text-caption font-bold uppercase tracking-wide text-[#0B787C]">{formText('profile', lang, form)}</p>
            <Link to="/perfil" className="flex items-center gap-1 rounded-control font-display text-heading hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]">
              <span className="truncate">{user?.name}</span>
              <ChevronRight size={18} aria-hidden="true" className="shrink-0 opacity-70" />
            </Link>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-[#29A5AA] px-2.5 py-0.5 text-caption font-bold text-white">{t('adv.level', { level: state.level })}</span>
              {title && <span className="rounded-full bg-[#E6F6F3] px-2.5 py-0.5 text-caption font-bold text-[#0B4F52]">{title}</span>}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#C1E1DD]" role="progressbar" aria-valuemin={0} aria-valuemax={state.xpForNext} aria-valuenow={state.xpInLevel} aria-label={t('adv.xp.aria', { xp: state.xpInLevel, next: state.xpForNext })}>
              <div className="h-full rounded-full bg-[#29A5AA]" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-caption">{t('adv.xp', { xp: state.xpInLevel, next: state.xpForNext })}</p>
          </div>
        </section>
      </GuideSection>

      {message && <p role="alert" className="rounded-control bg-white/90 px-4 py-2 font-bold text-danger">{message}</p>}
      {introHint && playing && (
        <p role="status" className="adv-glass flex items-center gap-2 rounded-control px-4 py-2 text-small font-bold">
          <Music size={18} aria-hidden="true" className="shrink-0" />
          <span className="flex-1">{t('adv.intro.musicKeeps')}</span>
          <button type="button" onClick={() => setIntroHint(false)} className="rounded-full px-2 underline">{t('adv.intro.musicHintOk')}</button>
        </p>
      )}

      {state.capturesEnabled && guide === null && (
        <section aria-label={t('adv.howto.title')} className="adv-glass flex flex-col gap-2 rounded-card p-4">
          <h2 className="font-bold">{t('adv.howto.title')}</h2>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-small">
            <li>{t('adv.howto.1')}</li>
            <li>{t('adv.howto.2')}</li>
            <li>{t('adv.howto.3')}</li>
          </ol>
          <p className="text-caption opacity-80">{t('adv.howto.camera')}</p>
        </section>
      )}
      {state.capturesEnabled && guide === null && <NearbyCard nearby={fakeNearby ?? nearby} />}
      <Companion key={fakeNearby?.speciesId ?? 'real'} nearby={fakeNearby ?? nearby} />
      {state.capturesEnabled && state.seeds && guide === null && <SeedPacks seeds={state.seeds} onChange={onChange} />}

      <GuideSection step={2} active={guide}>
        <section className="adv-glass rounded-card p-4">
          <SectionTitle title={t('adv.home.daily')} to="/aventura/misiones" linkLabel={t('adv.home.allMissions')} />
          {shownMission ? <MissionRow mission={shownMission} justClaimed={justClaimed === shownMission.id} onClaim={claim} onSimulate={state.testTools ? () => void simulateHunt() : undefined} /> : <p className="font-bold">{t('adv.home.allDone')}</p>}
        </section>
      </GuideSection>

      <GuideSection step={3} active={guide}>
        <Link to="/aventura/coleccion" className="adv-glass flex items-center gap-3 rounded-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]">
          <Leaf size={28} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{t('adv.home.collection')}</p>
            <p className="text-small opacity-90">
              {catalog ? t('adv.catalog.count', { captured: catalog.captured, total: catalog.total }) : t('adv.home.collectionDesc')}
            </p>
          </div>
          {catalog
            ? <EnergyChip energy={catalog.energy} />
            : !state.capturesEnabled && <span className="rounded-full bg-[#E6F6F3] px-2.5 py-0.5 text-caption font-bold text-[#0B4F52]">{t('adv.pending.title')}</span>}
        </Link>
      </GuideSection>

      {state.capturesEnabled && guide === null && (
        <Link to="/aventura/rutas" className="adv-glass flex items-center gap-3 rounded-card p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]">
          <MapPinned size={28} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{t('adv.routes.card')}</p>
            <p className="text-small opacity-90">{t('adv.routes.cardDesc')}</p>
          </div>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
      )}
      <GuideSection step={4} active={guide}>
        <section className="adv-glass rounded-card p-4">
          <SectionTitle title={t('adv.home.achievements')} to="/aventura/logros" linkLabel={t('adv.home.seeAll')} />
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {[...state.achievements].sort((x, y) => Number(y.unlocked) - Number(x.unlocked)).map((a) => {
              const [strong, soft] = ACHIEVEMENT_COLORS[a.id] ?? ['#2E7D4F', '#6CC08B']
              const name = achievementName(a.id, lang, form)
              return (
                <li key={a.id} className="flex w-20 shrink-0 flex-col items-center gap-1 text-center">
                  <span
                    className="grid size-14 place-items-center rounded-full"
                    style={{ background: a.unlocked ? `linear-gradient(135deg, ${soft}, ${strong})` : 'radial-gradient(circle, #F4FAF8 60%, #C1E1DD 62%)' }}
                    aria-label={`${name}: ${a.unlocked ? t('adv.ach.unlocked') : t('adv.home.locked')}`}
                    role="img"
                  >
                    {a.unlocked ? <Award size={24} aria-hidden="true" /> : <Lock size={18} aria-hidden="true" className="opacity-70" />}
                  </span>
                  <span className={`text-caption leading-tight ${a.unlocked ? '' : 'opacity-70'}`}>{name}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </GuideSection>

      <GuideSection step={5} active={guide}>
        <section className="adv-glass rounded-card p-4">
          <h2 className="mb-3 font-bold">{t('adv.home.rewards')}</h2>
          <ul className="flex flex-wrap gap-2">
            {rewards.map((reward) => {
              const Icon = reward.unlocked ? REWARD_ICONS[reward.type] : Lock
              const used = inUse(reward)
              return (
                <li key={reward.id}>
                  <button
                    type="button"
                    onClick={() => setDialog(reward)}
                    aria-label={`${rewardName(reward.id, lang, form)} · ${t(`adv.reward.type.${reward.type}`)}${used ? ` · ${t('adv.home.inUse')}` : ''}${reward.unlocked ? '' : ` · ${t('adv.home.locked')}`}`}
                    className={`flex min-h-10 items-center gap-1.5 rounded-full px-3 text-small font-bold transition active:scale-95 ${
                      used ? 'bg-[#29A5AA] text-white' : reward.unlocked ? 'bg-[#E6F6F3] text-[#0B4F52]' : 'bg-[#12393A]/5 opacity-60'
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {rewardName(reward.id, lang, form)}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </GuideSection>

      {state.testTools && <VirtualRouteCard />}
      {state.testTools && <TestPanel onChange={onChange} onFakeNearby={() => setFakeNearby({ speciesId: -Date.now() % 1_000_000_000, name: t('adv.test.nearby.name'), distance: 120, latitude: 39.4699, longitude: -0.3763, direction: 'n' })} />}

      {dialog && (
        <RewardDialog
          reward={dialog}
          state={state}
          used={inUse(dialog)}
          busy={busy}
          onApply={(apply) => void changeReward(dialog, apply)}
          onClose={() => setDialog(null)}
        />
      )}

      {guide !== null && (
        <GuideBubble
          step={guide}
          form={form}
          onNext={() => (guide >= GUIDE_STEPS ? finishGuide() : setGuide(guide + 1))}
          onSkip={finishGuide}
        />
      )}
    </AdventureShell>
  )
}

function SectionTitle({ title, to, linkLabel }: { title: string; to: string; linkLabel: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="font-bold">{title}</h2>
      <Link to={to} className="flex items-center gap-0.5 text-small font-bold underline-offset-2 hover:underline">
        {linkLabel}
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </div>
  )
}

function RewardDialog({ reward, state, used, busy, onApply, onClose }: {
  reward: Reward
  state: AdventureState
  used: boolean
  busy: boolean
  onApply: (apply: boolean) => void
  onClose: () => void
}) {
  const { t, lang } = useApp()
  const form = state.profile!.titleForm
  const name = rewardName(reward.id, lang, form)
  if (!reward.unlocked) {
    const hint = reward.achievement
      ? t('adv.reward.lockedHint', { name: achievementName(reward.achievement, lang, form) })
      : t('adv.reward.levelHint', { level: reward.level ?? 0 })
    return (
      <AdventureDialog title={name} onClose={onClose} actions={<AdventureButton variant="plain" onClick={onClose}>{t('adv.reward.notNow')}</AdventureButton>}>
        <p className="font-bold text-muted">{t(`adv.reward.type.${reward.type}`)} · {t('adv.home.locked')}</p>
        <p>{hint}</p>
      </AdventureDialog>
    )
  }
  return (
    <AdventureDialog
      title={used ? t('adv.reward.remove.title') : t('adv.reward.apply.title')}
      onClose={onClose}
      actions={
        <>
          <AdventureButton variant="accent" disabled={busy} onClick={() => onApply(!used)}>{used ? t('adv.reward.remove') : t('adv.reward.apply')}</AdventureButton>
          <AdventureButton variant="plain" onClick={onClose}>{t('adv.reward.notNow')}</AdventureButton>
        </>
      }
    >
      <p className="font-display text-heading">{name}</p>
      <p className="font-bold text-muted">{t(`adv.reward.type.${reward.type}`)}</p>
    </AdventureDialog>
  )
}

function GuideSection({ step, active, children }: { step: number; active: number | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const on = active === step
  useEffect(() => {
    if (on) ref.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, [on])
  return (
    <div ref={ref} data-guide-step={step} className={on ? 'relative z-[1260] rounded-card ring-4 ring-[#0B787C]' : undefined}>
      {children}
    </div>
  )
}

/** Bocadillos de la guía: solo la primera vez que se entra al modo. */
function GuideBubble({ step, form, onNext, onSkip }: { step: number; form: TitleForm; onNext: () => void; onSkip: () => void }) {
  const { t, lang } = useApp()
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[1250] bg-[#12393A]/40" />
      <div role="dialog" aria-modal="true" aria-label={t('adv.guide.label')} className="fixed inset-x-4 bottom-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+68px)] z-[1270] rounded-card bg-surface p-5 text-ink shadow-float">
        <p className="text-body">{step === 2 ? formText('guide2', lang, form) : t(`adv.guide.${step}` as Parameters<typeof t>[0])}</p>
        <div className="mt-4 flex items-center gap-3">
          <span className="text-caption font-bold text-muted">{t('adv.guide.step', { n: step, total: GUIDE_STEPS })}</span>
          <button type="button" onClick={onSkip} className="ml-auto min-h-11 px-3 font-bold text-accent">{t('adv.guide.skip')}</button>
          <AdventureButton variant="accent" onClick={onNext}>{step >= GUIDE_STEPS ? t('adv.guide.done') : t('adv.guide.next')}</AdventureButton>
        </div>
      </div>
    </>
  )
}

const TEST_ACTIONS: AdventureTestAction[] = ['ruta', 'ruta-rapida', 'ruta-madrugada', 'caza', 'sobre', 'todo', 'reiniciar']

/**
 * Panel de pruebas: solo aparece con el backend local (npm run dev:local o dev:snapshot). Simula lo que
 * la app aún no puede hacer (terminar rutas) y caza una planta sin cámara ni Pl@ntNet,
 * para revisar logros, misiones, niveles y premios.
 */
/** Solo pruebas: ruta virtual en la cámara para probar la caza andando por casa. */
function VirtualRouteCard() {
  const { t } = useApp()
  return (
    <section aria-label={t('adv.virtual.title')} className="adv-glass flex flex-col gap-2 rounded-card border-2 border-dashed border-[#29A5AA] p-4">
      <h2 className="font-bold">{t('adv.virtual.title')}</h2>
      <p className="text-small">{t('adv.virtual.desc')}</p>
      <Link to="/aventura/caza?virtual=1" className="rounded-full bg-[#29A5AA] px-5 py-3 text-center font-bold text-white active:scale-95">{t('adv.virtual.start')}</Link>
    </section>
  )
}

function TestPanel({ onChange, onFakeNearby }: { onChange: (s: AdventureState) => void; onFakeNearby: () => void }) {
  const { t } = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (action: AdventureTestAction) => {
    setBusy(true)
    setError(null)
    try {
      onChange((await runAdventureTest(action)).state)
    } catch (e) {
      // 409: el backend explica por qué (sin energía, catálogo completo).
      setError(e instanceof AuthError && e.status === 409 ? e.message : t('adv.test.error'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label={t('adv.test.title')} className="adv-glass flex flex-col gap-2 rounded-card border-2 border-dashed border-[#29A5AA] p-4">
      <h2 className="font-bold">{t('adv.test.title')}</h2>
      <p className="text-small">{t('adv.test.desc')}</p>
      {TEST_ACTIONS.map((action) => (
        <AdventureButton key={action} variant={action === 'reiniciar' ? 'plain' : 'glass'} disabled={busy} onClick={() => void run(action)}>
          {t(`adv.test.${action}`)}
        </AdventureButton>
      ))}
      <AdventureButton variant="glass" disabled={busy} onClick={onFakeNearby}>{t('adv.test.nearby')}</AdventureButton>
      {error && <p role="alert" className="font-bold text-danger">{error}</p>}
    </section>
  )
}
