import React, { useMemo, useState } from 'react';
import { BarChart3, Gauge, TrendingUp } from 'lucide-react';
import { Language, OccupationCategory, ThrowRecord } from '../types/game';

interface InteractiveChartsProps {
  history: ThrowRecord[];
  topLeaderboardScore: number;
  handVelocity: number;
  cameraActive: boolean;
  handDetected: boolean;
  language: Language;
  compact?: boolean;
}

const CATEGORIES: OccupationCategory[] = [
  'Healthcare',
  'Public Service',
  'STEM & Trades',
  'Creative & Culinary',
];

export const InteractiveCharts: React.FC<InteractiveChartsProps> = ({
  history,
  topLeaderboardScore,
  handVelocity,
  cameraActive,
  handDetected,
  language,
  compact = false,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<OccupationCategory | null>(null);

  const activePoint =
    hoveredIdx !== null && history[hoveredIdx]
      ? history[hoveredIdx]
      : history.length > 0
      ? history[history.length - 1]
      : null;

  // Chart dimensions
  const width = 520;
  const height = compact ? 175 : 220;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxScore = useMemo(() => {
    const highestThrow = history.reduce((max, r) => Math.max(max, r.cumulativeScore), 0);
    return Math.max(300, highestThrow + 150, topLeaderboardScore > 0 && highestThrow > topLeaderboardScore * 0.6 ? topLeaderboardScore + 100 : 0);
  }, [history, topLeaderboardScore]);

  const points = useMemo(() => {
    const totalSlots = Math.max(history.length, 1);
    return history.map((rec, i) => {
      const x =
        history.length === 1
          ? padL + innerW * 0.5
          : padL + (i / (totalSlots - 1)) * innerW;
      const y = padT + innerH - (rec.cumulativeScore / maxScore) * innerH;
      return { x, y, rec, idx: i };
    });
  }, [history, innerH, innerW, maxScore]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const base = padT + innerH;
    return `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${base} L ${points[0].x.toFixed(1)} ${base} Z`;
  }, [linePath, points, innerH]);

  const categoryStats = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const items = history.filter((h) => h.category === cat);
      const correct = items.filter((h) => h.isCorrect).length;
      const accuracy = items.length > 0 ? Math.round((correct / items.length) * 100) : 0;
      const avgTime =
        items.length > 0
          ? items.reduce((s, r) => s + r.reactionTimeSec, 0) / items.length
          : 0;
      return { category: cat, total: items.length, correct, accuracy, avgTime, items };
    });
  }, [history]);

  const leaderY =
    topLeaderboardScore <= maxScore
      ? padT + innerH - (topLeaderboardScore / maxScore) * innerH
      : null;

  const velocityPct = Math.min(100, Math.round(handVelocity * 1800));

  return (
    <div className="space-y-4">
      {/* 1. Real-Time Score Trajectory Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display font-semibold text-sm text-slate-900">
              {language === 'bm' ? 'Graf Skor Masa Sebenar' : 'Real-Time Score Progression'}
            </h3>
          </div>
          {activePoint ? (
            <div className="text-xs text-slate-600 tabular-nums">
              <span className="font-semibold text-slate-900">{activePoint.occupation}</span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span className={activePoint.isCorrect ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                {activePoint.isCorrect ? `+${activePoint.pointsEarned} pts` : 'Missed'}
              </span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span>{activePoint.reactionTimeSec.toFixed(1)}s</span>
            </div>
          ) : (
            <span className="text-xs text-slate-500">
              {language === 'bm' ? 'Baling bola untuk mula merakam graf' : 'Throw a ball to plot live score'}
            </span>
          )}
        </div>

        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label="Real-Time Score Progression Chart"
          >
            <defs>
              <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + innerH - t * innerH;
              const val = Math.round(t * maxScore);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Top Leader Benchmark Line */}
            {leaderY !== null && (
              <g>
                <line
                  x1={padL}
                  y1={leaderY}
                  x2={width - padR}
                  y2={leaderY}
                  stroke="#d97706"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <text
                  x={width - padR}
                  y={leaderY - 5}
                  textAnchor="end"
                  className="fill-amber-600 text-[10px] font-semibold"
                >
                  #1 Target: {topLeaderboardScore}
                </text>
              </g>
            )}

            {/* Area & Line */}
            {points.length > 1 && (
              <>
                <path d={areaPath} fill="url(#scoreAreaGrad)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Interactive Data Nodes */}
            {points.map((pt) => {
              const isSelected = hoveredIdx === pt.idx;
              return (
                <g
                  key={pt.idx}
                  onMouseEnter={() => setHoveredIdx(pt.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(pt.idx)}
                  className="cursor-pointer"
                >
                  <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 6 : 4.5}
                    fill={pt.rec.isCorrect ? '#059669' : '#e11d48'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    Q{pt.idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* 2. Category Mastery & Real-Time Hand Velocity */}
      {!compact && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-sky-600" />
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  {language === 'bm' ? 'Penguasaan Kategori Pekerjaan' : 'Occupation Category Mastery'}
                </h3>
              </div>
              <span className="text-xs text-slate-500">Click bar to inspect</span>
            </div>

            <div className="space-y-3">
              {categoryStats.map((stat) => {
                const isSelected = selectedCategory === stat.category;
                return (
                  <button
                    key={stat.category}
                    type="button"
                    onClick={() =>
                      setSelectedCategory(isSelected ? null : stat.category)
                    }
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50/50'
                        : 'border-slate-100 hover:border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-slate-800">{stat.category}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {stat.total > 0
                          ? `${stat.accuracy}% (${stat.correct}/${stat.total}) · ${stat.avgTime.toFixed(1)}s`
                          : 'No attempts yet'}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all duration-300"
                        style={{ width: `${stat.total > 0 ? Math.max(6, stat.accuracy) : 0}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedCategory && (
              <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                <div className="font-semibold text-slate-800 mb-1">
                  {selectedCategory} Attempts
                </div>
                {categoryStats.find((c) => c.category === selectedCategory)?.items.length ? (
                  <div className="space-y-1">
                    {categoryStats
                      .find((c) => c.category === selectedCategory)
                      ?.items.map((item, i) => (
                        <div key={i} className="flex items-center justify-between tabular-nums">
                          <span>{item.occupation}</span>
                          <span className={item.isCorrect ? 'text-emerald-600 font-medium' : 'text-rose-600 font-medium'}>
                            {item.isCorrect ? `+${item.pointsEarned} pts` : `Chose ${item.chosenAnswer}`} · {item.reactionTimeSec.toFixed(1)}s
                          </span>
                        </div>
                      ))}
                  </div>
                ) : (
                  <span>No throws recorded in this category yet.</span>
                )}
              </div>
            )}
          </div>

          {/* 3. Throw Speed & Reaction Analytics */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Gauge className="w-4 h-4 text-amber-600" />
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  {language === 'bm' ? 'Kelajuan Tindak Balas & Gerakan' : 'Reaction Speed & Motion Telemetry'}
                </h3>
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-600">Live Hand Motion Intensity</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {cameraActive ? (handDetected ? `${velocityPct}%` : 'Waiting for hand') : 'Camera Off'}
                  </span>
                </div>
                <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-amber-500 transition-all duration-100"
                    style={{ width: `${cameraActive && handDetected ? velocityPct : 0}%` }}
                  />
                </div>
              </div>

              {/* Per-question Reaction Time Bars */}
              <div className="text-xs font-medium text-slate-700 mb-2">
                Question Reaction Time (seconds)
              </div>
              {history.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  Complete your first throw to see reaction speed bars.
                </div>
              ) : (
                <div className="flex items-end gap-2 h-28 pt-2 px-1 border-b border-slate-200">
                  {history.map((rec, i) => {
                    const barHeight = Math.min(100, Math.max(14, (rec.reactionTimeSec / 10) * 100));
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                        <span className="text-[10px] font-mono tabular-nums text-slate-500">
                          {rec.reactionTimeSec.toFixed(1)}s
                        </span>
                        <div
                          title={`${rec.occupation}: ${rec.reactionTimeSec.toFixed(1)}s`}
                          className={`w-full max-w-[28px] rounded-t transition-all ${
                            rec.isCorrect ? 'bg-emerald-500' : 'bg-rose-400'
                          }`}
                          style={{ height: `${barHeight}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-3 text-xs text-slate-500 flex items-center justify-between">
              <span>Speed Bonus: &lt;3s (+50) · &lt;6s (+25)</span>
              <span className="font-mono tabular-nums">
                {history.filter((h) => h.throwMethod === 'gesture').length} gesture throws
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
