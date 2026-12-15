import { useEffect, useState } from 'react'
import { commonNameFor, getAllSpeciesList } from '../../services/ficha'
import type { FichaListItem } from '../../services/ficha'
import type { Language } from '../../types/language'
import { repairTextEncoding } from '../../i18n/format'

/** Nombres comunes y fotos del catálogo de especies (para las casillas del juego). */
export function useSpeciesInfo(lang: Language): Map<number, FichaListItem> {
  const [items, setItems] = useState<Map<number, FichaListItem>>(new Map())
  useEffect(() => {
    let cancelled = false
    getAllSpeciesList(lang)
      .then((list) => { if (!cancelled) setItems(new Map(list.map((item) => [item.id, item]))) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [lang])
  return items
}

export function displayName(item: FichaListItem | undefined, scientificName: string, lang: Language): string {
  const common = item ? commonNameFor(item.names, lang) : null
  return common ? repairTextEncoding(common) : scientificName
}
