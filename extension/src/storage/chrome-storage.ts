export async function getStorageLocal<T>(key: string, fallback: T): Promise<T> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return fallback;
  }
  const result = await chrome.storage.local.get(key);
  return result[key] !== undefined ? (result[key] as T) : fallback;
}

export async function setStorageLocal<T>(key: string, value: T): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return;
  }
  await chrome.storage.local.set({ [key]: value });
}

export async function getStorageSync<T>(key: string, fallback: T): Promise<T> {
  if (typeof chrome === "undefined" || !chrome.storage?.sync) {
    return fallback;
  }
  try {
    const result = await chrome.storage.sync.get(key);
    return result[key] !== undefined ? (result[key] as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function setStorageSync<T>(key: string, value: T): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.sync) {
    return;
  }
  try {
    await chrome.storage.sync.set({ [key]: value });
  } catch {
    // Sync storage optional fallback
  }
}
