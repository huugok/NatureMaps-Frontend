import { Sprout } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { openSeedPack } from '../../services/adventure'
import type { AdventureState, PackOpened, Seeds } from '../../services/adventure'
import { playRewardSound } from './music'
import { AdventureButton, AdventureDialog } from './AdventureShell'

const INTRO_KEY = 'naturemaps:seeds-intro:'

function introSeen(userId: number | undefined): boolean {
  try { return localStorage.getItem(INTRO_KEY + userId) === '1' } catch { return true }
}
function markIntroSeen(userId: number | undefined) {
  try { localStorage.setItem(INTRO_KEY + userId, '1') } catch { /* sin almacenamiento */ }
}

/**
 * Semillas y sobres del modo aventura. Aparece cuando se gana el primer sobre (que desbloquea la
 * caza con zona brillante) con un aviso y una mini guía; después muestra el contador y abre sobres.
 */
export function SeedPacks({ seeds, onChange }: { seeds: Seeds; onChange: (s: AdventureState) => void }) {
  const { t } = useApp()
  const { user } = useAuth()
  const [intro, setIntro] = useState(() => !introSeen(user?.id))
  const [opening, setOpening] = useState(false)
  if (!seeds.unlocked) return null

  return (
    <>
      <section aria-label={t('adv.seeds.title')} className="adv-glass flex items-center gap-3 rounded-card p-4">
        <Sprout size={28} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t('adv.seeds.count', { n: seeds.seeds })}</p>
          <p className="text-small opacity-90">
            {seeds.packs > 0
              ? packsText(seeds, t)
              : seeds.seeds >= seeds.perHunt ? t('adv.seeds.hunt', { n: seeds.perHunt }) : t('adv.seeds.empty')}
          </p>
        </div>
        {seeds.packs > 0 && (
          <span className="adv-shine shrink-0 rounded-full">
            <AdventureButton onClick={() => setOpening(true)}>{t('adv.seeds.open')}</AdventureButton>
          </span>
        )}
      </section>

      {seeds.seeds >= seeds.perHunt && (
        <Link to="/aventura/caza" className="adv-glass flex items-center justify-center gap-2 rounded-card p-4 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]">
          <Sprout size={22} aria-hidden="true" />
          {t('adv.hunt.start')}
        </Link>
      )}

      {intro && (
        <AdventureDialog
          title={t('adv.pack.intro.title')}
          onClose={() => { markIntroSeen(user?.id); setIntro(false) }}
          actions={<AdventureButton onClick={() => { markIntroSeen(user?.id); setIntro(false) }}>{t('adv.pack.intro.ok')}</AdventureButton>}
        >
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>{t('adv.pack.intro.1')}</li>
            <li>{t('adv.pack.intro.2')}</li>
            <li>{t('adv.pack.intro.3')}</li>
          </ol>
        </AdventureDialog>
      )}

      {opening && <PackOpening onDone={(state) => { if (state) onChange(state); setOpening(false) }} />}
    </>
  )
}

/** «2 bolsitas de 3 y 1 sobre de 5 sin abrir»; sin bolsitas, el texto de siempre. */
function packsText(seeds: Seeds, t: ReturnType<typeof useApp>['t']): string {
  const bags = Math.min(seeds.bags ?? 0, seeds.packs)
  if (bags === 0) return seeds.packs === 1 ? t('adv.seeds.packs.one') : t('adv.seeds.packs', { n: seeds.packs })
  const packs = seeds.packs - bags
  const bagsText = bags === 1 ? t('adv.seeds.bags.one') : t('adv.seeds.bags', { n: bags })
  return packs === 0 ? bagsText : `${bagsText} · ${packs === 1 ? t('adv.seeds.packs5.one') : t('adv.seeds.packs5', { n: packs })}`
}

const SEED_ANGLES = [-70, -35, 0, 35, 70, -52, 52, 18]

