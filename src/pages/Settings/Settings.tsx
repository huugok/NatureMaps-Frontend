import { Palette, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { List } from '../../components/ui/List'
import { ListItem } from '../../components/ui/ListItem'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { StatusDot } from '../../components/ui/StatusDot'
import { checkHealth } from '../../services/api'
import { Page } from '../../components/Page'
import { MODES } from '../../constants/modes'
import { useApp } from '../../context/useApp'
import { formatDistance } from '../../i18n/format'
import {
  DEFAULT_NEARBY_RADIUS,
  NEARBY_RADIUS_MAX,
  NEARBY_RADIUS_MIN,
  NEARBY_RADIUS_STEP,
  readNearbyRadius,
  saveNearbyRadius,
} from '../../services/nearby'
import { LANGUAGES, LANGUAGE_NAMES } from '../../types/language'
import type { Language } from '../../types/language'

export interface SettingsProps {
  language: Language
  onBack: () => void
}

interface RadioOptionProps {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  title: string
  subtitle?: string
  icon?: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
}

function RadioOption({ name, value, checked, onChange, title, subtitle, icon: Icon }: RadioOptionProps) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="size-5 shrink-0 accent-[var(--color-accent)]"
      />
      {Icon && <Icon size={20} aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">{title}</span>
        {subtitle && <span className="mt-0.5 block text-small text-muted">{subtitle}</span>}
      </span>
    </label>
  )
}

function PreferenceSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex min-h-14 w-full items-center justify-between gap-4 rounded-card bg-surface px-4 py-3 text-left shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="text-body font-semibold text-ink">{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
          checked ? 'bg-accent' : 'bg-line-strong'
        }`}
      >
        <span className={`size-5 rounded-full bg-surface shadow-sm transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-5">
      <h2 className="mb-2 text-caption uppercase tracking-wider text-muted">{title}</h2>
      {children}
    </section>
  )
}

