export type NotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

const notifiedIds = new Set<string>();
let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerNotificationServiceWorker(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
  } catch {
    // Ignore SW registration errors in unsupported environments
  }
}

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission ?? 'denied';
  }
}

export async function sendProximityNotification(
  characterName: string,
  characterId: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  if (notifiedIds.has(characterId)) return;

  notifiedIds.add(characterId);

  const title = '💜 Signal Detected Nearby!';
  const options: NotificationOptions = {
    body: `${characterName} is within 15m! Open ARMY Radar to catch them.`,
    icon: '/photos/jk.jpg',
    tag: 'army-proximity',
  };

  try {
    const reg =
      swRegistration ??
      (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? await navigator.serviceWorker.ready.catch(() => null)
        : null);

    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignore if blocked by browser
  }
}
