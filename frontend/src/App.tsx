import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid3X3,
  Keyboard,
  Loader2,
  Snowflake,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { api, ApiError } from './api';
import type { ClipItem, GameDetail, GameSummary, HealthStatus, SessionState } from './types';
import { BigScreenView } from './components/BigScreenView';
import { BingoCardSheet } from './components/BingoCardSheet';
import {
  ChristmasLightsGarland,
  HollySprig,
  SnowfallOverlay,
  SnowyPineBackdrop,
} from './components/ChristmasDecor';
import { ClipPlayer, type ClipPlayerHandle } from './components/ClipPlayer';
import { HostBoard } from './components/HostBoard';
import { MobilePlayerView } from './components/MobilePlayerView';
import { SearchModal } from './components/SearchModal';

interface ToastNotice {
  type: 'info' | 'success' | 'error';
  message: string;
}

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

export default function App() {
  const pathname = window.location.pathname;

  // Dedicated mobile player route: /play/:gameId
  const playMatch = pathname.match(/^\/play\/(\d+)\/?$/);
  if (playMatch) {
    return <MobilePlayerView gameId={Number(playMatch[1])} />;
  }

  // Dedicated big-screen presentation route: /big-screen
  if (pathname === '/big-screen' || pathname === '/big-screen/') {
    return <BigScreenView />;
  }

  return <HostDashboard />;
}

