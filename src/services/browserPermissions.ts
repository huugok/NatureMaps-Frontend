export type PermissionKind = 'geolocation' | 'camera' | 'notifications'
export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking'

export async function readBrowserPermission(kind: PermissionKind): Promise<PermissionState> {
  if (kind === 'notifications' && typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return 'granted'
    if (Notification.permission === 'denied') return 'denied'
  }
  if (kind === 'geolocation' && !navigator.geolocation) return 'unsupported'
  if (kind === 'camera' && !navigator.mediaDevices?.getUserMedia) return 'unsupported'
  if (kind === 'notifications' && typeof Notification === 'undefined') return 'unsupported'
  if (!navigator.permissions?.query) return 'prompt'
  try {
    const result = await navigator.permissions.query({ name: kind as PermissionName })
    return result.state
  } catch {
    return 'prompt'
  }
}

export async function requestBrowserPermission(kind: PermissionKind): Promise<void> {
  if (kind === 'geolocation') {
    if (!navigator.geolocation) return
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(() => resolve(), () => resolve())
    })
    return
  }
  if (kind === 'camera') {
    if (!navigator.mediaDevices?.getUserMedia) return
    const stream = await navigator.mediaDevices.getUserMedia({ video: true })
    stream?.getTracks().forEach((track) => track.stop())
    return
  }
  if (typeof Notification !== 'undefined') await Notification.requestPermission()
}
