export function isChromeContextValid(): boolean {
  try {
    return typeof chrome !== "undefined" && Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export async function getStorageLocal<T>(key: string, fallback: T): Promise<T> {
  if (!isChromeContextValid() || !chrome.storage?.local) {
    return fallback;
  }
  try {
    const result = await chrome.storage.local.get(key).catch(() => ({} as Record<string, unknown>));
    return result[key] !== undefined ? (result[key] as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setStorageLocal<T>(key: string, value: T): Promise<void> {
  if (!isChromeContextValid() || !chrome.storage?.local) {
    return;
  }
  try {
    await chrome.storage.local.set({ [key]: value }).catch(() => {});
  } catch {
    // Ignore storage write errors if extension context was invalidated
  }
}

export async function getStorageSync<T>(key: string, fallback: T): Promise<T> {
  if (!isChromeContextValid() || !chrome.storage?.sync) {
    return fallback;
  }
  try {
    const result = await chrome.storage.sync.get(key).catch(() => ({} as Record<string, unknown>));
    return result[key] !== undefined ? (result[key] as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setStorageSync<T>(key: string, value: T): Promise<void> {
  if (!isChromeContextValid() || !chrome.storage?.sync) {
    return;
  }
  try {
    await chrome.storage.sync.set({ [key]: value }).catch(() => {});
  } catch {
    // Sync storage optional fallback
  }
}
