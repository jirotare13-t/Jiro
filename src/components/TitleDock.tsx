import { ChevronDown, ChevronUp, Play, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { CAR_SPECS, TRACK_THEMES } from '../game/constants';
import { CarSpec, RaceLength, TrackThemeId } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleDockProps {
  selectedCar: CarSpec;
  selectedThemeId: TrackThemeId;
  totalLaps: RaceLength;
  totalWins: number;
  bestTimeLabel: string;
  muted: boolean;
  onSelectCar: (car: CarSpec) => void;
  onSelectTheme: (themeId: TrackThemeId) => void;
  onSelectLaps: (laps: RaceLength) => void;
  onToggleMute: () => void;
  onOpenLeaderboard: () => void;
  onStartRace: () => void;
}

export function TitleDock({
  selectedCar,
  selectedThemeId,
  totalLaps,
  totalWins,
  bestTimeLabel,
  muted,
  onSelectCar,
  onSelectTheme,
  onSelectLaps,
  onToggleMute,
  onOpenLeaderboard,
  onStartRace,
}: TitleDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Redline GP
          </h1>
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span>Lamborghini V12 Series</span>
            <span aria-hidden="true">·</span>
            <span className="font-telemetry">{totalWins} Wins</span>
            <span aria-hidden="true">·</span>
            <span className="font-telemetry">Best {bestTimeLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-[#0B0F17]/90 px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-white/30 hover:bg-[#131926] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Standings</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0B0F17]/90 text-slate-200 transition-colors hover:border-white/30 hover:bg-[#131926] shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Bottom Collapsible Lamborghini Garage & Race Launch Dock */}
      <div className="mx-auto flex w-full max-w-[960px] flex-col items-center">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 flex h-8 items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#0B0F17]/90 px-3 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show Garage</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!collapsed && (
          <div className="pointer-events-auto w-full rounded-xl border border-white/15 bg-[#0B0F17]/92 p-4 shadow-2xl sm:p-5">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
              {/* Lamborghini Model Selection */}
              <div className="lg:col-span-5">
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-300">
                    Lamborghini Garage
                  </span>
                  <span className="font-telemetry text-xs text-slate-400">
                    {selectedCar.topSpeedKmh} km/h max
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {CAR_SPECS.map((car) => {
                    const active = car.id === selectedCar.id;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => onSelectCar(car)}
                        className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          active
                            ? 'border-amber-400 bg-white/10 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="mb-1 flex w-full items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: car.cssColor }}
                          />
                          <span className="truncate text-xs font-semibold">{car.name}</span>
                        </div>
                        <span className="font-telemetry text-[11px] text-slate-400">
                          V12 · {car.topSpeedKmh}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {/* Spec Bars */}
                <div className="mt-2.5 grid grid-cols-3 gap-3 text-[11px] text-slate-400">
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Accel</span>
                      <span className="font-telemetry text-slate-200">
                        {selectedCar.accelRating}/10
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full origin-left bg-amber-400 transition-transform duration-200"
                        style={{ transform: `scaleX(${selectedCar.accelRating / 10})` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Cornering</span>
                      <span className="font-telemetry text-slate-200">
                        {selectedCar.handlingRating}/10
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full origin-left bg-cyan-400 transition-transform duration-200"
                        style={{ transform: `scaleX(${selectedCar.handlingRating / 10})` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Nitro</span>
                      <span className="font-telemetry text-slate-200">
                        {selectedCar.nitroRating}/10
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full origin-left bg-lime-400 transition-transform duration-200"
                        style={{ transform: `scaleX(${selectedCar.nitroRating / 10})` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Circuit & Race Length */}
              <div className="flex flex-col gap-3 lg:col-span-4">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Grand Prix Circuit
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(TRACK_THEMES) as TrackThemeId[]).map((id) => {
                      const theme = TRACK_THEMES[id];
                      const active = id === selectedThemeId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectTheme(id)}
                          className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition-colors whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-amber-400 ${
                            active
                              ? 'border-amber-400 bg-white/10 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {theme.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Race Distance (6 Cars)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectLaps(3)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        totalLaps === 3
                          ? 'border-amber-400 bg-white/10 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      3 Laps Sprint
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectLaps(5)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        totalLaps === 5
                          ? 'border-amber-400 bg-white/10 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      5 Laps Grand Prix
                    </button>
                  </div>
                </div>
              </div>

              {/* Start Race CTA */}
              <div className="flex flex-col justify-between gap-2 lg:col-span-3">
                <button
                  type="button"
                  onClick={onStartRace}
                  className="font-display flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 text-base font-bold text-slate-950 transition-colors hover:bg-amber-400 active:translate-y-px whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Start Race</span>
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  WASD / Arrows · Space Nitro · C Camera
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
