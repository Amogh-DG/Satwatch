import { Satellite } from '../types/satellite';
import baselineSatellites from '../assets/baseline-satellites.json';
import { CachedRecord, loadCachedTelemetry, saveCachedTelemetry } from './storage';

export interface TelemetrySnapshot {
  satellites: Satellite[];
  lastUpdated: number | null; // fetch time of the oldest TLE in use, null if any is still the bundled one
  isLive: boolean;            // true only when every TLE was fetched recently
}

const BASELINE = baselineSatellites as Satellite[];

// CelesTrak publishes new elements about every 2 hours and blocks clients that re-download more often
const TLE_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const SATCAT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15 * 1000;
const RETRY_DELAY_MS = 2 * 1000;
const MAX_PARALLEL_SATELLITES = 2; // CelesTrak answers HTTP 500 to large request bursts

function isFresh(fetchedAt: number | undefined, maxAgeMs: number): boolean {
  if (fetchedAt === undefined) return false;
  const age = Date.now() - fetchedAt;
  return age >= 0 && age < maxAgeMs;
}

/** Best data available right now without touching the network: cached CelesTrak data over the bundled baseline. */
export function getTelemetrySnapshot(): TelemetrySnapshot {
  const { records } = loadCachedTelemetry();

  const satellites = BASELINE.map((base): Satellite => {
    const { tle, satcat } = records[base.id] ?? {};
    return {
      ...base,
      tleLine1: tle?.line1 ?? base.tleLine1,
      tleLine2: tle?.line2 ?? base.tleLine2,
      opsStatusCode: satcat?.opsStatusCode ?? '', // unknown until SATCAT has told us
      intlDesignator: satcat?.intlDesignator ?? base.intlDesignator,
      launchYear: satcat?.launchYear ?? base.launchYear
    };
  });

  const fetchTimes = BASELINE.map((base) => records[base.id]?.tle?.fetchedAt);
  return {
    satellites,
    lastUpdated: fetchTimes.some((t) => t === undefined)
      ? null
      : Math.min(...(fetchTimes as number[])),
    isLive: fetchTimes.every((t) => isFresh(t, TLE_MAX_AGE_MS))
  };
}

async function fetchText(url: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (resp.ok) return await resp.text();
      // Retry a server hiccup once; never retry a refusal (403)
      if (resp.status < 500 || attempt > 0) throw new Error(`HTTP ${resp.status}`);
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

async function fetchTle(noradId: string): Promise<NonNullable<CachedRecord['tle']>> {
  const text = await fetchText(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${noradId}&FORMAT=tle`);
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const findLine = (n: 1 | 2) =>
    lines.find((l) => l.length === 69 && l.startsWith(`${n} `) && l.slice(2, 7).trim() === noradId);
  const line1 = findLine(1);
  const line2 = findLine(2);
  if (!line1 || !line2) throw new Error('response contains no valid TLE');
  return { line1, line2, fetchedAt: Date.now() };
}

async function fetchSatcat(noradId: string): Promise<NonNullable<CachedRecord['satcat']>> {
  const text = await fetchText(`https://celestrak.org/satcat/records.php?CATNR=${noradId}&FORMAT=json`);
  const entry = JSON.parse(text)?.[0];
  if (!entry) throw new Error('response contains no SATCAT record');
  const year = parseInt(String(entry.LAUNCH_DATE ?? '').slice(0, 4), 10);
  return {
    opsStatusCode: entry.OPS_STATUS_CODE || '',
    intlDesignator: entry.OBJECT_ID || null,
    launchYear: isNaN(year) ? null : year,
    fetchedAt: Date.now()
  };
}

async function refreshSatellite(sat: Satellite): Promise<void> {
  const cached = loadCachedTelemetry().records[sat.id];

  // Each part is stored on its own, so one failed request never discards or overwrites good data
  const store = (part: CachedRecord) => {
    const cache = loadCachedTelemetry();
    cache.records[sat.id] = { ...cache.records[sat.id], ...part };
    saveCachedTelemetry(cache);
  };
  const warn = (what: string) => (err: unknown) =>
    console.warn(`${what} fetch failed for ${sat.name}, keeping last known data:`, err);

  if (!isFresh(cached?.tle?.fetchedAt, TLE_MAX_AGE_MS)) {
    await fetchTle(sat.noradId).then((tle) => store({ tle })).catch(warn('TLE'));
  }
  if (!isFresh(cached?.satcat?.fetchedAt, SATCAT_MAX_AGE_MS)) {
    await fetchSatcat(sat.noradId).then((satcat) => store({ satcat })).catch(warn('SATCAT'));
  }
}

let refreshInFlight: Promise<void> | null = null;

/** Fetches whatever is missing or out of date. Calls made while a refresh is running share it. */
export function refreshTelemetry(onProgress: () => void): Promise<void> {
  if (!refreshInFlight) {
    const queue = [...BASELINE];
    const worker = async () => {
      for (let sat = queue.shift(); sat; sat = queue.shift()) {
        await refreshSatellite(sat);
        onProgress();
      }
    };
    refreshInFlight = Promise.all(Array.from({ length: MAX_PARALLEL_SATELLITES }, worker))
      .then(() => undefined)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}
