// Duplicate check: the same box number of the same batch is not counted twice on one document.
// The database does not store box numbers, so the application keeps them (per document, in this browser).
const KEY = 'wisbar-scanned-boxes';

type Registry = Record<string, string[]>;

function load(): Registry {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Registry;
  } catch {
    return {};
  }
}

function save(r: Registry) {
  try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* ignore */ }
}

export const ScanRegistryManager = {
  isScanned(documentKey: string, batchCode: string, boxNumber: string | null): boolean {
    if (!boxNumber) return false;
    return (load()[documentKey] ?? []).includes(`${batchCode.toLowerCase()}#${boxNumber}`);
  },

  register(documentKey: string, batchCode: string, boxNumber: string | null) {
    if (!boxNumber) return;
    const r = load();
    r[documentKey] = [...new Set([...(r[documentKey] ?? []), `${batchCode.toLowerCase()}#${boxNumber}`])];
    save(r);
  },

  clear() {
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  },
};
