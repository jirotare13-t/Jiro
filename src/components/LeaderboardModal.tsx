import { X } from 'lucide-react';
import { CAR_SPECS, TRACK_THEMES } from '../game/constants';
import { SavedRaceRecord } from '../game/types';
import { formatRaceTime } from './RacingHud';

interface LeaderboardModalProps {
  records: SavedRaceRecord[];
  onClose: () => void;
}

function posLabel(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}

export function LeaderboardModal({ records, onClose }: LeaderboardModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="standings-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-white/15 bg-[#0B0F17] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 id="standings-title" className="font-display text-xl font-bold text-white">
              Race Standings &amp; Best Times
            </h2>
            <p className="text-xs text-slate-400">
              Recorded Grand Prix finishes saved locally on this device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close standings"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {records.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-slate-300">No race results recorded yet.</p>
            <p className="mt-1 text-xs text-slate-400">
              Complete a 3-lap or 5-lap race to log your finish time and podium placement.
            </p>
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Finish</th>
                  <th className="py-2 pr-3 font-medium">Lamborghini · Circuit</th>
                  <th className="py-2 pr-3 font-medium">Laps</th>
                  <th className="py-2 pr-3 text-right font-medium">Best Lap</th>
                  <th className="py-2 text-right font-medium">Race Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {records.map((rec) => {
                  const car = CAR_SPECS.find((c) => c.id === rec.carId);
                  const theme = TRACK_THEMES[rec.themeId];
                  return (
                    <tr key={rec.id} className="text-slate-200">
                      <td
                        className={`font-display py-2.5 pr-3 font-bold ${
                          rec.position === 1 ? 'text-amber-400' : 'text-white'
                        }`}
                      >
                        {posLabel(rec.position)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-white">{car?.name ?? rec.carId}</div>
                        <div className="text-[11px] text-slate-400">{theme?.name ?? rec.themeId}</div>
                      </td>
                      <td className="font-telemetry py-2.5 pr-3 text-slate-300">
                        {rec.totalLaps}
                      </td>
                      <td className="font-telemetry py-2.5 pr-3 text-right text-emerald-400">
                        {rec.bestLapSec !== null ? formatRaceTime(rec.bestLapSec) : '--:--.--'}
                      </td>
                      <td className="font-telemetry py-2.5 text-right font-bold text-white">
                        {formatRaceTime(rec.totalTimeSec)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-5 flex justify-end border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
