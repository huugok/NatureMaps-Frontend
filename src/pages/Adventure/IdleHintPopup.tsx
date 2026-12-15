import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { AdventureButton, AdventureDialog } from './AdventureDialog'

/** Tiempo sin tocar la pantalla antes de proponer buscar una planta. */
export const IDLE_HINT_MS = 45_000
const ACTIVITY = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'] as const
const PAGES = ['/aventura/juego', '/aventura/misiones', '/aventura/logros', '/aventura/rutas']

/** Si la persona se queda parada, le propone ir al catálogo a pedir una pista. */
export function IdleHintPopup() {
  const { t } = useApp()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const active = PAGES.includes(pathname)

  useEffect(() => {
    if (!active || open) return
    let timer = 0
    const restart = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        // Nunca encima de otro aviso: se espera otra vez.
        if (document.querySelector('[role="dialog"]')) restart()
        else setOpen(true)
      }, IDLE_HINT_MS)
    }
    restart()
    for (const name of ACTIVITY) window.addEventListener(name, restart, true)
    return () => {
      window.clearTimeout(timer)
      for (const name of ACTIVITY) window.removeEventListener(name, restart, true)
    }
  }, [active, open])

  if (!open || !active) return null
  return (
    <AdventureDialog
      title={t('adv.idle.title')}
      onClose={() => setOpen(false)}
      actions={
        <>
          <AdventureButton onClick={() => { setOpen(false); navigate('/aventura/coleccion') }}>{t('adv.idle.go')}</AdventureButton>
          <AdventureButton variant="plain" onClick={() => setOpen(false)}>{t('adv.nudge.later')}</AdventureButton>
        </>
      }
    >
      <p>{t('adv.idle.desc')}</p>
    </AdventureDialog>
  )
}
