import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  HelpCircle,
  Play,
  RotateCcw,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { INITIAL_LEADERBOARD, OCCUPATIONS, UI_COPY } from './data/occupations';
import {
  ActiveTab,
  BasketOption,
  GameState,
  Language,
  LeaderboardEntry,
  OccupationItem,
  ThrowRecord,
} from './types/game';
import { MirrorGameCanvas } from './components/MirrorGameCanvas';
import { InteractiveCharts } from './components/InteractiveCharts';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { VocabGuide } from './components/VocabGuide';
import { soundFx } from './utils/sound';

const LEADERBOARD_STORAGE_KEY = 'occupation_ls331_leaderboard_v1';
const PROFILE_STORAGE_KEY = 'occupation_ls331_profile_v1';
const ROUND_LENGTH = 10;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildBaskets(item: OccupationItem): BasketOption[] {
  const labels = shuffleArray([item.occupation, item.distractors[0], item.distractors[1]]);
  const letters: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  return labels.map((label, idx) => ({
    letter: letters[idx],
    label,
    isCorrect: label === item.occupation,
  }));
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('arena');
  const [language, setLanguage] = useState<Language>('en');
  const [muted, setMuted] = useState(false);

  // Student Profile
  const [studentName, setStudentName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) return JSON.parse(saved).name || 'Aiman Hakim';
    } catch {}
    return 'Aiman Hakim';
  });

  const [classroom, setClassroom] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (saved) return JSON.parse(saved).classroom || '5 Bestari';
    } catch {}
    return '5 Bestari';
  });

  const currentPlayerId = 'current-student';

  // Persistent Classroom Leaderboard
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => {
    try {
      const saved = localStorage.getItem(LEADERBOARD_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LeaderboardEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_LEADERBOARD;
  });

  // Game Session State
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [deck, setDeck] = useState<OccupationItem[]>(() => shuffleArray(OCCUPATIONS).slice(0, ROUND_LENGTH));
  const [questionIndex, setQuestionIndex] = useState(0);
  const [baskets, setBaskets] = useState<BasketOption[]>(() => buildBaskets(deck[0]));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [history, setHistory] = useState<ThrowRecord[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    points: number;
    chosen: string;
    correct: string;
    funFact: string;
  } | null>(null);

  // Live Tracking Telemetry
  const [telemetry, setTelemetry] = useState({
    cameraActive: false,
    handDetected: false,
    faceDetected: false,
    handVelocity: 0,
    aimedIndex: null as number | null,
  });

  const questionStartRef = useRef<number>(Date.now());
  const advanceTimerRef = useRef<number | null>(null);

  const t = UI_COPY[language];
  const currentItem = deck[questionIndex] || deck[0];

  // Persist profile & leaderboard
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name: studentName, classroom }));
    } catch {}
  }, [studentName, classroom]);

  useEffect(() => {
    try {
      localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(leaderboard));
    } catch {}
  }, [leaderboard]);

  // Live question timer
  useEffect(() => {
    if (gameState !== 'PLAYING' || feedback) return;
    const interval = window.setInterval(() => {
      setElapsedSec((Date.now() - questionStartRef.current) / 1000);
    }, 100);
    return () => window.clearInterval(interval);
  }, [gameState, feedback, questionIndex]);

  useEffect(() => {
    soundFx.muted = muted;
  }, [muted]);

  // Real-time leaderboard synchronization on every throw or profile edit
  const syncLeaderboard = useCallback(
    (
      nextScore: number,
      nextHistory: ThrowRecord[],
      nextBestStreak: number,
      nameOverride?: string,
      classOverride?: string
    ) => {
      const correctCount = nextHistory.filter((h) => h.isCorrect).length;
      const accuracy =
        nextHistory.length > 0 ? Math.round((correctCount / nextHistory.length) * 100) : 0;
      const avgTimeSec =
        nextHistory.length > 0
          ? nextHistory.reduce((acc, h) => acc + h.reactionTimeSec, 0) / nextHistory.length
          : 0;

      setLeaderboard((prev) => {
        const cleanName = (nameOverride ?? studentName).trim() || 'Student';
        const cleanClass = (classOverride ?? classroom).trim() || '5 Bestari';
        const others = prev.filter((e) => e.id !== currentPlayerId);
        const updatedEntry: LeaderboardEntry = {
          id: currentPlayerId,
          name: cleanName,
          classroom: cleanClass,
          score: nextScore,
          accuracy,
          bestStreak: nextBestStreak,
          avgTimeSec,
          questionsAnswered: nextHistory.length,
          isCurrentUser: true,
          updatedAt: Date.now(),
        };
        return [...others, updatedEntry];
      });
    },
    [studentName, classroom]
  );

  const handleUpdateProfile = (nextName: string, nextClass: string) => {
    setStudentName(nextName);
    setClassroom(nextClass);
    syncLeaderboard(score, history, bestStreak, nextName, nextClass);
  };

  const handleResetLeaderboard = () => {
    setLeaderboard(INITIAL_LEADERBOARD);
  };

  const startNewGame = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const newDeck = shuffleArray(OCCUPATIONS).slice(0, ROUND_LENGTH);
    setDeck(newDeck);
    setQuestionIndex(0);
    setBaskets(buildBaskets(newDeck[0]));
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setHistory([]);
    setShowHint(false);
    setFeedback(null);
    setElapsedSec(0);
    questionStartRef.current = Date.now();
    setGameState('PLAYING');
    setActiveTab('arena');
    syncLeaderboard(0, [], 0);
  }, [syncLeaderboard]);

  const advanceQuestion = useCallback(
    (currIdx: number, activeDeck: OccupationItem[]) => {
      if (currIdx + 1 >= activeDeck.length) {
        setGameState('GAME_OVER');
        setFeedback(null);
        soundFx.playVictory();
        return;
      }
      const nextIdx = currIdx + 1;
      setQuestionIndex(nextIdx);
      setBaskets(buildBaskets(activeDeck[nextIdx]));
      setShowHint(false);
      setFeedback(null);
      setElapsedSec(0);
      questionStartRef.current = Date.now();
    },
    []
  );

  const handleBasketHit = useCallback(
    (option: BasketOption, method: 'gesture' | 'pointer' | 'keyboard') => {
      if (gameState !== 'PLAYING' || feedback) return;

      const reactionTimeSec = Math.max(0.4, (Date.now() - questionStartRef.current) / 1000);
      const isCorrect = option.isCorrect;

      let nextStreak = isCorrect ? streak + 1 : 0;
      let nextBestStreak = Math.max(bestStreak, nextStreak);
      let pointsEarned = 0;

      if (isCorrect) {
        const speedBonus = reactionTimeSec < 3.5 ? 50 : reactionTimeSec < 6.5 ? 25 : 0;
        const streakBonus = nextStreak >= 4 ? 60 : nextStreak === 3 ? 40 : nextStreak === 2 ? 20 : 0;
        pointsEarned = 100 + speedBonus + streakBonus;
        soundFx.playSwish(nextStreak);
      } else {
        soundFx.playMiss();
      }

      const nextScore = score + pointsEarned;
      const record: ThrowRecord = {
        questionIndex,
        occupation: currentItem.occupation,
        category: currentItem.category,
        chosenAnswer: option.label,
        correctAnswer: currentItem.occupation,
        isCorrect,
        reactionTimeSec,
        pointsEarned,
        cumulativeScore: nextScore,
        streakAtThrow: nextStreak,
        throwMethod: method,
        timestamp: Date.now(),
      };

      const nextHistory = [...history, record];
      setScore(nextScore);
      setStreak(nextStreak);
      setBestStreak(nextBestStreak);
      setHistory(nextHistory);
      setFeedback({
        isCorrect,
        points: pointsEarned,
        chosen: option.label,
        correct: currentItem.occupation,
        funFact: currentItem.funFact,
      });

      // Immediately update live classroom leaderboard
      syncLeaderboard(nextScore, nextHistory, nextBestStreak);

      // Smooth auto-advance after 1.9 seconds
      advanceTimerRef.current = window.setTimeout(() => {
        advanceQuestion(questionIndex, deck);
      }, 1900);
    },
    [
      gameState,
      feedback,
      streak,
      bestStreak,
      score,
      questionIndex,
      currentItem,
      history,
      syncLeaderboard,
      advanceQuestion,
      deck,
    ]
  );

  const speakPassage = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !currentItem) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentItem.readingPassage);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  const accuracyPct = useMemo(() => {
    if (history.length === 0) return 0;
    const correct = history.filter((h) => h.isCorrect).length;
    return Math.round((correct / history.length) * 100);
  }, [history]);

  const avgTimeSec = useMemo(() => {
    if (history.length === 0) return 0;
    return history.reduce((sum, h) => sum + h.reactionTimeSec, 0) / history.length;
  }, [history]);

  const topLeaderboardScore = useMemo(() => {
    return leaderboard.reduce((max, e) => Math.max(max, e.score), 0);
  }, [leaderboard]);

  const currentRank = useMemo(() => {
    const sorted = [...leaderboard].sort((a, b) => b.score - a.score);
    const idx = sorted.findIndex((e) => e.id === currentPlayerId);
    return idx >= 0 ? idx + 1 : sorted.length + 1;
  }, [leaderboard]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('arena')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            {t.brand}
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                ['arena', t.navArena],
                ['leaderboard', t.navLeaderboard],
                ['analytics', t.navAnalytics],
                ['guide', t.navGuide],
              ] as [ActiveTab, string][]
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeTab === tabKey
                    ? 'border-emerald-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={startNewGame}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {gameState === 'PLAYING' ? t.newRound : t.startGame}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-5 space-y-5">
        {/* Sub-header Utility & Live Telemetry Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">LS 3.3.1 Reading Challenge</span>
            <span aria-hidden="true">·</span>
            <span>{studentName} ({classroom})</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Rank #{currentRank} of {leaderboard.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Segmented Control */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bm')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  language === 'bm' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                BM
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 hover:text-slate-900 transition-colors"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: ARENA */}
        {activeTab === 'arena' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Stage (8 cols ~ 66%) */}
            <div className="lg:col-span-8 space-y-4">
              {/* Reading Comprehension Prompt Card OR Title Setup */}
              {gameState === 'TITLE_MENU' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="max-w-xl space-y-2">
                      <div className="text-xs font-semibold text-emerald-700">
                        CEFR English LS 3.3.1 · Motion Gesture Basketball
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                        {language === 'bm'
                          ? 'Baca Petikan Pekerjaan & Baling Bola ke Bakul Jawapan'
                          : 'Read the Occupation Clue & Throw the Ball into the Correct Basket'}
                      </h1>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {language === 'bm'
                          ? 'Aktifkan cermin kamera di bawah untuk melihat penjejak wajah dan tangan anda secara langsung menggunakan Google MediaPipe. Angkat tangan untuk memegang bola dan hayun ke atas ke bakul jawapan A, B, atau C!'
                          : 'Enable the live mirror below to see real-time Google MediaPipe hand and face tracking. Raise your hand to hold the basketball, aim at Basket A, B, or C, and flick upward to score points and climb the live classroom leaderboard.'}
                      </p>
                    </div>

                    <div className="w-full sm:w-auto flex flex-col gap-3 min-w-[240px]">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.studentName}
                          </label>
                          <input
                            type="text"
                            value={studentName}
                            onChange={(e) => handleUpdateProfile(e.target.value, classroom)}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            {t.classroom}
                          </label>
                          <input
                            type="text"
                            value={classroom}
                            onChange={(e) => handleUpdateProfile(studentName, e.target.value)}
                            className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={startNewGame}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                      >
                        <Play className="w-4 h-4" />
                        <span>{t.startGame} (10 Questions)</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {gameState === 'PLAYING' && currentItem && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700">{t.questionLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Question {questionIndex + 1} / {deck.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentItem.category}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-600 mr-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {elapsedSec.toFixed(1)}s
                      </span>
                      <button
                        type="button"
                        onClick={speakPassage}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{t.readAloud}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHint((h) => !h)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>{showHint ? t.hideHint : t.showHint}</span>
                      </button>
                    </div>
                  </div>

                  <p className="font-display text-lg sm:text-xl font-medium text-slate-900 leading-snug">
                    “{currentItem.readingPassage}”
                  </p>

                  {showHint && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-amber-800">
                      <span className="font-semibold">Clue:</span> {currentItem.hint} ({currentItem.bmClue})
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`mt-3 p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                        feedback.isCorrect
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 text-sm">
                        {feedback.isCorrect ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                        )}
                        <div>
                          <div className="font-semibold">
                            {feedback.isCorrect
                              ? `${t.correctFeedback} (+${feedback.points} pts)`
                              : `${t.wrongFeedback} · Answer: ${feedback.correct}`}
                          </div>
                          <div className="text-xs opacity-85">{feedback.funFact}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (advanceTimerRef.current) {
                            window.clearTimeout(advanceTimerRef.current);
                            advanceTimerRef.current = null;
                          }
                          advanceQuestion(questionIndex, deck);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 shrink-0"
                      >
                        Next Question
                      </button>
                    </div>
                  )}
                </div>
              )}

              {gameState === 'GAME_OVER' && (
                <div className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-6">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 mb-1">
                        <Sparkles className="w-4 h-4" />
                        <span>Round Completed · LS 3.3.1 Achieved</span>
                      </div>
                      <h2 className="font-display text-2xl font-bold text-slate-900">
                        Great effort, {studentName}!
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Final Score: <span className="font-mono font-bold text-slate-900">{score.toLocaleString()}</span> · Accuracy:{' '}
                        <span className="font-mono font-bold text-slate-900">{accuracyPct}%</span> · Best Streak:{' '}
                        <span className="font-mono font-bold text-slate-900">{bestStreak}x</span> · Classroom Rank:{' '}
                        <span className="font-mono font-bold text-emerald-700">#{currentRank}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Inspect Charts
                      </button>
                      <button
                        type="button"
                        onClick={startNewGame}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.playAgain}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Mirror & Throwing Canvas */}
              <MirrorGameCanvas
                gameState={gameState}
                baskets={baskets}
                questionKey={`${questionIndex}-${currentItem?.id || 'init'}`}
                streak={streak}
                studentName={studentName}
                language={language}
                onBasketHit={handleBasketHit}
                onTrackingTelemetry={setTelemetry}
              />
            </div>

            {/* Right Control & Motivation Deck (4 cols ~ 34%) */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Real-Time Score Metrics Grid */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{t.scoreLabel}</span>
                    <Trophy className="w-3.5 h-3.5 text-amber-600" />
                  </div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {score.toLocaleString()}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{t.streakLabel}</span>
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                  </div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {streak}x
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{t.accuracyLabel}</span>
                    <Target className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-mono text-xl font-bold tabular-nums text-slate-900">
                    {history.length > 0 ? `${accuracyPct}%` : '—'}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span>{t.avgTimeLabel}</span>
                    <Clock className="w-3.5 h-3.5 text-sky-600" />
                  </div>
                  <div className="font-mono text-xl font-bold tabular-nums text-slate-900">
                    {history.length > 0 ? `${avgTimeSec.toFixed(1)}s` : '—'}
                  </div>
                </div>
              </div>

              {/* Compact Real-Time Score Progression Chart */}
              <InteractiveCharts
                history={history}
                topLeaderboardScore={topLeaderboardScore}
                handVelocity={telemetry.handVelocity}
                cameraActive={telemetry.cameraActive}
                handDetected={telemetry.handDetected}
                language={language}
                compact
              />

              {/* Live Classroom Standings */}
              <LeaderboardPanel
                entries={leaderboard}
                currentPlayerId={currentPlayerId}
                studentName={studentName}
                classroom={classroom}
                onUpdateProfile={handleUpdateProfile}
                onResetLeaderboard={handleResetLeaderboard}
                language={language}
                compact
              />
            </aside>
          </div>
        )}

        {/* TAB 2: FULL LEADERBOARD */}
        {activeTab === 'leaderboard' && (
          <LeaderboardPanel
            entries={leaderboard}
            currentPlayerId={currentPlayerId}
            studentName={studentName}
            classroom={classroom}
            onUpdateProfile={handleUpdateProfile}
            onResetLeaderboard={handleResetLeaderboard}
            language={language}
          />
        )}

        {/* TAB 3: INTERACTIVE GRAPHICS & ANALYTICS */}
        {activeTab === 'analytics' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {language === 'bm'
                    ? 'Analisis Prestasi & Grafik Interaktif'
                    : 'Interactive Performance Analytics'}
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  {language === 'bm'
                    ? 'Arahkan kursor atau klik pada graf untuk menyemak setiap balingan, kelajuan masa tindak balas, dan penguasaan topik.'
                    : 'Hover or click chart nodes and category bars to inspect every throw, reaction speed, and LS 3.3.1 topic mastery.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('arena')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Back to Arena
              </button>
            </div>

            <InteractiveCharts
              history={history}
              topLeaderboardScore={topLeaderboardScore}
              handVelocity={telemetry.handVelocity}
              cameraActive={telemetry.cameraActive}
              handDetected={telemetry.handDetected}
              language={language}
            />
          </div>
        )}

        {/* TAB 4: LS 3.3.1 VOCABULARY & READING GUIDE */}
        {activeTab === 'guide' && (
          <VocabGuide
            language={language}
            onStartPractice={() => setActiveTab('arena')}
          />
        )}
      </main>
    </div>
  );
}
