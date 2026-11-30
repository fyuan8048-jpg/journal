import React, { useState, useEffect, useRef } from 'react';
import { Feather, Target, BookOpen, X, ArrowRight } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface QuickBrainDumpModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeCountdownTitle: string;
  onSaveToGoal: (text: string) => void;
  onSaveToJournal: (text: string) => void;
}

/**
 * QuickBrainDumpModal — Zero-friction floating thought capture (`N` shortcut).
 * Lets you jot stray ideas during deep study without leaving your focus stage.
 */
export const QuickBrainDumpModal: React.FC<QuickBrainDumpModalProps> = ({
  isOpen,
  onClose,
  activeCountdownTitle,
  onSaveToGoal,
  onSaveToJournal,
}) => {
  const [text, setText] = useState('');
  const [destination, setDestination] = useState<'journal' | 'goal'>('journal');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    if (destination === 'goal') {
      onSaveToGoal(clean);
    } else {
      onSaveToJournal(clean);
    }
    soundEngine.playSuccessCheck();
    setText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 sm:pt-28 px-4 bg-black/30 backdrop-blur-[2px] animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-lg rounded-3xl bg-neutral-950/90 border border-white/15 backdrop-blur-2xl shadow-[0_24px_70px_rgba(0,0,0,0.85)] p-4 text-white space-y-3 animate-scale-up"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <Feather className="w-3.5 h-3.5 text-amber-300" />
            <span>Quick Brain-Dump</span>
            <span className="text-[10px] font-mono text-neutral-500">Press Enter to save</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close Brain-Dump"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              destination === 'goal'
                ? `Add task to "${activeCountdownTitle}" goals...`
                : 'Capture a fleeting thought or reflection to Journal...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-2xl bg-black/60 border border-white/15 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-300/60"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="p-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-black font-bold transition-all shrink-0"
            title="Save note"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-neutral-500">Save to:</span>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setDestination('journal');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all ${
              destination === 'journal'
                ? 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3 h-3" />
            <span>Visual Journal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              setDestination('goal');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all ${
              destination === 'goal'
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
            }`}
          >
            <Target className="w-3 h-3" />
            <span className="max-w-[160px] truncate">{activeCountdownTitle} Goals</span>
          </button>
        </div>
      </form>
    </div>
  );
};
