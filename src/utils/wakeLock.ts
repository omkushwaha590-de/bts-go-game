let wakeLockSentinel: WakeLockSentinel | null = null;
let wakeLockDesired = false;
let visibilityListenerAttached = false;

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

async function acquireLock(): Promise<boolean> {
  if (!isWakeLockSupported()) return false;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
    return true;
  } catch {
    wakeLockSentinel = null;
    return false;
  }
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible' && wakeLockDesired && !wakeLockSentinel) {
    void acquireLock();
  }
}

export async function enableScreenWakeLock(): Promise<boolean> {
  wakeLockDesired = true;
  if (!visibilityListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityListenerAttached = true;
  }
  return acquireLock();
}

export async function disableScreenWakeLock(): Promise<void> {
  wakeLockDesired = false;
  if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // Ignore release errors
    }
    wakeLockSentinel = null;
  }
}
