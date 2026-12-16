import { useOutletContext } from 'react-router-dom'
import type { ClassSummary } from '../../types/education'

export interface ClassContext {
  cls: ClassSummary
  /** Sustituye la clase tras cambiar su código, nombre o ruta. */
  setClass: (next: ClassSummary) => void
}

export const useClassContext = () => useOutletContext<ClassContext>()
