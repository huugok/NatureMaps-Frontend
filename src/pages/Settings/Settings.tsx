import { Camera, ChevronRight, Download, Languages, MapPin, Palette, RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Page } from '../../components/Page'
import { List } from '../../components/ui/List'
import { ListItem } from '../../components/ui/ListItem'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { StatusDot } from '../../components/ui/StatusDot'
import { getModeOption } from '../../constants/modes'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { introSeen } from '../Adventure'
import { formatDistance } from '../../i18n/format'
import { checkHealth } from '../../services/api'
import {
  NEARBY_RADIUS_SLIDER_MAX,
  nearbyRadiusToSlider,
  readNearbyRadius,
  saveNearbyRadius,
  sliderToNearbyRadius,
} from '../../services/nearby'
import { readBrowserPermission, type PermissionState } from '../../services/browserPermissions'
import { isPermissionEnabled } from '../../services/permissionPreferences'
import { LANGUAGES, LANGUAGE_NAMES } from '../../types/language'
import type { Language } from '../../types/language'

export interface SettingsProps {
  language: Language
  onBack: () => void
}

const SHORT_LANGUAGE_NAMES: Record<Language, string> = {
  es: 'Castellano',
  va: 'Valencià',
  en: 'English',
}

export function Settings({ language, onBack }: SettingsProps) {
  const { mode, setMode, setLang, t } = useApp()
  const { user, rememberMode, endModeChoice } = useAuth()
  const navigate = useNavigate()
  const [locationState, setLocationState] = useState<PermissionState>('checking')
  const [cameraState, setCameraState] = useState<PermissionState>('checking')

  // Quien juega o pasea vuelve al Inicio azul para elegir Paseo o Aventura. El profesor sigue en la
  // lista de modos porque ahí puede elegir también el modo educativo.
  const personal = user?.kind === 'user' && user.role === 'usuario'
  const targetMode = mode === 'aventura' ? 'descubridor' : 'aventura'
  const changeMode = () => {
    setMode(targetMode)
    rememberMode(targetMode)
    endModeChoice()
    navigate(targetMode === 'aventura' ? (introSeen() ? '/aventura/juego' : '/aventura') : '/inicio', { replace: true })
  }
  const [server, setServer] = useState<'checking' | 'ok' | 'error'>('checking')
  const [radius, setRadius] = useState(readNearbyRadius)

  // Comprueba de verdad el backend (GET /health)
  useEffect(() => {
    const ctrl = new AbortController()
    checkHealth(ctrl.signal).then((ok) => !ctrl.signal.aborted && setServer(ok ? 'ok' : 'error'))
    return () => ctrl.abort()
  }, [])

  const serverText = {
    checking: t('settings.checking'),
    ok: t('settings.online'),
    error: t('settings.offline'),
  }[server]

  const refreshPermissions = useCallback(async () => {
    const [geo, cam] = await Promise.all([
      readBrowserPermission('geolocation'),
      readBrowserPermission('camera'),
    ])
    setLocationState(geo)
    setCameraState(cam)
  }, [])

  useEffect(() => {
    void refreshPermissions()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshPermissions()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [refreshPermissions])

  const statusBadge = (kind: 'geolocation' | 'camera', state: PermissionState) => {
    if (!isPermissionEnabled(kind)) {
      return {
        label: t('settings.permissionDisabled'),
        className: 'bg-surface-2 text-muted',
      }
    }
    if (state === 'granted') {
      return {
        label: t('settings.permissionGranted'),
        className: 'bg-hero-mist text-hero-ink',
      }
    }
    if (state === 'denied') {
      return {
        label: t('settings.permissionDenied'),
        className: 'bg-warm/15 text-warm-strong',
      }
    }
    if (state === 'checking') {
      return {
        label: t('settings.permissionChecking'),
        className: 'bg-surface-2 text-muted',
      }
    }
    return {
      label: t('settings.permissionPending'),
      className: 'bg-surface-2 text-muted',
    }
  }

  const locationBadge = statusBadge('geolocation', locationState)
  const cameraBadge = statusBadge('camera', cameraState)

  return (
    <Page title={t('settings.title')} back onBack={onBack} settings={false} adventureSkin className={mode === 'descubridor' ? 'paseo-settings' : undefined}>
      <SectionLabel>{t('settings.languageSection')}</SectionLabel>
      <section className="liquid-glass-card rounded-panel p-4">
        <Link
          to="/ajustes/idioma"
          className="flex min-h-11 items-center gap-3 rounded-card outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-hero-mist text-hero-ink">
            <Languages size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold text-ink">{t('settings.language')}</span>
            <span className="block text-small text-muted">{LANGUAGE_NAMES[language]}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-muted" />
        </Link>

        <div
          role="group"
          aria-label={t('settings.language')}
          className="mt-3 grid grid-cols-3 gap-2"
        >
          {LANGUAGES.map((option) => {
            const active = language === option
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(option)}
                className={`min-h-11 cursor-pointer rounded-full px-2 text-small font-semibold transition active:scale-[0.98] ${
                  active
                    ? 'bg-hero-teal text-on-accent shadow-xs'
                    : 'bg-hero-mist/60 text-hero-ink hover:bg-hero-mist'
                }`}
              >
                {SHORT_LANGUAGE_NAMES[option]}
              </button>
            )
          })}
        </div>
      </section>

      <SectionLabel>{t('settings.permissions')}</SectionLabel>
      <section className="liquid-glass-card rounded-panel p-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-hero-mist text-hero-ink">
                <MapPin size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-body font-semibold text-ink">{t('settings.permissionLocation')}</p>
                <p className="text-caption text-muted text-pretty">{t('settings.permissionLocationDesc')}</p>
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-caption font-semibold ${locationBadge.className}`}>
              {locationBadge.label}
            </span>
          </div>

          <div className="h-px bg-line" />

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-hero-mist text-hero-ink">
                <Camera size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-body font-semibold text-ink">{t('settings.permissionCamera')}</p>
                <p className="text-caption text-muted text-pretty">{t('settings.permissionCameraDesc')}</p>
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-caption font-semibold ${cameraBadge.className}`}>
              {cameraBadge.label}
            </span>
          </div>
        </div>

        <Link
          to="/ajustes/permisos"
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-hero-teal px-4 text-small font-semibold text-on-accent shadow-raised transition hover:brightness-95 active:scale-[0.98]"
        >
          <ShieldCheck size={17} aria-hidden="true" />
          <span>{t('settings.managePermissions')}</span>
        </Link>
      </section>

      <List>
        <ListItem
          icon={RefreshCw}
          title={t('settings.changeMode')}
          subtitle={personal ? t(getModeOption(targetMode).titleKey) : mode ? t(getModeOption(mode).titleKey) : undefined}
          to={personal ? undefined : '/modo'}
          onClick={personal ? changeMode : undefined}
        />
        <ListItem icon={Download} title={t('settings.downloads')} to="/ajustes/descargas" />
        <ListItem icon={Palette} title={t('settings.components')} to="/componentes" />
      </List>
      <SectionLabel>{t('settings.mapSection')}</SectionLabel>
      <div className="liquid-glass-card rounded-panel p-4">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="nearby-radius" className="text-body font-semibold text-ink">
            {t('settings.mapRadius')}
          </label>
          <span className="text-body tabular-nums text-muted">{formatDistance(radius, language)}</span>
        </div>
        <input
          id="nearby-radius"
          type="range"
          aria-valuetext={formatDistance(radius, language)}
          min={0}
          max={NEARBY_RADIUS_SLIDER_MAX}
          step={1}
          value={nearbyRadiusToSlider(radius)}
          onChange={(event) => {
            const value = sliderToNearbyRadius(Number(event.target.value))
            setRadius(value)
            saveNearbyRadius(value)
          }}
          className="mt-3 w-full accent-catalog-teal"
        />
      </div>
      <SectionLabel>{t('settings.server')}</SectionLabel>
      <StatusDot status={server === 'checking' ? 'idle' : server}>{serverText}</StatusDot>
    </Page>
  )
}
