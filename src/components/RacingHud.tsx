import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { useMemo } from 'react';
import { TouchControlsState } from '../game/RacingEngine';
import {
  CameraMode,
  GameState,
  MiniMapPoint,
  RaceTelemetry,
} from '../game/types';

interface RacingHudProps {
  gameState: GameState;
  telemetry: RaceTelemetry;
  miniMapPoints: MiniMapPoint[];
  cameraMode: CameraMode;
  muted: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchChange: (partial: Partial<TouchControlsState>) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase Cam',
  hood: 'Hood Cam',
  bumper: 'Bumper Cam',
};

function ordinal(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}

export function formatRaceTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${mins}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function RacingHud({
  gameState,
  telemetry,
  miniMapPoints,
  cameraMode,
  muted,
  onCycleCamera,
  onToggleMute,
  onPause,
  onTouchChange,
}: RacingHudProps) {
  const svgPath = useMemo(() => {
    if (miniMapPoints.length === 0) return '';
    return (
      miniMapPoints
        .map(
          (p, i) =>
            `${i === 0 ? 'M' : 'L'} ${(p.x * 100).toFixed(1)} ${(p.y * 100).toFixed(1)}`,
        )
        .join(' ') + ' Z'
    );
  }, [miniMapPoints]);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Row: Position/Lap/Timers + Countdown/Callout + Minimap & Controls */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Race Telemetry */}
        <div className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-[#0B0F17]/88 px-4 py-3">
          <div className="flex items-baseline gap-4">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-bold tracking-tight text-amber-400 tabular-nums">
                {ordinal(telemetry.position)}
              </span>
              <span className="font-telemetry text-xs text-slate-400">
                / {telemetry.totalRacers}
              </span>
            </div>

            <div className="h-5 w-px bg-white/15" aria-hidden="true" />

            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-slate-400">Lap</span>
              <span className="font-display text-2xl font-bold text-white tabular-nums">
                {telemetry.lap}
              </span>
              <span className="font-telemetry text-xs text-slate-400">
                / {telemetry.totalLaps}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-white/10 pt-1.5 text-xs">
            <div>
              <span className="text-slate-400">Lap </span>
              <span className="font-telemetry font-semibold text-white">
                {formatRaceTime(telemetry.currentLapSec)}
              </span>
            </div>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <div>
              <span className="text-slate-400">Best </span>
              <span className="font-telemetry font-semibold text-emerald-400">
                {telemetry.bestLapSec !== null
                  ? formatRaceTime(telemetry.bestLapSec)
                  : '--:--.--'}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Center: Starting Grid Countdown OR Race Callout */}
        <div className="flex min-h-[56px] items-center justify-center">
          {gameState === 'COUNTDOWN' ? (
            <div className="rounded-xl border border-white/20 bg-[#0B0F17]/92 px-6 py-3 text-center shadow-2xl">
              <div className="mb-2 flex items-center justify-center gap-2">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const lit =
                    (telemetry.countdownValue === 3 && idx < 2) ||
                    (telemetry.countdownValue === 2 && idx < 4) ||
                    telemetry.countdownValue <= 1;
                  return (
                    <span
                      key={idx}
                      className={`h-3.5 w-3.5 rounded-full border border-white/20 ${
                        lit ? 'bg-rose-500' : 'bg-slate-800'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO!'}
              </div>
            </div>
          ) : (
            telemetry.callout && (
              <div
                key={telemetry.callout.id}
                className={`rounded-lg border px-4 py-2 text-center shadow-lg ${
                  telemetry.callout.tone === 'amber'
                    ? 'border-amber-400/50 bg-[#0B0F17]/92 text-amber-300'
                    : telemetry.callout.tone === 'cyan'
                      ? 'border-cyan-400/50 bg-[#0B0F17]/92 text-cyan-300'
                      : telemetry.callout.tone === 'emerald'
                        ? 'border-emerald-400/50 bg-[#0B0F17]/92 text-emerald-300'
                        : 'border-rose-500/60 bg-[#0B0F17]/92 text-rose-300'
                }`}
              >
                <div className="font-display text-sm font-bold tracking-wide">
                  {telemetry.callout.label}
                </div>
                <div className="font-telemetry text-xs text-white">
                  {telemetry.callout.detail}
                </div>
              </div>
            )
          )}
        </div>

        {/* Top-Right: Controls + Circuit Mini-Map */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onCycleCamera}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0F17]/88 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Camera className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span className="hidden sm:inline">{CAMERA_LABELS[cameraMode]}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0B0F17]/88 text-slate-200 transition-colors hover:border-white/30 hover:text-white shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause race"
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0F17]/88 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>

          {/* Live Circuit Mini-Map */}
          {svgPath && (
            <div className="hidden sm:block rounded-xl border border-white/12 bg-[#0B0F17]/85 p-2">
              <svg
                viewBox="0 0 100 100"
                className="h-24 w-24"
                aria-label="Circuit Track Map"
              >
                <path
                  d={svgPath}
                  fill="none"
                  stroke="rgba(148,163,184,0.45)"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                {telemetry.miniMapCars.map((car) => (
                  <circle
                    key={car.id}
                    cx={car.x * 100}
                    cy={car.y * 100}
                    r={car.isPlayer ? 4.4 : 3.0}
                    fill={car.isPlayer ? '#FACC15' : car.color}
                    stroke={car.isPlayer ? '#090C12' : 'none'}
                    strokeWidth={car.isPlayer ? 1.5 : 0}
                  />
                ))}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Touch Pads / Key Hints + Speedometer */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-2 lg:hidden">
          <button
            type="button"
            aria-label="Steer Left"
            onPointerDown={() => onTouchChange({ left: true })}
            onPointerUp={() => onTouchChange({ left: false })}
            onPointerLeave={() => onTouchChange({ left: false })}
            onPointerCancel={() => onTouchChange({ left: false })}
            className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/20 bg-[#0B0F17]/80 text-white active:bg-amber-500 active:text-slate-950"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
          <button
            type="button"
            aria-label="Steer Right"
            onPointerDown={() => onTouchChange({ right: true })}
            onPointerUp={() => onTouchChange({ right: false })}
            onPointerLeave={() => onTouchChange({ right: false })}
            onPointerCancel={() => onTouchChange({ right: false })}
            className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/20 bg-[#0B0F17]/80 text-white active:bg-amber-500 active:text-slate-950"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-3 rounded-lg border border-white/10 bg-[#0B0F17]/80 px-3.5 py-2 text-xs text-slate-300">
          <span>WASD / Arrows Steer &amp; Gas</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>Space Nitro</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>C Camera</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>P Pause</span>
        </div>

        <div className="flex items-end gap-2.5">
          <div className="pointer-events-auto flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onPointerDown={() => onTouchChange({ brake: true })}
              onPointerUp={() => onTouchChange({ brake: false })}
              onPointerLeave={() => onTouchChange({ brake: false })}
              onPointerCancel={() => onTouchChange({ brake: false })}
              className="flex h-14 w-14 items-center justify-center rounded-xl border border-rose-400/40 bg-[#0B0F17]/85 text-xs font-bold text-rose-300 active:bg-rose-500 active:text-white"
            >
              BRK
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchChange({ gas: true })}
              onPointerUp={() => onTouchChange({ gas: false })}
              onPointerLeave={() => onTouchChange({ gas: false })}
              onPointerCancel={() => onTouchChange({ gas: false })}
              className="flex h-14 w-14 items-center justify-center rounded-xl border border-amber-400/40 bg-[#0B0F17]/85 text-xs font-bold text-amber-300 active:bg-amber-500 active:text-slate-950"
            >
              GAS
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchChange({ nitro: true })}
              onPointerUp={() => onTouchChange({ nitro: false })}
              onPointerLeave={() => onTouchChange({ nitro: false })}
              onPointerCancel={() => onTouchChange({ nitro: false })}
              className="flex h-14 w-14 items-center justify-center rounded-xl border border-cyan-400/40 bg-[#0B0F17]/85 text-xs font-bold text-cyan-300 active:bg-cyan-400 active:text-slate-950"
            >
              N2O
            </button>
          </div>

          <div className="w-52 rounded-xl border border-white/12 bg-[#0B0F17]/88 px-4 py-3 sm:w-60">
            <div className="flex items-baseline justify-between">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-bold tracking-tight text-white tabular-nums sm:text-4xl">
                  {telemetry.speedKmh}
                </span>
                <span className="text-xs font-medium text-slate-400">km/h</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400">Gear</span>
                <span className="font-display text-lg font-bold text-amber-400 tabular-nums">
                  {telemetry.gear}
                </span>
              </div>
            </div>

            {/* Segmented RPM Tachometer */}
            <div className="mt-2 flex gap-1">
              {Array.from({ length: 12 }).map((_, idx) => {
                const threshold = (idx + 1) / 12;
                const lit = telemetry.rpmNormalized >= threshold;
                const isRedline = idx >= 9;
                return (
                  <div
                    key={idx}
                    className={`h-1.5 flex-1 rounded-xs ${
                      lit
                        ? isRedline
                          ? 'bg-rose-500'
                          : 'bg-amber-400'
                        : 'bg-white/10'
                    }`}
                  />
                );
              })}
            </div>

            {/* Nitro & Slipstream Indicator */}
            <div className="mt-2.5">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 font-medium text-cyan-300">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  Nitro
                </span>
                <span className="font-telemetry text-slate-200">
                  {telemetry.nitro}%{telemetry.isBoosting ? ' · BOOST' : ''}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full origin-left bg-cyan-400"
                  style={{ transform: `scaleX(${telemetry.nitro / 100})` }}
                />
              </div>
            </div>

            {telemetry.isDrafting && (
              <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-emerald-400">
                <span className="flex items-center gap-1">
                  <Wind className="h-3 w-3" aria-hidden="true" />
                  Slipstream Active
                </span>
                <span>+N2O</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
