import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import type { TabId } from '../../types/navigation'
import { BottomNavigation, DEFAULT_TABS } from '../BottomNavigation'

/** Las rutas de las pestañas coinciden con su id. */
function tabFromPath(pathname: string): TabId | null {
  // El catálogo se abre desde Inicio, pero no es una pestaña de la barra.
  // No marques Inicio como activo mientras se muestra otra pantalla.
  if (pathname === '/catalogo' || pathname === '/guardados') return null
  const id = pathname.split('/')[1]
  return DEFAULT_TABS.find((tab) => tab.id === id)?.id ?? 'inicio'
}

/** Pantallas principales: contenido + barra inferior. */
export function TabLayout() {
  const { mode } = useApp()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const activeTab = tabFromPath(pathname)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    mainRef.current?.scrollTo?.({ top: 0, behavior: 'auto' })
  }, [pathname])

  const handleSelectTab = (tab: TabId) => {
    if (tab === activeTab) {
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      mainRef.current?.scrollTo?.({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    }
    navigate(
      tab === 'ajustes' ? '/ajustes' : `/${tab}`,
      tab === 'mapa' ? { state: { centerOnUser: Date.now() } } : undefined,
    )
  }

  return (
    <div className="relative h-full min-h-0">
      <main ref={mainRef} className={`absolute inset-0 overflow-y-auto overscroll-contain ${pathname === '/catalogo' || pathname === '/guardados' || pathname === '/inicio' ? 'bg-surface' : ''}`}>
        <div
          key={activeTab ?? pathname}
          role="tabpanel"
          id={`tabpanel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          className={pathname === '/mapa' || pathname === '/escanear' ? 'h-full tab-panel-enter' : 'flex min-h-full flex-col tab-panel-enter'}
        >
          <Outlet />
        </div>
        {pathname !== '/mapa' && pathname !== '/escanear' && !pathname.startsWith('/aventura/') && !(mode === 'aventura' && pathname === '/ajustes') && (
          <div aria-hidden="true" className="h-24 shrink-0" />
        )}
      </main>
      <BottomNavigation
        position="absolute"
        activeTab={activeTab}
        onChange={handleSelectTab}
      />
    </div>
  )
}
