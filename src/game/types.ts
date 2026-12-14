export type GameState = 'TITLE_MENU' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type RaceLength = 3 | 5;

export type TrackThemeId = 'sunset' | 'night' | 'canyon';

export type CameraMode = 'chase' | 'hood' | 'bumper';

export interface CarSpec {
  id: string;
  name: string;
  category: string;
  colorHex: number;
  cssColor: string;
  accentHex: number;
  topSpeedKmh: number;
  accelRating: number;
  handlingRating: number;
  nitroRating: number;
  accelMultiplier: number;
  handlingMultiplier: number;
  nitroBurnRate: number;
}

export interface TrackTheme {
  id: TrackThemeId;
  name: string;
  subtitle: string;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  roadBase: string;
  kerbPrimary: string;
  kerbSecondary: string;
  groundBase: string;
  groundDetail: string;
  accentColor: string;
  hasStreetLamps: boolean;
  sceneryKind: 'palms' | 'towers' | 'mesas';
}

export interface MiniMapPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface MiniMapCar {
  id: string;
  isPlayer: boolean;
  color: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface RacerStanding {
  id: string;
  name: string;
  carName: string;
  color: string;
  isPlayer: boolean;
  position: number;
  lap: number;
  totalProgress: number;
  finishTimeSec: number | null;
  bestLapSec: number | null;
}

export interface RaceTelemetry {
  speedKmh: number;
  rpmNormalized: number; // 0..1
  gear: number; // 1..6
  position: number; // 1..6
  totalRacers: number;
  lap: number; // 1..totalLaps
  totalLaps: number;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  raceTimeSec: number;
  currentLapSec: number;
  bestLapSec: number | null;
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrafting: boolean;
  overtakes: number;
  maxSpeedReached: number;
  miniMapCars: MiniMapCar[];
  standings: RacerStanding[];
  callout: {
    id: number;
    label: string;
    detail: string;
    tone: 'amber' | 'cyan' | 'emerald' | 'red';
  } | null;
}

export interface SavedRaceRecord {
  id: string;
  carId: string;
  themeId: TrackThemeId;
  totalLaps: RaceLength;
  position: number;
  totalTimeSec: number;
  bestLapSec: number | null;
  maxSpeedKmh: number;
  timestamp: number;
}

export interface PlayerPreferences {
  selectedCarId: string;
  selectedThemeId: TrackThemeId;
  totalLaps: RaceLength;
  cameraMode: CameraMode;
  muted: boolean;
}
