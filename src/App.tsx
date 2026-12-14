import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LeaderboardModal } from './components/LeaderboardModal';
import { GameOverModal, PauseModal } from './components/Overlays';
import { OfflineIndicator } from './components/PWAInstallButton';
import { formatRaceTime, RacingHud } from './components/RacingHud';
import { TitleDock } from './components/TitleDock';
import { CAR_SPECS, TOTAL_RACERS } from './game/constants';
import { RacingEngine, TouchControlsState } from './game/RacingEngine';
import { SoundEngine } from './game/sound';
import {
  incrementTotalWins,
  loadPreferences,
  loadRaceRecords,
  loadTotalWins,
  savePreferences,
  saveRaceRecord,
} from './game/storage';
import {
  CameraMode,
  CarSpec,
  GameState,
  MiniMapPoint,
  RaceLength,
  RaceTelemetry,
  SavedRaceRecord,
  TrackThemeId,
} from './game/types';

const INITIAL_TELEMETRY: RaceTelemetry = {
  speedKmh: 0,
  rpmNormalized: 0.24,
  gear: 1,
  position: TOTAL_RACERS,
  totalRacers: TOTAL_RACERS,
  lap: 1,
  totalLaps: 3,
  countdownValue: 3,
  raceTimeSec: 0,
  currentLapSec: 0,
  bestLapSec: null,
  nitro: 100,
  isBoosting: false,
  isDrafting: false,
  overtakes: 0,
  maxSpeedReached: 0,
  miniMapCars: [],
  standings: [],
  callout: null,
};

