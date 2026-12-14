import { PlayerPreferences, SavedRaceRecord } from './types';

const PREFS_KEY = 'redline_gp_lambo_prefs_v2';
const RECORDS_KEY = 'redline_gp_race_records_v2';
const WINS_KEY = 'redline_gp_race_wins_v2';

const DEFAULT_PREFS: PlayerPreferences = {
  selectedCarId: 'svj',
  selectedThemeId: 'sunset',
  totalLaps: 3,
  cameraMode: 'chase',
  muted: false,
};

export function loadPreferences(): PlayerPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PlayerPreferences>;
    return {
      selectedCarId: parsed.selectedCarId || DEFAULT_PREFS.selectedCarId,
      selectedThemeId: parsed.selectedThemeId || DEFAULT_PREFS.selectedThemeId,
      totalLaps: parsed.totalLaps === 5 ? 5 : 3,
      cameraMode: parsed.cameraMode || DEFAULT_PREFS.cameraMode,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: PlayerPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export function loadRaceRecords(): SavedRaceRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedRaceRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveRaceRecord(record: SavedRaceRecord): SavedRaceRecord[] {
  const existing = loadRaceRecords();
  const updated = [...existing, record]
    .sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.totalTimeSec - b.totalTimeSec;
    })
    .slice(0, 12);
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  return updated;
}

export function loadTotalWins(): number {
  try {
    const raw = localStorage.getItem(WINS_KEY);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export function incrementTotalWins(): number {
  const next = loadTotalWins() + 1;
  try {
    localStorage.setItem(WINS_KEY, String(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}
