const STORAGE_KEY_BOOKMARKS = 'satellite_tracker_saved_ids';
const STORAGE_KEY_TELEMETRY = 'satellite_tracker_telemetry_cache';

/** Only data that really came from CelesTrak is stored here, each part with its own fetch time. */
export interface CachedRecord {
  tle?: { line1: string; line2: string; fetchedAt: number };
  satcat?: {
    opsStatusCode: string;
    intlDesignator: string | null;
    launchYear: number | null;
    fetchedAt: number;
  };
}

export interface CachedTelemetry {
  records: Record<string, CachedRecord>; // keyed by satellite id
}

export function loadSavedSatelliteIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BOOKMARKS);
    if (!raw) return new Set(['iss']); // Default ISS bookmarked per design mockup
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed);
    }
  } catch (err) {
    console.warn('Failed to load bookmarks from localStorage:', err);
  }
  return new Set(['iss']);
}

export function saveSavedSatelliteIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY_BOOKMARKS, JSON.stringify(Array.from(ids)));
  } catch (err) {
    console.warn('Failed to persist bookmarks to localStorage:', err);
  }
}

// Keeps fetched data usable for this session when localStorage is blocked or full
let memoryCache: CachedTelemetry = { records: {} };

export function loadCachedTelemetry(): CachedTelemetry {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TELEMETRY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed.records === 'object' && parsed.records !== null) {
      return { records: parsed.records };
    }
  } catch (err) {
    console.warn('Failed to read telemetry cache from localStorage:', err);
  }
  return memoryCache;
}

export function saveCachedTelemetry(cache: CachedTelemetry): void {
  memoryCache = cache;
  try {
    localStorage.setItem(STORAGE_KEY_TELEMETRY, JSON.stringify(cache));
  } catch (err) {
    console.warn('Failed to write telemetry cache to localStorage:', err);
  }
}