const HostDashboard: React.FC = () => {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [activeGame, setActiveGame] = useState<GameDetail | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [loading, setLoading] = useState(true);

  const [searchClip, setSearchClip] = useState<ClipItem | null>(null);
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [autoResolving, setAutoResolving] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const playerHandleRef = useRef<ClipPlayerHandle | null>(null);

  const notify = useCallback((type: ToastNotice['type'], message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const refreshAll = useCallback(async (preferredGameId?: number) => {
    try {
      const [h, gList, sess] = await Promise.all([
        api.getHealth(),
        api.listGames(),
        api.getSession(),
      ]);
      setHealth(h);
      setGames(gList);
      setSession(sess);

      const targetGameId =
        preferredGameId ?? sess.active_game_id ?? gList[0]?.id ?? null;
      if (targetGameId !== null) {
        const detail = await api.getGame(targetGameId);
        setActiveGame(detail);
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Failed to load Holiday Bingo state.'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const activeClip: ClipItem | null = useMemo(() => {
    if (session?.current_clip) return session.current_clip;
    if (activeGame?.clips?.length) return activeGame.clips[0];
    return null;
  }, [activeGame, session]);

  const handleSelectGame = useCallback(
    async (gameId: number) => {
      try {
        const detail = await api.getGame(gameId);
        setActiveGame(detail);
        const firstClip =
          detail.clips.find((c) => !c.is_called) ?? detail.clips[0] ?? null;
        const updatedSession = await api.updateSession({
          active_game_id: gameId,
          current_clip_id: firstClip?.id,
          is_revealed: false,
          playback_state: 'idle',
        });
        setSession(updatedSession);
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Could not switch round');
      }
    },
    [notify]
  );

  const handleSelectClip = useCallback(
    async (clip: ClipItem, markCalled = true) => {
      try {
        let updatedSession: SessionState;
        if (markCalled) {
          updatedSession = await api.callClip(clip.game_id, clip.id, false);
        } else {
          updatedSession = await api.updateSession({
            active_game_id: clip.game_id,
            current_clip_id: clip.id,
            is_revealed: false,
            playback_state: 'idle',
          });
        }
        setSession(updatedSession);
        const [gList, detail] = await Promise.all([
          api.listGames(),
          api.getGame(clip.game_id),
        ]);
        setGames(gList);
        setActiveGame(detail);
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Could not load clip');
      }
    },
    [notify]
  );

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

  const handleNextRandom = useCallback(async () => {
    if (!activeGame) return;
    try {
      const updatedSession = await api.nextRandomClip(activeGame.id, true, false);
      setSession(updatedSession);
      const [gList, detail] = await Promise.all([
        api.listGames(),
        api.getGame(activeGame.id),
      ]);
      setGames(gList);
      setActiveGame(detail);
      broadcastSync();
    } catch (err) {
      notify(
        'info',
        err instanceof Error ? err.message : 'All clips in this round have been called.'
      );
    }
  }, [activeGame, notify]);

  const handleToggleCalled = useCallback(
    async (clip: ClipItem) => {
      try {
        await api.updateClip(clip.id, { is_called: !clip.is_called });
        const [gList, detail, sess] = await Promise.all([
          api.listGames(),
          api.getGame(clip.game_id),
          api.getSession(),
        ]);
        setGames(gList);
        setActiveGame(detail);
        setSession(sess);
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to update clip status');
      }
    },
    [notify]
  );

  const handleMarkCalled = useCallback(
    async (clip: ClipItem) => {
      if (clip.is_called) return;
      await handleToggleCalled(clip);
    },
    [handleToggleCalled]
  );

  const handleUpdateTiming = useCallback(
    async (clipId: number, startSeconds: number, durationSeconds: number) => {
      try {
        await api.updateClip(clipId, {
          start_seconds: startSeconds,
          duration_seconds: durationSeconds,
        });
        if (activeGame) {
          const [detail, sess] = await Promise.all([
            api.getGame(activeGame.id),
            api.getSession(),
          ]);
          setActiveGame(detail);
          setSession(sess);
        }
        notify('success', `Saved clip window (${startSeconds}s for ${durationSeconds}s).`);
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to update clip window');
      }
    },
    [activeGame, notify]
  );

  const handlePlaybackChange = useCallback(
    async (state: 'idle' | 'playing' | 'paused', trigger = false) => {
      try {
        const updated = await api.updateSession({
          playback_state: state,
          trigger_playback: trigger,
        });
        setSession(updated);
        broadcastSync();
      } catch {
        // non-blocking
      }
    },
    []
  );

  const handleResetRound = useCallback(
    async (gameId: number) => {
      try {
        const detail = await api.resetGame(gameId);
        setActiveGame(detail);
        const [gList, sess] = await Promise.all([api.listGames(), api.getSession()]);
        setGames(gList);
        setSession(sess);
        notify('success', `Reset Round ${detail.round_number} called board.`);
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to reset round');
      }
    },
    [notify]
  );

  const handleAutoResolve = useCallback(
    async (gameId: number) => {
      setAutoResolving(true);
      try {
        const res = await api.autoResolveGame(gameId, false);
        await refreshAll(gameId);
        broadcastSync();
        notify(
          res.resolved_count > 0 ? 'success' : 'info',
          `Auto-Resolve finished: ${res.resolved_count} linked, ${res.skipped_count} already linked, ${res.failed_count} failed.`
        );
      } catch (err) {
        if (err instanceof ApiError) {
          notify('error', err.message);
        } else {
          notify('error', 'Auto-resolve failed.');
        }
      } finally {
        setAutoResolving(false);
      }
    },
    [notify, refreshAll]
  );

  const handleAutoResolveITunes = useCallback(
    async (gameId: number) => {
      setAutoResolving(true);
      try {
        const res = await api.autoResolveGameITunes(gameId, false);
        await refreshAll(gameId);
        broadcastSync();
        notify(
          res.resolved_count > 0 ? 'success' : 'info',
          `Free iTunes Auto-Link finished: ${res.resolved_count} linked, ${res.skipped_count} already linked, ${res.failed_count} unmatched.`
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'iTunes auto-link failed.');
      } finally {
        setAutoResolving(false);
      }
    },
    [notify, refreshAll]
  );

  const handleDeleteClip = useCallback(
    async (clipId: number) => {
      if (!activeGame) return;
      try {
        await api.deleteClip(clipId);
        await refreshAll(activeGame.id);
        notify('info', 'Clip removed from round.');
        broadcastSync();
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to delete clip');
      }
    },
    [activeGame, notify, refreshAll]
  );

  // Global keyboard shortcuts (disabled inside inputs & modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchClip || showCardsModal) return;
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
  }, [
    handleNextRandom,
    handleToggleMystery,
    handleToggleReveal,
    searchClip,
    showCardsModal,
  ]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="h-9 w-9 animate-spin text-gold-400" />
        <p className="font-display text-lg text-gold-200">
          Warming up the sleigh bells...
        </p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen pb-20">
      {/* Lush Layered Falling Snow & Snowy Evergreen Horizon */}
      {snowEnabled && <SnowfallOverlay />}
      <SnowyPineBackdrop />

      {/* Top Navigation Header with Twinkling Christmas Lights Garland */}
      <header className="no-print sticky top-0 z-30 border-b border-gold-400/25 bg-[#061814]/90 shadow-lg shadow-black/40 backdrop-blur-lg">
        <ChristmasLightsGarland />
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pb-3.5 pt-1 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-gold-300/40 bg-gradient-to-br from-holly-500 via-holly-600 to-emerald-800 shadow-lg shadow-holly-600/35">
              <Sparkles className="h-5 w-5 text-gold-200" />
              <HollySprig className="absolute -right-2 -top-2 h-6 w-6 drop-shadow" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                Holiday Song &amp; Movie Bingo
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span>5-Game Host Studio</span>
                <span>•</span>
                <span className="text-pink-300">Apple iTunes: Free &amp; Ready</span>
                <span>•</span>
                <span
                  className={
                    health?.youtube_configured ? 'text-emerald-300' : 'text-amber-300'
                  }
                >
                  YouTube API: {health?.youtube_configured ? 'Connected' : 'Manual Mode'}
                </span>
                {health?.lan_url && (
                  <>
                    <span>•</span>
                    <a
                      href={health.lan_url}
                      className="font-mono text-emerald-300 underline decoration-emerald-400/40 underline-offset-2 hover:text-emerald-200"
                      title="Wi-Fi LAN address for phones and other devices on your network"
                    >
                      Wi-Fi: {health.lan_url}
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSnowEnabled((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                snowEnabled
                  ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
              title="Toggle festive snowfall"
            >
              <Snowflake className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Snow</span>
            </button>

            <button
              onClick={() => setShowShortcuts((s) => !s)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              title="Keyboard shortcuts"
            >
              <Keyboard className="h-3.5 w-3.5 text-gold-300" />
              <span className="hidden md:inline">Shortcuts</span>
            </button>

            {activeGame && (
              <button
                onClick={() => setShowCardsModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Grid3X3 className="h-4 w-4" />
                Bingo Cards &amp; QR
              </button>
            )}

            <a
              href="/big-screen"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-500 px-3.5 py-2 text-xs font-bold text-pine-950 shadow-md shadow-gold-500/20 transition hover:brightness-110"
            >
              <Tv className="h-4 w-4" />
              Big-Screen View
            </a>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-md animate-reveal">
          <div
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-md ${
              toast.type === 'error'
                ? 'border-holly-500/50 bg-pine-950/95 text-holly-200'
                : toast.type === 'success'
                ? 'border-emerald-400/50 bg-pine-950/95 text-emerald-200'
                : 'border-gold-400/40 bg-pine-950/95 text-gold-200'
            }`}
          >
            <span className="flex-1">{toast.message}</span>
            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Shortcuts Help Strip */}
      {showShortcuts && (
        <div className="no-print mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-400/25 bg-pine-900/90 px-4 py-3 text-xs text-slate-200">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-gold-300">
                  Space
                </kbd>{' '}
                or{' '}
                <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-gold-300">
                  R
                </kbd>{' '}
                Reveal / Hide Answer
              </span>
              <span>
                <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-gold-300">
                  P
                </kbd>{' '}
                Play / Pause Clip
              </span>
              <span>
                <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-gold-300">
                  N
                </kbd>{' '}
                Next Random Clip
              </span>
              <span>
                <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-gold-300">
                  M
                </kbd>{' '}
                Toggle Mystery Shield
              </span>
            </div>
            <button
              onClick={() => setShowShortcuts(false)}
              className="text-slate-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {/* Stage Player */}
        <ClipPlayer
          clip={activeClip}
          roundLabel={
            activeGame
              ? `ROUND ${activeGame.round_number} • ${activeGame.title.toUpperCase()}`
              : undefined
          }
          isRevealed={session?.is_revealed ?? false}
          mysteryMode={session?.mystery_mode ?? true}
          onToggleReveal={handleToggleReveal}
          onToggleMystery={handleToggleMystery}
          onNextRandom={handleNextRandom}
          onOpenSearch={(c) => setSearchClip(c)}
          onUpdateClipTiming={handleUpdateTiming}
          onMarkCalled={handleMarkCalled}
          onPlaybackChange={handlePlaybackChange}
          playerHandleRef={playerHandleRef}
        />

        {/* 5-Game Selector + Queue + Called Board */}
        <HostBoard
          games={games}
          activeGame={activeGame}
          currentClipId={activeClip?.id ?? null}
          onSelectGame={handleSelectGame}
          onSelectClip={handleSelectClip}
          onToggleCalled={handleToggleCalled}
          onOpenSearch={(c) => setSearchClip(c)}
          onResetRound={handleResetRound}
          onAutoResolve={handleAutoResolve}
          onAutoResolveITunes={handleAutoResolveITunes}
          autoResolving={autoResolving}
          onClipAdded={() => activeGame && void refreshAll(activeGame.id)}
          onDeleteClip={handleDeleteClip}
        />
      </main>

      {/* Live YouTube / Spotify / Local Search & Trimmer Modal */}
      <SearchModal
        clip={searchClip}
        onClose={() => setSearchClip(null)}
        onClipUpdated={async (updated) => {
          await refreshAll(updated.game_id);
          notify('success', `Linked "${updated.title}" (${updated.media_source}).`);
          broadcastSync();
        }}
      />

      {/* Printable & QR Mobile Bingo Card Sheet */}
      {showCardsModal && activeGame && (
        <BingoCardSheet
          game={activeGame}
          lanUrl={health?.lan_url}
          onClose={() => setShowCardsModal(false)}
        />
      )}
    </div>
  );
};