const CAMERA_CYCLE: CameraMode[] = ['chase', 'hood', 'bumper'];

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);
  const initialCar =
    CAR_SPECS.find((c) => c.id === initialPrefs.selectedCarId) ?? CAR_SPECS[0];

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [selectedCar, setSelectedCar] = useState<CarSpec>(initialCar);
  const [selectedThemeId, setSelectedThemeId] = useState<TrackThemeId>(
    initialPrefs.selectedThemeId,
  );
  const [totalLaps, setTotalLaps] = useState<RaceLength>(initialPrefs.totalLaps);
  const [cameraMode, setCameraMode] = useState<CameraMode>(
    initialPrefs.cameraMode,
  );
  const [muted, setMuted] = useState<boolean>(initialPrefs.muted);

  const [telemetry, setTelemetry] = useState<RaceTelemetry>(INITIAL_TELEMETRY);
  const [miniMapPoints, setMiniMapPoints] = useState<MiniMapPoint[]>([]);
  const [records, setRecords] = useState<SavedRaceRecord[]>(() => loadRaceRecords());
  const [totalWins, setTotalWins] = useState<number>(() => loadTotalWins());
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const selectionRef = useRef({
    car: initialCar,
    themeId: initialPrefs.selectedThemeId,
    totalLaps: initialPrefs.totalLaps,
  });
  selectionRef.current = {
    car: selectedCar,
    themeId: selectedThemeId,
    totalLaps,
  };

  useEffect(() => {
    savePreferences({
      selectedCarId: selectedCar.id,
      selectedThemeId,
      totalLaps,
      cameraMode,
      muted,
    });
  }, [selectedCar.id, selectedThemeId, totalLaps, cameraMode, muted]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const sound = new SoundEngine();
    sound.setMuted(initialPrefs.muted);
    soundRef.current = sound;

    const engine = new RacingEngine(
      mountEl,
      sound,
      {
        onTelemetry: (next) => {
          setTelemetry(next);
          if (next.countdownValue === 0) {
            setGameState((curr) => (curr === 'COUNTDOWN' ? 'PLAYING' : curr));
          }
        },
        onRaceFinish: (finalSnapshot) => {
          const { car, themeId, totalLaps: laps } = selectionRef.current;
          const updatedRecords = saveRaceRecord({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            carId: car.id,
            themeId,
            totalLaps: laps,
            position: finalSnapshot.position,
            totalTimeSec: finalSnapshot.raceTimeSec,
            bestLapSec: finalSnapshot.bestLapSec,
            maxSpeedKmh: finalSnapshot.maxSpeedReached,
            timestamp: Date.now(),
          });
          setRecords(updatedRecords);
          if (finalSnapshot.position === 1) {
            setTotalWins(incrementTotalWins());
          }
          setGameState('GAME_OVER');
        },
        onWebGLContextLost: (lost) => {
          setContextLost(lost);
        },
      },
      initialCar,
      initialPrefs.selectedThemeId,
      initialPrefs.cameraMode,
    );
    engineRef.current = engine;
    setMiniMapPoints(engine.getMiniMapPoints());

    return () => {
      engine.dispose();
      sound.dispose();
      engineRef.current = null;
      soundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCar = useCallback((car: CarSpec) => {
    setSelectedCar(car);
    engineRef.current?.applyCarSpec(car);
  }, []);

  const handleSelectTheme = useCallback((themeId: TrackThemeId) => {
    setSelectedThemeId(themeId);
    engineRef.current?.applyTheme(themeId);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundRef.current?.unlock();
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = CAMERA_CYCLE.indexOf(prev);
      const next = CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleStartRace = useCallback(() => {
    setShowLeaderboard(false);
    setGameState('COUNTDOWN');
    engineRef.current?.startRace(totalLaps);
  }, [totalLaps]);

  const handlePauseToggle = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') {
        engineRef.current?.setPaused(true);
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        engineRef.current?.setPaused(false);
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  const handleBackToGarage = useCallback(() => {
    setGameState('TITLE_MENU');
    engineRef.current?.returnToTitle();
  }, []);

  const handleTouchChange = useCallback((partial: Partial<TouchControlsState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (
        e.code === 'KeyC' &&
        (gameState === 'PLAYING' || gameState === 'COUNTDOWN' || gameState === 'PAUSED')
      ) {
        handleCycleCamera();
      } else if (
        (e.code === 'KeyP' || e.code === 'Escape') &&
        (gameState === 'PLAYING' || gameState === 'PAUSED')
      ) {
        handlePauseToggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, handleCycleCamera, handlePauseToggle]);

  const bestTimeLabel = useMemo(() => {
    const fastest = records.reduce<number | null>(
      (min, r) => (min === null || r.totalTimeSec < min ? r.totalTimeSec : min),
      null,
    );
    return fastest !== null ? formatRaceTime(fastest) : '--:--.--';
  }, [records]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090C12] select-none">
      {/* Dedicated Isolated WebGL Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="3D Lamborghini Grand Prix Circuit Viewport"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090C12] p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-[#0B0F17] p-6">
            <h2 className="font-display text-lg font-bold text-white">
              Graphics Context Interrupted
            </h2>
            <p className="mt-2 text-xs text-slate-300">
              WebGL rendering was temporarily suspended by the browser. Reload or wait for restoration.
            </p>
          </div>
        </div>
      )}

      {/* Title & Lamborghini Garage Screen */}
      {gameState === 'TITLE_MENU' && (
        <TitleDock
          selectedCar={selectedCar}
          selectedThemeId={selectedThemeId}
          totalLaps={totalLaps}
          totalWins={totalWins}
          bestTimeLabel={bestTimeLabel}
          muted={muted}
          onSelectCar={handleSelectCar}
          onSelectTheme={handleSelectTheme}
          onSelectLaps={setTotalLaps}
          onToggleMute={handleToggleMute}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onStartRace={handleStartRace}
        />
      )}

      {/* Active Race & Countdown HUD */}
      {(gameState === 'COUNTDOWN' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <RacingHud
          gameState={gameState}
          telemetry={telemetry}
          miniMapPoints={miniMapPoints}
          cameraMode={cameraMode}
          muted={muted}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onTouchChange={handleTouchChange}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && (
        <PauseModal
          onResume={handlePauseToggle}
          onRestart={handleStartRace}
          onQuit={handleBackToGarage}
        />
      )}

      {/* Race Finish / Podium Results Modal */}
      {gameState === 'GAME_OVER' && (
        <GameOverModal
          telemetry={telemetry}
          onPlayAgain={handleStartRace}
          onBackToGarage={handleBackToGarage}
        />
      )}

      {/* Standings Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          records={records}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
