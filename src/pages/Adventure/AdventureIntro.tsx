import { Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { AuthLogo } from '../Auth/AuthLayout'
import { AdventureButton, AdventureShell } from './AdventureShell'
import { markIntroSeen, useAdventureState } from './adventureState'
import { backgroundMusic, setMusicEnabled, startBackgroundMusic, stopBackgroundMusic } from './music'

/**
 * Entrada al modo aventura (pantalla 1 del diseño): halo rápido, música opcional y el
 * botón para empezar. Si el jugador ya tiene perfil, el botón continúa la partida.
 */
export function AdventureIntro() {
  const { t, setMode } = useApp()
  const { endModeChoice, rememberMode } = useAuth()
  const navigate = useNavigate()
  const { state } = useAdventureState()
  const [music, setMusic] = useState(() => backgroundMusic() === 'intro')

  // La música es la de fondo del modo (un único reproductor compartido): al entrar al juego no se corta,
  // sigue sonando y se puede parar desde el botón de música del inicio.
  const toggleMusic = () => {
    if (music) {
      setMusicEnabled(false)
      stopBackgroundMusic()
    } else {
      setMusicEnabled(true)
      startBackgroundMusic('intro')
    }
    setMusic(!music)
  }

  const start = () => {
    markIntroSeen()
    navigate(state?.profile ? '/aventura/juego' : '/aventura/datos')
  }

  return (
    <AdventureShell
      actions={
        <button
          type="button"
          onClick={toggleMusic}
          aria-pressed={music}
          aria-label={music ? t('adv.intro.musicOff') : t('adv.intro.musicOn')}
          className="ml-auto grid size-11 place-items-center rounded-full adv-icon-btn transition active:scale-95"
        >
          {music ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
        </button>
      }
    >
      <div className="adv-logo flex justify-center"><AuthLogo /></div>
      <div className="mt-auto flex flex-col items-center gap-3 pt-16 text-center">
        <Sparkles size={40} aria-hidden="true" className="animate-pulse motion-reduce:animate-none" />
        <h1 className="auth-vignette font-display text-[40px] leading-[1.05] font-light">{t('adv.intro.title')}</h1>
        <p className="auth-vignette text-[18px] leading-snug font-bold text-pretty">{t('adv.intro.subtitle')}</p>
      </div>
      <div className="mt-10 flex flex-col gap-3">
        <AdventureButton onClick={start}>{state?.profile ? t('adv.intro.continue') : t('adv.intro.start')}</AdventureButton>
        <AdventureButton variant="glass" onClick={() => {
          stopBackgroundMusic()
          setMode('descubridor')
          rememberMode('descubridor')
          endModeChoice()
          navigate('/inicio', { replace: true })
        }}>{t('adv.intro.change')}</AdventureButton>
      </div>
    </AdventureShell>
  )
}
