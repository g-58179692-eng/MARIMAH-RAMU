export type OccupationCategory =
  | 'Healthcare'
  | 'Public Service'
  | 'STEM & Trades'
  | 'Creative & Culinary';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

export type ActiveTab = 'arena' | 'leaderboard' | 'analytics' | 'guide';

export type Language = 'en' | 'bm';

export interface OccupationItem {
  id: string;
  occupation: string;
  bmTitle: string;
  category: OccupationCategory;
  readingPassage: string;
  bmClue: string;
  hint: string;
  workplace: string;
  funFact: string;
  distractors: [string, string];
}

export interface BasketOption {
  letter: 'A' | 'B' | 'C';
  label: string;
  isCorrect: boolean;
}

export interface ThrowRecord {
  questionIndex: number;
  occupation: string;
  category: OccupationCategory;
  chosenAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  reactionTimeSec: number;
  pointsEarned: number;
  cumulativeScore: number;
  streakAtThrow: number;
  throwMethod: 'gesture' | 'pointer' | 'keyboard';
  timestamp: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  classroom: string;
  score: number;
  accuracy: number;
  bestStreak: number;
  avgTimeSec: number;
  questionsAnswered: number;
  isCurrentUser?: boolean;
  updatedAt: number;
}
