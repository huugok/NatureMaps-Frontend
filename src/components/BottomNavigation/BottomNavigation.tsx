import React from 'react';
import type { TabConfig, TabId } from '../../types/navigation';
import { useApp } from '../../context/useApp';
import type { StringKey } from '../../i18n/strings';
import { DEFAULT_TABS } from './constants';

const TAB_TEXT: Record<TabId, { label: StringKey; aria: StringKey }> = {
  inicio: { label: 'nav.home', aria: 'nav.home.aria' },
  mapa: { label: 'nav.map', aria: 'nav.map.aria' },
  escanear: { label: 'nav.scan', aria: 'nav.scan.aria' },
  rutas: { label: 'nav.routes', aria: 'nav.routes.aria' },
  ajustes: { label: 'settings.title', aria: 'nav.settings.aria' },
};

export interface BottomNavigationProps {
  /**
   * The currently active tab ID. If provided, the component acts as controlled.
   */
  activeTab?: TabId | null;
  /**
   * Initial active tab when uncontrolled. Defaults to 'mapa'.
   */
  defaultTab?: TabId;
  /**
   * Callback invoked whenever a tab is selected.
   */
  onChange?: (tab: TabId) => void;
  /**
   * Additional classes for the container element.
   */
  className?: string;
  /**
   * Modo de posición dentro del marco de la app. Por defecto, 'relative'.
   */
  position?: 'sticky' | 'relative' | 'absolute';
  /**
   * Optional custom tab definitions if overriding the default 5 tabs.
   */
  tabs?: TabConfig[];
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  activeTab: controlledActiveTab,
  defaultTab = 'inicio',
  onChange,
  className = '',
  position = 'relative',
  tabs = DEFAULT_TABS,
}) => {
  const { t } = useApp();
  const [internalTab, setInternalTab] = React.useState<TabId>(defaultTab);

  const isControlled = controlledActiveTab !== undefined;
  const currentTab = isControlled ? controlledActiveTab : internalTab;

  const handleSelectTab = (tabId: TabId) => {
    if (!isControlled) {
      setInternalTab(tabId);
    }
    onChange?.(tabId);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;

    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = tabs[nextIndex];
      handleSelectTab(nextTab.id);
      const container = e.currentTarget.parentElement;
      const buttons = container?.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
      buttons?.[nextIndex]?.focus();
    }
  };

  const positionClasses = {
    sticky: 'sticky bottom-0 left-0 right-0 z-40',
    relative: 'relative z-10 w-full',
    absolute: 'absolute bottom-[max(16px,calc(env(safe-area-inset-bottom,0px)+8px))] left-0 right-0 z-[1100]',
  }[position];

  const activeIndex = tabs.findIndex((tab) => tab.id === currentTab);

  return (
    <nav
      aria-label={t('nav.label')}
      className={`${positionClasses} bg-transparent px-5 select-none ${className}`}
    >
      <div
        role="tablist"
        aria-orientation="horizontal"
        className="catalog-nav-glass relative grid h-[52px] w-full grid-cols-5 items-center rounded-full px-1.5"
      >
        {activeIndex >= 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1.5 right-1.5 z-0 flex items-center"
          >
            <span
              className="flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{
                width: `${100 / tabs.length}%`,
                transform: `translateX(${activeIndex * 100}%)`,
              }}
            >
              <span className="catalog-nav-camera size-[52px] rounded-full" />
            </span>
          </span>
        )}
        {tabs.map((tab, index) => {
          const isActive = currentTab === tab.id;
          const Icon = tab.icon;
          const text = TAB_TEXT[tab.id];
          const label = text ? t(text.label) : tab.label;
          const ariaLabel = text ? t(text.aria) : tab.ariaLabel;

          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              id={`tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`tabpanel-${tab.id}`}
              aria-label={ariaLabel}
              tabIndex={isActive ? 0 : -1}
              onClick={() => handleSelectTab(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`group relative z-10 flex flex-col items-center justify-center min-h-11 py-0.5 px-0.5 transition duration-150 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-1 active:scale-90 cursor-pointer ${
                isActive ? 'text-on-accent' : 'text-catalog-teal hover:text-catalog-dark'
              }`}
            >
              <div className="relative flex size-9 items-center justify-center rounded-full">
                <Icon
                  size={isActive ? 28 : 26}
                  strokeWidth={isActive ? 1.8 : 1.6}
                  filled={isActive}
                  className={`transition-[transform,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-active:scale-90 ${isActive ? 'scale-105 text-on-accent stroke-current' : 'text-catalog-teal stroke-current group-hover:text-catalog-dark'}`}
                />

                {tab.badge !== undefined && tab.badge !== false && (
                  <span className="absolute -top-1 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent shadow-xs">
                    {typeof tab.badge === 'boolean' ? '' : tab.badge}
                  </span>
                )}
              </div>

              {/* Tab Label */}
              <span
                className={`sr-only ${isActive ? 'font-bold' : 'font-medium'}`}
              >
                {label}
              </span>

              {/* Screen reader info for current page */}
              {isActive && <span className="sr-only">{t('nav.active')}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavigation;
