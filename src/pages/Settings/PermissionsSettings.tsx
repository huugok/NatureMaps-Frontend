import { Bell, Camera, Info, MapPin } from 'lucide-react'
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
}

const PERMISSIONS: PermissionDefinition[] = [
  { kind: 'geolocation', icon: MapPin, titleKey: 'settings.permissionLocation' },
  { kind: 'camera', icon: Camera, titleKey: 'settings.permissionCamera' },
  { kind: 'notifications', icon: Bell, titleKey: 'settings.permissionNotifications' },
]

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

  const handleToggle = async (kind: PermissionKind, next: boolean) => {
    setEnabled((current) => ({ ...current, [kind]: next }))
    savePermissionEnabled(kind, next)
    if (next && states[kind] !== 'granted' && states[kind] !== 'unsupported') {
      try {
        await requestBrowserPermission(kind)
      } finally {
        await refresh()
      }
    }
  }

  const grantedCount = PERMISSIONS.filter(
    ({ kind }) => enabled[kind] && states[kind] === 'granted',
  ).length

  return (
    <Page title={t('settings.permissions')} back onBack={onBack} settings={false} adventureSkin>
      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>{t('settings.permissionsSection')}</SectionLabel>
        <span className="text-caption font-medium text-muted tabular-nums">
          {grantedCount}/{PERMISSIONS.length}
        </span>
      </div>

      <section className="liquid-glass-card overflow-hidden rounded-[22px]">
        {PERMISSIONS.map(({ kind, icon: Icon, titleKey }, index) => {
          const state = states[kind]
          const isEnabled = enabled[kind]
          const statusLabel = !isEnabled
            ? t('settings.permissionDisabled')
            : state === 'granted'
              ? t('settings.permissionGranted')
              : state === 'denied'
                ? t('settings.permissionDenied')
                : state === 'checking'
                  ? t('settings.permissionChecking')
                  : t('settings.permissionPending')

          return (
            <div
              key={kind}
              className={`flex items-center gap-3.5 px-4 py-3.5 ${index > 0 ? 'border-t border-line' : ''}`}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hero-mist/85 text-hero-ink">
                <Icon size={19} strokeWidth={1.85} aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold text-ink">{t(titleKey)}</p>
                <p className={`truncate text-caption ${state === 'denied' && isEnabled ? 'text-warm-strong' : 'text-muted'}`}>
                  {statusLabel}
                </p>
              </div>

              <Switch
                checked={isEnabled}
                onChange={(next) => void handleToggle(kind, next)}
                label={t('settings.permissionToggle', { name: t(titleKey) })}
              />
            </div>
          )
        })}
      </section>

      <aside className="liquid-glass-card flex items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-caption text-muted">
        <Info size={15} strokeWidth={1.85} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
        <p className="max-w-[65ch] text-pretty">{t('settings.permissionsBrowserNote')}</p>
      </aside>
    </Page>
  )
}
