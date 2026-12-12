import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Copy,
  Check,
  Film,
  Loader2,
  Music,
  Printer,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { BingoCard, GameSummary } from '../types';

interface BingoCardSheetProps {
  game: GameSummary;
  lanUrl?: string | null;
  onClose: () => void;
}

const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'];

function isLocalhostHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export const BingoCardSheet: React.FC<BingoCardSheetProps> = ({
  game,
  lanUrl,
  onClose,
}) => {
  const [count, setCount] = useState(4);
  const [gridSize, setGridSize] = useState<4 | 5>(5);
  const [poolMode, setPoolMode] = useState<'auto' | 'all_games'>('auto');
  const [cards, setCards] = useState<BingoCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [resolvedLanUrl, setResolvedLanUrl] = useState<string | null>(lanUrl ?? null);

  useEffect(() => {
    if (lanUrl) {
      setResolvedLanUrl(lanUrl);
      return;
    }
    api
      .getHealth()
      .then((h) => {
        if (h.lan_url) setResolvedLanUrl(h.lan_url);
      })
      .catch(() => {});
  }, [lanUrl]);

  const baseShareOrigin =
    isLocalhostHost(window.location.hostname) && resolvedLanUrl
      ? resolvedLanUrl
      : window.location.origin;
  const mobilePlayUrl = `${baseShareOrigin}/play/${game.id}`;

  const fetchCards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.generateCards(game.id, {
        count,
        gridSize,
        poolMode,
      });
      setCards(res.cards);
    } finally {
      setLoading(false);
    }
  }, [count, game.id, gridSize, poolMode]);

  useEffect(() => {
    void fetchCards();
  }, [fetchCards]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobilePlayUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-pine-950/95 backdrop-blur-md">
      {/* Control Header (Hidden during print) */}
      <div className="no-print sticky top-0 z-20 border-b border-gold-400/20 bg-pine-950/95 px-4 py-4 shadow-lg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-gold-300">
              Printable &amp; Mobile Bingo Cards
            </p>
            <h2 className="font-display text-2xl font-bold text-white">
              Round {game.round_number}: {game.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-xl border border-white/15 bg-pine-900 px-3 py-2 text-xs font-semibold text-white"
            >
              {[1, 2, 4, 6, 8, 12, 16, 24].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Card' : 'Cards'}
                </option>
              ))}
            </select>

            <select
              value={gridSize}
              onChange={(e) => setGridSize(Number(e.target.value) as 4 | 5)}
              className="rounded-xl border border-white/15 bg-pine-900 px-3 py-2 text-xs font-semibold text-white"
            >
              <option value={5}>5x5 Classic (+ FREE)</option>
              <option value={4}>4x4 Quick Round</option>
            </select>

            <select
              value={poolMode}
              onChange={(e) => setPoolMode(e.target.value as 'auto' | 'all_games')}
              className="rounded-xl border border-white/15 bg-pine-900 px-3 py-2 text-xs font-semibold text-white"
            >
              <option value="auto">Active Round + Holiday Bonus</option>
              <option value="all_games">All 5 Rounds Mega Mix</option>
            </select>

            <button
              onClick={fetchCards}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Shuffle New Set
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-4 py-2 text-xs font-bold text-pine-950 hover:bg-gold-300"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>

            <button
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile QR Share Banner (Hidden during print) */}
      <div className="no-print mx-auto max-w-6xl px-4 pt-6">
        <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-emerald-400/30 bg-gradient-to-r from-emerald-500/10 via-pine-900 to-gold-500/10 p-5 sm:flex-row">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-white p-2.5 shadow-lg">
              <QRCodeSVG value={mobilePlayUrl} size={88} level="M" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                <Smartphone className="h-3.5 w-3.5" />
                Paperless Mobile Bingo
              </span>
              <h3 className="mt-1 font-display text-lg font-bold text-white">
                Scan to Play on Any Phone
              </h3>
              <p className="mt-0.5 text-xs text-slate-300">
                Guests scan this QR code on your local Wi-Fi to get their own randomized,
                tappable 5x5 Bingo card with a unique Card Code!
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="rounded-lg bg-pine-950 px-2.5 py-1 text-xs text-gold-300">
                  {mobilePlayUrl}
                </code>
                <button
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/10"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <a
            href={mobilePlayUrl}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-xl border border-gold-400/40 bg-gold-400/15 px-4 py-2.5 text-xs font-bold text-gold-200 transition hover:bg-gold-400/25"
          >
            Preview Mobile Card →
          </a>
        </div>
      </div>

      {/* Printable Cards Grid */}
      <div className="mx-auto max-w-6xl px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-300">
            <Loader2 className="mr-2 h-6 w-6 animate-spin text-gold-400" />
            Generating randomized Holiday Bingo cards...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2 print:block">
            {cards.map((card, cardIndex) => (
              <div
                key={card.card_code}
                className={`print-card-break rounded-3xl border-2 border-gold-400/40 bg-white p-5 text-slate-900 shadow-2xl print:mb-6 print:rounded-2xl print:border-2 print:border-slate-800 print:shadow-none ${
                  (cardIndex + 1) % 1 === 0 ? 'print:break-inside-avoid' : ''
                }`}
              >
                {/* Card Header */}
                <div className="mb-3 flex items-center justify-between border-b-2 border-red-700/20 pb-2.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-red-700">
                      Holiday Song &amp; Movie Bingo • Round {card.round_number}
                    </p>
                    <h3 className="font-display text-lg font-extrabold text-slate-900">
                      {card.game_title}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                      {card.card_code}
                    </span>
                  </div>
                </div>

                {/* B-I-N-G-O Header Row */}
                <div
                  className={`mb-1.5 grid gap-1.5 ${
                    card.grid_size === 5 ? 'grid-cols-5' : 'grid-cols-4'
                  }`}
                >
                  {BINGO_LETTERS.slice(0, card.grid_size).map((letter, idx) => (
                    <div
                      key={letter}
                      className={`rounded-lg py-1.5 text-center font-display text-lg font-black tracking-widest text-white ${
                        idx % 2 === 0 ? 'bg-red-700' : 'bg-emerald-800'
                      }`}
                    >
                      {letter}
                    </div>
                  ))}
                </div>

                {/* Bingo Grid */}
                <div
                  className={`grid gap-1.5 ${
                    card.grid_size === 5 ? 'grid-cols-5' : 'grid-cols-4'
                  }`}
                >
                  {card.cells.map((cell) => (
                    <div
                      key={cell.index}
                      className={`flex min-h-[82px] flex-col items-center justify-center rounded-xl border p-1.5 text-center ${
                        cell.is_free
                          ? 'border-amber-500 bg-gradient-to-br from-amber-100 to-red-100'
                          : 'border-slate-300 bg-slate-50/70'
                      }`}
                    >
                      {cell.is_free ? (
                        <>
                          <Sparkles className="mb-1 h-5 w-5 text-red-700" />
                          <span className="text-xs font-black tracking-wide text-red-800">
                            FREE SPACE
                          </span>
                          <span className="text-[9px] font-semibold text-amber-800">
                            Merry Christmas!
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="mb-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                            {cell.media_type === 'movie' ? (
                              <Film className="h-2.5 w-2.5 text-purple-700" />
                            ) : (
                              <Music className="h-2.5 w-2.5 text-emerald-700" />
                            )}
                            {cell.media_type}
                          </span>
                          <span className="line-clamp-2 text-[11px] font-bold leading-tight text-slate-900">
                            {cell.title}
                          </span>
                          <span className="mt-0.5 line-clamp-1 text-[9px] text-slate-600">
                            {cell.artist_or_character}
                          </span>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                {/* Footer */}
                <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-500">
                  <span>Mark 5 in a row (horizontal, vertical, or diagonal) to win!</span>
                  <span className="font-mono font-semibold text-slate-700">
                    ID: {card.card_code}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
