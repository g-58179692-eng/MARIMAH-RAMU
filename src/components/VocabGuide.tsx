import React, { useState } from 'react';
import { Volume2, BookOpen } from 'lucide-react';
import { OCCUPATIONS } from '../data/occupations';
import { Language, OccupationCategory } from '../types/game';

interface VocabGuideProps {
  language: Language;
  onStartPractice: () => void;
}

const CATEGORIES: ('ALL' | OccupationCategory)[] = [
  'ALL',
  'Healthcare',
  'Public Service',
  'STEM & Trades',
  'Creative & Culinary',
];

export const VocabGuide: React.FC<VocabGuideProps> = ({ language, onStartPractice }) => {
  const [filter, setFilter] = useState<'ALL' | OccupationCategory>('ALL');

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  const filtered =
    filter === 'ALL'
      ? OCCUPATIONS
      : OCCUPATIONS.filter((item) => item.category === filter);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-1">
            <BookOpen className="w-4 h-4" />
            <span>CEFR Reading Standard LS 3.3.1</span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {language === 'bm'
              ? 'Panduan Bacaan & Kosa Kata Pekerjaan'
              : 'Occupation Reading & Vocabulary Guide'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {language === 'bm'
              ? 'Baca petikan pendek ini dan dengar sebutan sebelum membaling bola ke bakul jawapan.'
              : 'Read and listen to each short passage to master key clues before entering the throwing arena.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onStartPractice}
          className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {language === 'bm' ? 'Kembali ke Arena' : 'Practice in Arena'}
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === cat
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat === 'ALL' ? 'All Occupations (12)' : cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <article
            key={item.id}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {item.occupation}
                  </h3>
                  <div className="text-xs text-slate-500">
                    {item.bmTitle} · {item.category} · {item.workplace}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakText(`${item.occupation}. ${item.readingPassage}`)}
                  title="Listen to passage"
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed mt-3">
                {item.readingPassage}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              <div>
                <span className="font-semibold text-slate-700">BM Clue:</span> {item.bmClue}
              </div>
              <div>
                <span className="font-semibold text-slate-700">Fun Fact:</span> {item.funFact}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
