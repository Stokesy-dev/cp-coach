// UI preferences are optional; practice profiles handle persistence errors separately.
type StorageName = 'localStorage' | 'sessionStorage';

export function readPreference(storage: StorageName, key: string): string | null {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(
  storage: StorageName,
  key: string,
  value: string | null,
): boolean {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
