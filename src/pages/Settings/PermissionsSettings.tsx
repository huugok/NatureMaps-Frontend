import { AlertCircle, Bell, Camera, Check, Clock, Info, MapPin } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Page } from '../../components/Page'
import { SectionLabel } from '../../components/ui/SectionLabel'
import { Switch } from '../../components/ui/Switch'
import { useApp } from '../../context/useApp'
import {
  readBrowserPermission,
  requestBrowserPermission,
  type PermissionKind,
  type PermissionState,
} from '../../services/browserPermissions'
import { isPermissionEnabled, savePermissionEnabled } from '../../services/permissionPreferences'

interface PermissionDefinition {
  kind: PermissionKind
  icon: typeof MapPin
  titleKey: 'settings.permissionLocation' | 'settings.permissionCamera' | 'settings.permissionNotifications'
  descriptionKey:
    | 'settings.permissionLocationDesc'
    | 'settings.permissionCameraDesc'
    | 'settings.permissionNotificationsDesc'
}

const PERMISSIONS: PermissionDefinition[] = [
  {
    kind: 'geolocation',
    icon: MapPin,
    titleKey: 'settings.permissionLocation',
    descriptionKey: 'settings.permissionLocationDesc',
  },
  {
    kind: 'camera',
    icon: Camera,
    titleKey: 'settings.permissionCamera',
    descriptionKey: 'settings.permissionCameraDesc',
  },
  {
    kind: 'notifications',
    icon: Bell,
    titleKey: 'settings.permissionNotifications',
    descriptionKey: 'settings.permissionNotificationsDesc',
  },
]

const PANEL_ELEVATION =
  'shadow-[0_0_0_1px_rgb(0_0_0/0.05),0_1px_3px_rgb(0_0_0/0.05),0_6px_16px_-6px_rgb(0_0_0/0.06)]'

export function PermissionsSettings({ onBack }: { onBack: () => void }) {
  const { t } = useApp()
  const [states, setStates] = useState<Record<PermissionKind, PermissionState>>({
    geolocation: 'checking',
    camera: 'checking',
    notifications: 'checking',
  })
  const [enabled, setEnabled] = useState<Record<PermissionKind, boolean>>({
    geolocation: isPermissionEnabled('geolocation'),
    camera: isPermissionEnabled('camera'),
    notifications: isPermissionEnabled('notifications'),
  })

  const refresh = useCallback(async () => {
    const next = await Promise.all(
      PERMISSIONS.map(async ({ kind }) => [kind, await readBrowserPermission(kind)] as const),
    )
    setStates(Object.fromEntries(next) as Record<PermissionKind, PermissionState>)
  }, [])

  useEffect(() => {
    void refresh()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [refresh])

  const handleRequest = async (kind: PermissionKind) => {
    try {
      await requestBrowserPermission(kind)
    } finally {
      await refresh()
    }
  }

  const grantedCount = PERMISSIONS.filter(
    ({ kind }) => enabled[kind] && states[kind] === 'granted',
  ).length
  const firstActionableKind = PERMISSIONS.find(
    ({ kind }) => enabled[kind] && states[kind] !== 'granted' && states[kind] !== 'unsupported',
  )?.kind

  return (
    <Page title={t('settings.permissions')} back onBack={onBack} settings={false} adventureSkin>
      <p className="max-w-[65ch] text-small text-muted text-pretty">
        {t('settings.permissionsDescription')}
      </p>

      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>{t('settings.permissionsSection')}</SectionLabel>
        <span className="text-caption font-medium text-muted tabular-nums">
          {grantedCount}/{PERMISSIONS.length}
        </span>
      </div>

      <section className={`overflow-hidden rounded-[20px] bg-surface ${PANEL_ELEVATION}`}>
        {PERMISSIONS.map(({ kind, icon: Icon, titleKey, descriptionKey }, index) => {
          const state = states[kind]
          const isEnabled = enabled[kind]
          const isPrimary = kind === firstActionableKind

          const statusMeta = !isEnabled
            ? {
                label: t('settings.permissionDisabled'),
                className: 'bg-surface-2 text-muted',
                StatusIcon: Clock,
              }
            : state === 'granted'
              ? {
                  label: t('settings.permissionGranted'),
                  className: 'bg-hero-mist text-hero-ink',
                  StatusIcon: Check,
                }
              : state === 'denied'
                ? {
                    label: t('settings.permissionDenied'),
                    className: 'bg-warm/15 text-warm-strong',
                    StatusIcon: AlertCircle,
                  }
                : {
                    label:
                      state === 'checking'
                        ? t('settings.permissionChecking')
                        : t('settings.permissionPending'),
                    className: 'bg-surface-2 text-muted',
                    StatusIcon: Clock,
                  }

          const { StatusIcon } = statusMeta

          return (
            <article
              key={kind}
              className={`p-4 ${index > 0 ? 'border-t border-black/[0.06]' : ''}`}
            >
              <div className="flex items-start gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-hero-mist/85 text-hero-ink">
                  <Icon size={19} strokeWidth={1.85} aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-body font-semibold text-ink text-balance">
                      {t(titleKey)}
                    </h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold ${statusMeta.className}`}
                    >
                      <StatusIcon size={12} strokeWidth={2.2} aria-hidden="true" />
                      <span>{statusMeta.label}</span>
                    </span>
                  </div>

                  <p className="mt-1 max-w-[65ch] text-small text-muted text-pretty">
                    {t(descriptionKey)}
                  </p>

                  <div className="mt-3.5 flex items-center justify-between gap-3">
                    <Switch
                      checked={isEnabled}
                      onChange={(next) => {
                        setEnabled((current) => ({ ...current, [kind]: next }))
                        savePermissionEnabled(kind, next)
                      }}
                      label={t('settings.permissionToggle', { name: t(titleKey) })}
                    />

                    <button
                      type="button"
                      onClick={() => void handleRequest(kind)}
                      disabled={!isEnabled || state === 'checking' || state === 'unsupported'}
                      className={`min-h-11 touch-manipulation cursor-pointer rounded-full px-4 text-small font-semibold transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink/50 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted disabled:shadow-none disabled:active:scale-100 ${
                        isPrimary
                          ? 'bg-hero-teal text-on-accent shadow-[0_1px_2px_rgb(0_0_0/0.12)] hover:brightness-95'
                          : 'bg-surface-2 text-ink shadow-[0_0_0_1px_rgb(0_0_0/0.07)] hover:bg-hero-mist/50'
                      }`}
                    >
                      {t('settings.permissionButton')}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </section>

      <aside className="flex items-start gap-2.5 rounded-[14px] bg-surface-2/80 px-3.5 py-3 text-caption text-muted">
        <Info size={15} strokeWidth={1.85} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
        <p className="max-w-[65ch] text-pretty">{t('settings.permissionsBrowserNote')}</p>
      </aside>
    </Page>
  )
}