export function Settings({ language, onBack }: SettingsProps) {
  const { mode, setMode, setLang, preferences, updatePreferences, resetPreferences, t } = useApp()
  const [radius, setRadius] = useState(readNearbyRadius)

  const [server, setServer] = useState<'checking' | 'ok' | 'error'>('checking')

  // Comprueba de verdad el backend (GET /health).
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
  const [confirmReset, setConfirmReset] = useState(false)
  const resetButtonRef = useRef<HTMLButtonElement>(null)
  const cancelResetRef = useRef<HTMLButtonElement>(null)
  const confirmResetRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!confirmReset) return
    cancelResetRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setConfirmReset(false)
        resetButtonRef.current?.focus()
      } else if (event.key === 'Tab') {
        event.preventDefault()
        const buttons = [cancelResetRef.current, confirmResetRef.current]
        const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const nextIndex = event.shiftKey
          ? (currentIndex <= 0 ? buttons.length - 1 : currentIndex - 1)
          : (currentIndex >= buttons.length - 1 ? 0 : currentIndex + 1)
        buttons[nextIndex]?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [confirmReset])

  const handleReset = () => {
    resetPreferences()
    setRadius(DEFAULT_NEARBY_RADIUS)
    setConfirmReset(false)
    resetButtonRef.current?.focus()
  }

  return (
    <Page title={t('settings.title')} back onBack={onBack} settings={false}>
      <SettingsSection title={t('settings.modeSection')}>
        <fieldset className="overflow-hidden rounded-card border border-line bg-surface shadow-raised">
          <legend className="sr-only">{t('settings.modeSection')}</legend>
          {MODES.map((option, index) => (
            <div key={option.mode} className={index > 0 ? 'border-t border-line' : ''}>
              <RadioOption
                name="usage-mode"
                value={option.mode}
                checked={mode === option.mode}
                onChange={() => setMode(option.mode)}
                title={t(option.titleKey)}
                subtitle={t(option.descriptionKey)}
                icon={option.icon}
              />
            </div>
          ))}
        </fieldset>
      </SettingsSection>

      <SettingsSection title={t('settings.languageSection')}>
        <fieldset className="overflow-hidden rounded-card border border-line bg-surface shadow-raised">
          <legend className="sr-only">{t('settings.languageSection')}</legend>
          {LANGUAGES.map((option, index) => (
            <div key={option} className={index > 0 ? 'border-t border-line' : ''}>
              <RadioOption
                name="base-language"
                value={option}
                checked={language === option}
                onChange={() => setLang(option)}
                title={LANGUAGE_NAMES[option]}
              />
            </div>
          ))}
        </fieldset>
      </SettingsSection>

      <SettingsSection title={t('settings.downloadSection')}>
        <PreferenceSwitch
          checked={preferences.downloadOnlyWifi}
          onChange={() => updatePreferences({ downloadOnlyWifi: !preferences.downloadOnlyWifi })}
          label={t('settings.wifiOnly')}
        />
      </SettingsSection>

      <SettingsSection title={t('settings.notificationsSection')}>
        <PreferenceSwitch
          checked={preferences.seasonalFlowerNotifications}
          onChange={() =>
            updatePreferences({ seasonalFlowerNotifications: !preferences.seasonalFlowerNotifications })
          }
          label={t('settings.seasonalFlowers')}
        />
      </SettingsSection>

      <SettingsSection title={t('settings.mapSection')}>
        <fieldset className="overflow-hidden rounded-card border border-line bg-surface shadow-raised">
          <legend className="sr-only">{t('settings.mapType')}</legend>
          <RadioOption
            name="map-type"
            value="normal"
            checked={preferences.mapType === 'normal'}
            onChange={() => updatePreferences({ mapType: 'normal' })}
            title={t('settings.mapNormal')}
          />
          <div className="border-t border-line">
            <RadioOption
              name="map-type"
              value="satellite"
              checked={preferences.mapType === 'satellite'}
              onChange={() => updatePreferences({ mapType: 'satellite' })}
              title={t('settings.mapSatellite')}
            />
          </div>
        </fieldset>
        <div className="mt-2">
          <PreferenceSwitch
            checked={preferences.showPlantNames}
            onChange={() => updatePreferences({ showPlantNames: !preferences.showPlantNames })}
            label={t('settings.showPlantNames')}
          />
        </div>
        <div className="mt-2 rounded-card bg-surface p-4 shadow-raised">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="nearby-radius" className="text-body font-semibold text-ink">
              {t('settings.mapRadius')}
            </label>
            <span className="text-body tabular-nums text-muted">{formatDistance(radius, language)}</span>
          </div>
          <input
            id="nearby-radius"
            type="range"
            min={NEARBY_RADIUS_MIN}
            max={NEARBY_RADIUS_MAX}
            step={NEARBY_RADIUS_STEP}
            value={radius}
            onChange={(event) => {
              const value = Number(event.target.value)
              setRadius(value)
              saveNearbyRadius(value)
            }}
            className="mt-3 min-h-11 w-full accent-accent"
          />
        </div>
      </SettingsSection>

      <List>
        <ListItem icon={Palette} title={t('settings.components')} to="/componentes" />
        <ListItem icon={ShieldCheck} title={t('settings.permissions')} to="/ajustes/permisos" />
      </List>

      <SectionLabel>{t('settings.server')}</SectionLabel>
      <StatusDot status={server === 'checking' ? 'idle' : server}>{serverText}</StatusDot>

      <button
        type="button"
        ref={resetButtonRef}
        onClick={() => setConfirmReset(true)}
        className="mt-6 min-h-12 w-full rounded-card border border-danger px-4 py-3 text-body font-semibold text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
      >
        {t('settings.reset')}
      </button>

      {confirmReset && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-ink/40 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-settings-title"
            aria-describedby="reset-settings-description"
            className="w-full max-w-sm rounded-card bg-surface p-5 shadow-float"
          >
            <h2 id="reset-settings-title" className="font-display text-heading text-ink">
              {t('settings.resetTitle')}
            </h2>
            <p id="reset-settings-description" className="mt-3 text-small text-muted">
              {t('settings.resetDescription')}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                ref={cancelResetRef}
                onClick={() => {
                  setConfirmReset(false)
                  resetButtonRef.current?.focus()
                }}
                className="min-h-12 flex-1 rounded-card border border-line px-3 py-2 text-body font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {t('settings.resetCancel')}
              </button>
              <button
                type="button"
                ref={confirmResetRef}
                onClick={handleReset}
                className="min-h-12 flex-1 rounded-card bg-danger px-3 py-2 text-body font-semibold text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
              >
                {t('settings.resetConfirm')}
              </button>
            </div>
          </section>
        </div>
      )}
    </Page>
  )
}
