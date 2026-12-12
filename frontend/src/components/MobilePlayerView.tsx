import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Film,
  Loader2,
  Music,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { api } from '../api';
import type { BingoCard, GameSummary } from '../types';
import {
  ChristmasLightsGarland,
  HollySprig,
  SnowfallOverlay,
  SnowyPineBackdrop,
} from './ChristmasDecor';

interface MobilePlayerViewProps {
  gameId: number;
}

const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'];

function checkWinningLines(marked: Set<number>, gridSize: number): number[][] {
  const lines: number[][] = [];
  for (let r = 0; r < gridSize; r++) {
    lines.push(Array.from({ length: gridSize }, (_, c) => r * gridSize + c));
  }
  for (let c = 0; c < gridSize; c++) {
    lines.push(Array.from({ length: gridSize }, (_, r) => r * gridSize + c));
  }
  lines.push(Array.from({ length: gridSize }, (_, i) => i * gridSize + i));
  lines.push(Array.from({ length: gridSize }, (_, i) => i * gridSize + (gridSize - 1 - i)));
  return lines.filter((line) => line.every((idx) => marked.has(idx)));
}

export const MobilePlayerView: React.FC<MobilePlayerViewProps> = ({ gameId }) => {
  const [selectedGameId, setSelectedGameId] = useState(gameId);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [card, setCard] = useState<BingoCard | null>(null);
  const [marked, setMarked] = useState<Set<number>>(new Set([12]));
  const [loading, setLoading] = useState(true);

  const storageKeySeed = `holiday_bingo_seed_g${selectedGameId}`;
  const storageKeyMarks = `holiday_bingo_marks_g${selectedGameId}`;

  useEffect(() => {
    api.listGames().then(setGames).catch(() => {});
  }, []);

  const loadCard = useCallback(
    async (forceNew = false) => {
      setLoading(true);
      try {
        const savedSeed = forceNew ? null : localStorage.getItem(storageKeySeed);
        const res = await api.generateCards(selectedGameId, {
          count: 1,
          seed: savedSeed || undefined,
          gridSize: 5,
          poolMode: 'auto',
        });
        const generated = res.cards[0];
        setCard(generated);
        localStorage.setItem(storageKeySeed, generated.card_code);

        if (forceNew) {
          const initial = new Set<number>([12]);
          setMarked(initial);
          localStorage.setItem(storageKeyMarks, JSON.stringify([12]));
        } else {
          const rawMarks = localStorage.getItem(storageKeyMarks);
          if (rawMarks) {
            try {
              const arr = JSON.parse(rawMarks) as number[];
              setMarked(new Set([12, ...arr]));
            } catch {
              setMarked(new Set([12]));
            }
          } else {
            setMarked(new Set([12]));
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [selectedGameId, storageKeyMarks, storageKeySeed]
  );

  useEffect(() => {
    void loadCard(false);
  }, [loadCard]);

  const toggleCell = (idx: number, isFree: boolean) => {
    if (isFree) return;
    setMarked((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      localStorage.setItem(storageKeyMarks, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  const winningLines = useMemo(
    () => (card ? checkWinningLines(marked, card.grid_size) : []),
    [card, marked]
  );
  const winningCellSet = useMemo(() => new Set(winningLines.flat()), [winningLines]);

  return (
    <div className="relative min-h-screen pb-16">
      <SnowfallOverlay />
      <SnowyPineBackdrop />
      <ChristmasLightsGarland compact />

      <div className="relative z-10 mx-auto max-w-xl px-3 pt-3 sm:px-6">
        {/* Top Banner */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HollySprig className="h-8 w-8 shrink-0" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-300">
                Holiday Song &amp; Movie Bingo
              </p>
              <h1 className="font-display text-2xl font-bold text-white">
                {card ? `Round ${card.round_number}: ${card.game_title}` : 'Player Card'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {games.length > 0 && (
              <select
                value={selectedGameId}
                onChange={(e) => setSelectedGameId(Number(e.target.value))}
                className="rounded-xl border border-white/15 bg-pine-900 px-2.5 py-2 text-xs font-semibold text-white"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    Round {g.round_number}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => {
                if (window.confirm('Generate a fresh randomized Bingo card for this round?')) {
                  void loadCard(true);
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              New Card
            </button>
          </div>
        </div>

        {/* Celebratory BINGO Banner */}
        {winningLines.length > 0 && (
          <div className="animate-reveal mb-4 flex items-center justify-between gap-3 rounded-2xl border-2 border-gold-400 bg-gradient-to-r from-holly-600 via-holly-500 to-gold-500 p-4 text-white shadow-xl shadow-holly-600/30">
            <div className="flex items-center gap-3">
              <Trophy className="h-8 w-8 shrink-0 text-gold-200" />
              <div>
                <h2 className="font-display text-xl font-black tracking-wide">
                  BINGO! SHOUT IT OUT!
                </h2>
                <p className="text-xs text-white/90">
                  Show your Card Code{' '}
                  <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono font-bold">
                    {card?.card_code}
                  </span>{' '}
                  to the host to verify!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Interactive 5x5 Card */}
        {loading || !card ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-pine-900/70 py-24 text-slate-300">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-gold-400" />
            Dealing your Holiday Bingo card...
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-3xl border border-gold-400/40 bg-[#081f1a]/92 p-3 shadow-2xl sm:p-4">
            <div className="candy-cane-strip absolute inset-x-0 top-0 h-1.5" />
            <div className="mb-2 mt-1 flex items-center justify-between px-1 text-xs">
              <span className="text-slate-300">Tap any square to stamp</span>
              <span className="rounded-lg border border-gold-400/30 bg-gold-400/15 px-2.5 py-1 font-mono font-bold text-gold-300">
                Code: {card.card_code}
              </span>
            </div>

            {/* B-I-N-G-O Header */}
            <div className="mb-1.5 grid grid-cols-5 gap-1.5">
              {BINGO_LETTERS.map((letter, idx) => (
                <div
                  key={letter}
                  className={`rounded-xl py-2 text-center font-display text-lg font-black text-white shadow ${
                    idx % 2 === 0
                      ? 'bg-gradient-to-b from-holly-500 to-holly-600'
                      : 'bg-gradient-to-b from-emerald-600 to-emerald-800'
                  }`}
                >
                  {letter}
                </div>
              ))}
            </div>

            {/* Squares */}
            <div className="grid grid-cols-5 gap-1.5">
              {card.cells.map((cell) => {
                const isStamped = cell.is_free || marked.has(cell.index);
                const isWinnerCell = winningCellSet.has(cell.index);
                return (
                  <button
                    key={cell.index}
                    type="button"
                    onClick={() => toggleCell(cell.index, cell.is_free)}
                    className={`relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-xl border p-1 text-center transition active:scale-95 ${
                      isWinnerCell
                        ? 'border-gold-300 bg-gradient-to-br from-gold-400/40 to-holly-500/40 text-white shadow-lg shadow-gold-400/20'
                        : isStamped
                        ? 'border-emerald-400/70 bg-emerald-500/25 text-white'
                        : 'border-white/10 bg-pine-950/80 text-slate-200 hover:border-gold-400/40'
                    }`}
                  >
                    {isStamped && !cell.is_free && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
                        <Star className="h-12 w-12 fill-gold-400 text-gold-300" />
                      </div>
                    )}

                    {cell.is_free ? (
                      <>
                        <Sparkles className="mb-0.5 h-5 w-5 text-gold-300" />
                        <span className="text-[10px] font-black leading-tight text-gold-200 sm:text-xs">
                          FREE SPACE
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="mb-0.5 opacity-75">
                          {cell.media_type === 'movie' ? (
                            <Film className="h-3 w-3 text-purple-300" />
                          ) : (
                            <Music className="h-3 w-3 text-emerald-300" />
                          )}
                        </span>
                        <span className="relative z-10 line-clamp-3 text-[10px] font-bold leading-tight sm:text-xs">
                          {cell.title}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
              <span>Stamped: {marked.size}/25</span>
              <span>Card saved automatically on this device</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
