import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Maximize2, RotateCcw, Sparkles, Tv, X } from 'lucide-react';
import { api } from '../api';
import type { GameSummary, SessionState } from '../types';
import {
  ChristmasLightsGarland,
  HollySprig,
  SnowfallOverlay,
  SnowyPineBackdrop,
} from './ChristmasDecor';
import { ClipPlayer, type ClipPlayerHandle } from './ClipPlayer';

function broadcastSync() {
  if ('BroadcastChannel' in window) {
    try {
      const ch = new BroadcastChannel('holiday-bingo-sync');
      ch.postMessage({ type: 'refresh', ts: Date.now() });
      ch.close();
    } catch {
      // ignore
    }
  }
}

export const BigScreenView: React.FC = () => {
  const [session, setSession] = useState<SessionState | null>(null);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [lanUrl, setLanUrl] = useState<string | null>(null);
  const [drawingNext, setDrawingNext] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const playerHandleRef = useRef<ClipPlayerHandle | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const data = await api.getSession();
      setSession(data);
    } catch {
      // retry next poll
    }
  }, []);

  const loadGames = useCallback(async () => {
    try {
      const list = await api.listGames();
      setGames(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        if (h.lan_url) setLanUrl(h.lan_url);
      })
      .catch(() => {});
    void loadGames();
  }, [loadGames]);

  useEffect(() => {
    void loadSession();
    const timer = window.setInterval(() => {
      void loadSession();
    }, 1200);

    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel('holiday-bingo-sync');
      channel.onmessage = () => {
        void loadSession();
        void loadGames();
      };
    }

    return () => {
      window.clearInterval(timer);
      channel?.close();
    };
  }, [loadGames, loadSession]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const activeGame = session?.active_game ?? null;
  const activeGameId = activeGame?.id ?? session?.active_game_id ?? games[0]?.id ?? null;

  const handleNextRandom = useCallback(async () => {
    if (activeGameId === null || drawingNext) return;
    setDrawingNext(true);
    try {
      const updated = await api.nextRandomClip(activeGameId, true, false);
      setSession(updated);
      setNotice(null);
      void loadGames();
      broadcastSync();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'All clips in this round have been called. Switch rounds or reset to play again.'
      );
    } finally {
      setDrawingNext(false);
    }
  }, [activeGameId, drawingNext, loadGames]);

  const handleToggleReveal = useCallback(async () => {
    if (!session) return;
    try {
      const updated = await api.updateSession({
        is_revealed: !session.is_revealed,
      });
      setSession(updated);
      broadcastSync();
    } catch {
      // ignore
    }
  }, [session]);

  const handleToggleMystery = useCallback(async () => {
    if (!session) return;
    try {
      const updated = await api.updateSession({
        mystery_mode: !session.mystery_mode,
      });
      setSession(updated);
      broadcastSync();
    } catch {
      // ignore
    }
  }, [session]);

  const handlePlaybackChange = useCallback(
    async (state: 'idle' | 'playing' | 'paused') => {
      try {
        // Keep trigger_playback false so this screen does not re-trigger its own playback_nonce
        const updated = await api.updateSession({
          playback_state: state,
          trigger_playback: false,
        });
        setSession(updated);
        broadcastSync();
      } catch {
        // non-blocking
      }
    },
    []
  );

  const handleSelectGame = useCallback(
    async (gameId: number) => {
      try {
        const updated = await api.updateSession({
          active_game_id: gameId,
          clear_current_clip: true,
          is_revealed: false,
          playback_state: 'idle',
        });
        setSession(updated);
        setNotice(null);
        void loadGames();
        broadcastSync();
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Could not switch round.');
      }
    },
    [loadGames]
  );

  const handleResetRound = useCallback(async () => {
    if (activeGameId === null) return;
    if (!window.confirm('Reset all called squares in this round so you can play again?')) {
      return;
    }
    try {
      await api.resetGame(activeGameId);
      const updated = await api.updateSession({
        active_game_id: activeGameId,
        clear_current_clip: true,
        is_revealed: false,
        playback_state: 'idle',
      });
      setSession(updated);
      setNotice('Round reset! Click "Next / Shuffle" to draw the first clip.');
      void loadGames();
      broadcastSync();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reset round.');
    }
  }, [activeGameId, loadGames]);

  // Keyboard shortcuts directly on Big-Screen View
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' || e.key.toLowerCase() === 'r') {
        e.preventDefault();
        void handleToggleReveal();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        playerHandleRef.current?.togglePlay();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleNextRandom();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        void handleToggleMystery();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextRandom, handleToggleMystery, handleToggleReveal]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  const shareOrigin = isLocal && lanUrl ? lanUrl : window.location.origin;
  const playUrl = activeGame
    ? `${shareOrigin}/play/${activeGame.id}`
    : `${shareOrigin}/play/1`;

  const recentCalled = (session?.called_clips ?? []).slice(-6).reverse();
  const roundComplete =
    Boolean(activeGame) &&
    activeGame!.total_clips > 0 &&
    activeGame!.called_clips >= activeGame!.total_clips;

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-x-hidden pb-6">
      <SnowfallOverlay />
      <SnowyPineBackdrop />
      <ChristmasLightsGarland />

      <div className="relative z-10 flex flex-1 flex-col justify-between px-4 pt-2 md:px-8 md:pt-3">
        {/* Top Festive Show Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-gold-300/40 bg-gradient-to-br from-holly-500 via-holly-600 to-emerald-800 shadow-lg shadow-holly-500/35">
              <Sparkles className="h-6 w-6 text-gold-200" />
              <HollySprig className="absolute -right-2 -top-2 h-6 w-6 drop-shadow" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-300">
                Holiday Song &amp; Movie Bingo
              </p>
              <h1 className="font-display text-2xl font-bold text-white md:text-3xl">
                {activeGame
                  ? `Round ${activeGame.round_number}: ${activeGame.title}`
                  : 'Big-Screen Presentation View'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {games.length > 0 && activeGameId !== null && (
              <select
                value={activeGameId}
                onChange={(e) => void handleSelectGame(Number(e.target.value))}
                aria-label="Select Bingo Round"
                className="rounded-xl border border-white/15 bg-pine-900/90 px-3 py-2.5 text-xs font-semibold text-white focus:border-gold-400 focus:outline-none"
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    Round {g.round_number}: {g.title} ({g.called_clips}/{g.total_clips})
                  </option>
                ))}
              </select>
            )}

            {activeGame && (
              <div className="rounded-2xl border border-gold-400/30 bg-pine-900/90 px-4 py-2 text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Squares Called
                </p>
                <p className="font-mono text-xl font-bold text-gold-300">
                  {activeGame.called_clips} / {activeGame.total_clips}
                </p>
              </div>
            )}

            {roundComplete && (
              <button
                onClick={() => void handleResetRound()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/40 bg-gold-400/15 px-3 py-2.5 text-xs font-semibold text-gold-200 hover:bg-gold-400/25"
                title="Reset called squares for this round"
              >
                <RotateCcw className="h-4 w-4" />
                Reset Round
              </button>
            )}

            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <Maximize2 className="h-4 w-4" />
              Fullscreen
            </button>

            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              Host Dashboard
            </a>
          </div>
        </header>

        {/* Optional Status Notice */}
        {notice && (
          <div className="mx-auto mt-3 flex w-full max-w-6xl items-center justify-between gap-3 rounded-2xl border border-gold-400/40 bg-pine-900/95 px-4 py-2.5 text-sm text-gold-200 shadow-lg">
            <span>{notice}</span>
            <button
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-white"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Center Stage Player */}
        <main className="mx-auto my-5 w-full max-w-6xl flex-1">
          <ClipPlayer
            clip={session?.current_clip ?? null}
            roundLabel={activeGame ? `ROUND ${activeGame.round_number}` : undefined}
            isRevealed={session?.is_revealed ?? false}
            mysteryMode={session?.mystery_mode ?? true}
            bigScreen
            showControls
            nextLoading={drawingNext}
            externalPlayNonce={session?.playback_nonce}
            externalPlaybackState={session?.playback_state}
            onToggleReveal={handleToggleReveal}
            onToggleMystery={handleToggleMystery}
            onNextRandom={handleNextRandom}
            onPlaybackChange={handlePlaybackChange}
            playerHandleRef={playerHandleRef}
          />
        </main>

        {/* Bottom Recently Called Ticker + Mobile QR Join */}
        <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-pine-900/80 px-4 py-3 backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-gold-300">
              <Tv className="h-3.5 w-3.5" />
              Recently Called in Round {activeGame?.round_number ?? 1}
            </div>
            {recentCalled.length === 0 ? (
              <p className="text-xs text-slate-400">
                Click <span className="font-semibold text-gold-300">Next / Shuffle</span> (or press{' '}
                <kbd className="rounded bg-white/10 px-1 py-0.5 font-mono text-gold-300">N</kbd>) to
                draw the first clip!
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {recentCalled.map((clip) => (
                  <span
                    key={clip.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-100"
                  >
                    <span className="font-mono text-gold-300">#{clip.called_order}</span>
                    <span>
                      {clip.id === session?.current_clip_id && !session?.is_revealed
                        ? 'Mystery Clip Playing...'
                        : clip.title}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-pine-950/80 px-3 py-2">
            <div className="rounded-lg bg-white p-1.5">
              <QRCodeSVG value={playUrl} size={56} level="L" />
            </div>
            <div className="text-left">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gold-300">
                Play on Phone (Wi-Fi)
              </p>
              <p className="text-xs font-semibold text-white">Scan for Bingo Card</p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-400">{playUrl}</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
