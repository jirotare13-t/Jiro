import { Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { RaceTelemetry } from '../game/types';
import { formatRaceTime } from './RacingHud';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseModal({ onResume, onRestart, onQuit }: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#0B0F17] p-6 shadow-2xl">
        <h2 id="pause-title" className="font-display text-2xl font-bold text-white">
          Race Paused
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Press P or Escape to resume racing.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Resume Race</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Restart Race</span>
          </button>

          <button
            type="button"
            onClick={onQuit}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-4 text-sm font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Garage</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  telemetry: RaceTelemetry;
  onPlayAgain: () => void;
  onBackToGarage: () => void;
}

function positionText(pos: number): string {
  if (pos === 1) return '1st Place';
  if (pos === 2) return '2nd Place';
  if (pos === 3) return '3rd Place';
  return `${pos}th Place`;
}

export function GameOverModal({
  telemetry,
  onPlayAgain,
  onBackToGarage,
}: GameOverModalProps) {
  const isVictory = telemetry.position === 1;
  const isPodium = telemetry.position <= 3;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0B0F17] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="gameover-title" className="font-display text-2xl font-bold text-white">
              {positionText(telemetry.position)}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isVictory
                ? 'Grand Prix Victory · Checkered Flag'
                : isPodium
                  ? 'Podium Finish · Checkered Flag'
                  : 'Race Complete · Checkered Flag'}
            </p>
          </div>
          {isPodium && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>{isVictory ? 'Race Winner' : 'Podium'}</span>
            </div>
          )}
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-4 gap-3 border-b border-white/10 py-4 text-xs">
          <div>
            <span className="text-slate-400">Total Time</span>
            <div className="font-telemetry mt-0.5 text-sm font-semibold text-white">
              {formatRaceTime(telemetry.raceTimeSec)}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Best Lap</span>
            <div className="font-telemetry mt-0.5 text-sm font-semibold text-emerald-400">
              {telemetry.bestLapSec !== null
                ? formatRaceTime(telemetry.bestLapSec)
                : '--:--.--'}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Peak Speed</span>
            <div className="font-telemetry mt-0.5 text-sm font-semibold text-white">
              {telemetry.maxSpeedReached} km/h
            </div>
          </div>
          <div>
            <span className="text-slate-400">Overtakes</span>
            <div className="font-telemetry mt-0.5 text-sm font-semibold text-amber-400">
              {telemetry.overtakes}
            </div>
          </div>
        </div>

        {/* 6-Car Classification Standings */}
        <div className="my-4">
          <div className="mb-2 text-xs font-semibold text-slate-300">
            Official Race Classification
          </div>
          <div className="divide-y divide-white/[0.06] text-xs">
            {telemetry.standings.map((driver) => (
              <div
                key={driver.id}
                className={`flex items-center justify-between py-2 ${
                  driver.isPlayer ? 'font-semibold text-amber-300' : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-telemetry w-5 text-slate-400">
                    P{driver.position}
                  </span>
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: driver.color }}
                  />
                  <span>{driver.name}</span>
                  <span className="text-slate-500">· {driver.carName}</span>
                </div>
                <span className="font-telemetry">
                  {driver.finishTimeSec !== null
                    ? formatRaceTime(driver.finishTimeSec)
                    : '--:--.--'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onPlayAgain}
            className="font-display flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Race Again</span>
          </button>

          <button
            type="button"
            onClick={onBackToGarage}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Garage</span>
          </button>
        </div>
      </div>
    </div>
  );
}
