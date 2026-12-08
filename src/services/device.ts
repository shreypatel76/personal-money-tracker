/**
 * Device Management Service
 * Manages unique persistent device identification and platform metadata
 * for deterministic multi-device synchronization and conflict tiebreaking.
 */

const DEVICE_ID_KEY = 'pf-device-id';
const DEVICE_NAME_KEY = 'pf-device-name';

/**
 * Returns the immutable UUID of this browser/installation.
 */
export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'fallback-device-node';
  }
}

/**
 * Automatically infers a user-friendly device label (e.g. "Chrome on Android", "Safari on iPhone", "Chrome on Windows").
 */
export function getDeviceName(): string {
  try {
    const saved = localStorage.getItem(DEVICE_NAME_KEY);
    if (saved) return saved;

    const ua = navigator.userAgent;
    let os = 'Unknown OS';
    if (/android/i.test(ua)) os = 'Android';
    else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
    else if (/windows/i.test(ua)) os = 'Windows';
    else if (/macintosh|mac os x/i.test(ua)) os = 'macOS';
    else if (/linux/i.test(ua)) os = 'Linux';

    let browser = 'Browser';
    if (/chrome|crios/i.test(ua) && !/edge|opr\//i.test(ua)) browser = 'Chrome';
    else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
    else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
    else if (/edg/i.test(ua)) browser = 'Edge';

    const name = `${browser} on ${os}`;
    localStorage.setItem(DEVICE_NAME_KEY, name);
    return name;
  } catch {
    return 'Personal Device';
  }
}

export function setDeviceName(name: string): void {
  try {
    localStorage.setItem(DEVICE_NAME_KEY, name);
  } catch {}
}
