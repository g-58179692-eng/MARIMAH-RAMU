import React, { useMemo, useState } from 'react';
import { Award, Medal, RotateCcw, Trophy, UserCheck } from 'lucide-react';
import { Language, LeaderboardEntry } from '../types/game';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentPlayerId: string;
  studentName: string;
  classroom: string;
  onUpdateProfile: (name: string, classroom: string) => void;
  onResetLeaderboard: () => void;
  language: Language;
  compact?: boolean;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  entries,
  currentPlayerId,
  studentName,
  classroom,
  onUpdateProfile,
  onResetLeaderboard,
  language,
  compact = false,
}) => {
  const [classFilter, setClassFilter] = useState<string>('ALL');

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.accuracy - a.accuracy;
    });
  }, [entries]);

  const classrooms = useMemo(() => {
    const unique = Array.from(new Set(entries.map((e) => e.classroom).filter(Boolean)));
    return ['ALL', ...unique];
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (classFilter === 'ALL') return sortedEntries;
    return sortedEntries.filter((e) => e.classroom === classFilter);
  }, [sortedEntries, classFilter]);

  const currentRank = sortedEntries.findIndex((e) => e.id === currentPlayerId) + 1;

  if (compact) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600" />
            <h3 className="font-display font-semibold text-sm text-slate-900">
              {language === 'bm' ? 'Papan Skor Masa Sebenar' : 'Live Classroom Leaderboard'}
            </h3>
          </div>
          {currentRank > 0 && (
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700">
              Rank #{currentRank}
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {sortedEntries.slice(0, 6).map((entry, index) => {
            const isCurrent = entry.id === currentPlayerId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between py-2 px-2 rounded-lg transition-colors ${
                  isCurrent ? 'bg-emerald-50/90' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 text-xs font-mono tabular-nums font-bold ${
                      index === 0
                        ? 'text-amber-600'
                        : index === 1
                        ? 'text-slate-600'
                        : index === 2
                        ? 'text-amber-800'
                        : 'text-slate-400'
                    }`}
                  >
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {entry.name}
                      {isCurrent && (
                        <span className="ml-1.5 text-[11px] font-medium text-emerald-700">
                          ({language === 'bm' ? 'Anda' : 'You'})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {entry.classroom} · {entry.accuracy}% acc
                    </div>
                  </div>
                </div>
                <div className="text-sm font-mono tabular-nums font-bold text-slate-900 shrink-0">
                  {entry.score.toLocaleString()}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const topThree = filteredEntries.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Student Profile & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {language === 'bm' ? 'Nama Murid' : 'Student Name'}
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => onUpdateProfile(e.target.value, classroom)}
              placeholder="Enter student name"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {language === 'bm' ? 'Kelas' : 'Classroom'}
            </label>
            <input
              type="text"
              value={classroom}
              onChange={(e) => onUpdateProfile(studentName, e.target.value)}
              placeholder="e.g. 5 Bestari"
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-36"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {classrooms.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  classFilter === cls
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cls === 'ALL' ? 'All Classes' : cls}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onResetLeaderboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg bg-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Standings</span>
          </button>
        </div>
      </div>

      {/* Top 3 Podium */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => {
            const isCurrent = entry.id === currentPlayerId;
            const iconColor =
              idx === 0 ? 'text-amber-500' : idx === 1 ? 'text-slate-500' : 'text-amber-700';
            return (
              <div
                key={entry.id}
                className={`bg-white border rounded-xl p-5 ${
                  isCurrent ? 'border-emerald-500 ring-1 ring-emerald-500/30' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold text-slate-500">RANK #{idx + 1}</span>
                  {idx === 0 ? (
                    <Trophy className={`w-5 h-5 ${iconColor}`} />
                  ) : idx === 1 ? (
                    <Medal className={`w-5 h-5 ${iconColor}`} />
                  ) : (
                    <Award className={`w-5 h-5 ${iconColor}`} />
                  )}
                </div>
                <div className="font-display text-lg font-bold text-slate-900 truncate">
                  {entry.name}
                </div>
                <div className="text-xs text-slate-500 mb-4">
                  {entry.classroom} · Best Streak {entry.bestStreak}x
                </div>
                <div className="flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {entry.score.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-emerald-700 tabular-nums">
                    {entry.accuracy}% accuracy
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Rankings Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4 text-right">Accuracy</th>
                <th className="py-3 px-4 text-right">Best Streak</th>
                <th className="py-3 px-4 text-right">Avg Speed</th>
                <th className="py-3 px-4 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredEntries.map((entry, idx) => {
                const isCurrent = entry.id === currentPlayerId;
                return (
                  <tr
                    key={entry.id}
                    className={isCurrent ? 'bg-emerald-50/80 font-medium' : 'hover:bg-slate-50/60'}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{entry.name}</span>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Live</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{entry.classroom}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {entry.accuracy}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {entry.bestStreak}x
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {entry.avgTimeSec > 0 ? `${entry.avgTimeSec.toFixed(1)}s` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
