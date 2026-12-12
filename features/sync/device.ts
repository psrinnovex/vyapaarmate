/**
 * This browser's device id: random, kept in localStorage, sent with every sync request so the
 * server can tell this device's own changes apart and spread its limits fairly.
 */
export function browserDevice() {
  const key = "vm.device";
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[A-Za-z0-9_-]{8,40}$/.test(saved)) return saved;
    const fresh = `web${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return fallback;
  }
}

/** When storage is blocked, one id for the life of the tab. */
const fallback = `web${Math.random().toString(36).slice(2, 14)}`;
