import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../context/useApp'
import { getAdventureCatalog } from '../../services/adventure'
import { rarityOf } from './rarity'
import { useNearbyTarget } from './useNearbyTarget'

// Compañero del modo aventura: un murciélago explorador que revolotea por la pantalla y, al pasar
// cerca de una planta rara del catálogo, se detiene y avisa.

const ALERT_MS = 7000

/** `enabled` evita pedir la posición hasta que el modo tiene las capturas listas. */
export function Companion({ enabled = true }: { enabled?: boolean }) {
  const { t } = useApp()
  const { nearby } = useNearbyTarget(enabled)
  const [alerting, setAlerting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Solo avisa si la planta cercana es de las raras (pocas ubicaciones en el catálogo).
  const nearbyId = nearby?.speciesId ?? null
  useEffect(() => {
    if (nearbyId === null) return
    let cancelled = false
    getAdventureCatalog()
      .then((catalog) => {
        const entry = catalog.species.find((s) => s.speciesId === nearbyId)
        if (!cancelled && entry && rarityOf(entry.locations, catalog.species.map((s) => s.locations)) === 'rara') {
          setAlerting(true)
          timer.current = setTimeout(() => setAlerting(false), ALERT_MS)
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [nearbyId])

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  return (
    <div className="companion" data-alerting={alerting} data-testid="companion">
      <div className="companion__track">
        {alerting && <p role="status" className="companion__bubble">{t('adv.companion.rare')}</p>}
        <span className="companion__face">
          <img src="/images/companion/murcielago.webp" alt={t('adv.companion.bat')} width="72" draggable={false} className="companion__img" />
        </span>
      </div>
    </div>
  )
}