/** Sobre que se agita, se rasga y suelta las semillas. Se abre al tocarlo. */
function PackOpening({ onDone }: { onDone: (state: AdventureState | null) => void }) {
  const { t } = useApp()
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>('closed')
  const [result, setResult] = useState<PackOpened | null>(null)
  const [error, setError] = useState(false)
  const [flipped, setFlipped] = useState(false)

  const open = async () => {
    if (phase !== 'closed') return
    setPhase('opening')
    setError(false)
    try {
      const [opened] = await Promise.all([openSeedPack(), new Promise((resolve) => setTimeout(resolve, 900))])
      setResult(opened)
      setPhase('open')
      playRewardSound()
    } catch {
      setError(true)
      setPhase('closed')
    }
  }

  const close = () => onDone(result ? result.state : null)
  const seedsShown = result ? Math.min(result.seeds, SEED_ANGLES.length) : 0

  return (
    <AdventureDialog
      title={t('adv.pack.title')}
      onClose={close}
      actions={phase === 'open' ? <AdventureButton onClick={close}>{t('adv.pack.close')}</AdventureButton> : undefined}
    >
      <div className="relative grid h-48 place-items-center">
        {phase !== 'open' ? (
          <button
            type="button"
            onClick={() => phase === 'closed' && setFlipped((f) => !f)}
            aria-label={t('adv.pack.flip')}
            aria-pressed={flipped}
            className={`adv-flip relative h-40 w-28 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C] ${phase === 'opening' ? 'adv-pack-shake' : flipped ? '' : 'adv-pack-idle'}`}
          >
            <span className={`adv-flip-inner ${flipped ? 'adv-flipped' : ''}`}>
              <span className="adv-flip-face grid place-items-center rounded-lg bg-gradient-to-b from-[#F1E3C8] to-[#D8BF8D] shadow-raised">
                <PaintedPlant />
                <span aria-hidden="true" className="absolute inset-x-0 top-0 h-3 rounded-t-lg bg-white/40" />
              </span>
              <span className="adv-flip-face adv-flip-back grid place-items-center rounded-lg bg-gradient-to-b from-[#6CC08B] to-[#2E7D4F] p-3 text-center text-caption font-bold text-white shadow-raised">
                {t('adv.pack.back')}
              </span>
            </span>
          </button>
        ) : (
          <>
            <span aria-hidden="true" className="adv-fx pointer-events-none absolute size-40 rounded-full adv-ready" style={{ animation: 'adv-burst 1.2s ease-out forwards' }} />
            {SEED_ANGLES.slice(0, seedsShown).map((angle, i) => (
              <span
                key={angle}
                aria-hidden="true"
                className="adv-fx absolute size-3 rounded-full bg-[#8B5A2B] shadow"
                style={{ '--a': `${angle}deg`, animation: `adv-seed 0.9s ${i * 60}ms ease-out forwards` } as React.CSSProperties}
              />
            ))}
            <p className="relative font-display text-heading text-[#0B4F52]" aria-live="polite">{t('adv.pack.got', { n: result?.seeds ?? 0 })}</p>
          </>
        )}
      </div>
      {phase === 'closed' && (
        <>
          <p className="text-center text-caption opacity-80">{t('adv.pack.tap')}</p>
          <AdventureButton onClick={() => void open()}>{t('adv.pack.openIt')}</AdventureButton>
        </>
      )}
      {phase === 'open' && result?.bonus && <p className="text-center font-bold text-[#B5651D]">{t('adv.pack.bonus')}</p>}
      {error && <p role="alert" className="text-center font-bold text-danger">{t('adv.pack.error')}</p>}
    </AdventureDialog>
  )
}

/** Planta pintada a mano (acuarela sencilla) para la cara del sobre. */
function PaintedPlant() {
  return (
    <svg viewBox="0 0 80 100" width="72" height="90" aria-hidden="true">
      <path d="M40 94 C38 70 42 52 40 34" stroke="#3E8E5A" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M40 66 C24 62 14 50 16 38 C30 40 40 50 40 66Z" fill="#6CC08B" opacity="0.9" />
      <path d="M40 56 C56 52 66 40 62 28 C48 30 40 42 40 56Z" fill="#4FA874" opacity="0.9" />
      <circle cx="40" cy="26" r="7" fill="#F2A7B8" />
      <circle cx="33" cy="20" r="6" fill="#F7C6D2" />
      <circle cx="47" cy="20" r="6" fill="#F7C6D2" />
      <circle cx="40" cy="14" r="6" fill="#F2A7B8" />
      <circle cx="40" cy="21" r="3.5" fill="#F4C24B" />
    </svg>
  )
}
