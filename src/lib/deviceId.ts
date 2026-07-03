const DEVICE_KEY = 'bm_device_id';

/** Returns a stable per-browser device fingerprint, generating one on first call. */
export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    const rand = crypto.getRandomValues(new Uint8Array(8));
    id = Array.from(rand).map(b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

/** Returns a human-readable device name derived from the user agent. */
export function getDeviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua))   return 'iPhone';
  if (/iPad/.test(ua))     return 'iPad';
  if (/Android/.test(ua))  return 'Android';
  if (/Mac/.test(ua))      return 'Mac';
  if (/Windows/.test(ua))  return 'Windows PC';
  if (/Linux/.test(ua))    return 'Linux';
  return 'Browser';
}
