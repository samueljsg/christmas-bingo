import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Maximize2, Sparkles, Tv } from 'lucide-react';
import { api } from '../api';
import type { SessionState } from '../types';
import {
  ChristmasLightsGarland,
  HollySprig,
  SnowfallOverlay,
  SnowyPineBackdrop,
} from './ChristmasDecor';
import { ClipPlayer } from './ClipPlayer';

export const BigScreenView: React.FC = () => {
  const [session, setSession] = useState<SessionState | null>(null);
  const [lanUrl, setLanUrl] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    try {
      const data = await api.getSession();
      setSession(data);
    } catch {
      // retry next poll
    }
  }, []);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => {
        if (h.lan_url) setLanUrl(h.lan_url);
      })
      .catch(() => {});
  }, []);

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
      };
    }

    return () => {
      window.clearInterval(timer);
      channel?.close();
    };
  }, [loadSession]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const activeGame = session?.active_game;
  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  const shareOrigin = isLocal && lanUrl ? lanUrl : window.location.origin;
  const playUrl = activeGame
    ? `${shareOrigin}/play/${activeGame.id}`
    : `${shareOrigin}/play/1`;

  const recentCalled = (session?.called_clips ?? []).slice(-6).reverse();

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

        <div className="flex items-center gap-2.5">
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

      {/* Center Stage Player */}
      <main className="mx-auto my-5 w-full max-w-6xl flex-1">
        <ClipPlayer
          clip={session?.current_clip ?? null}
          roundLabel={activeGame ? `ROUND ${activeGame.round_number}` : undefined}
          isRevealed={session?.is_revealed ?? false}
          mysteryMode={session?.mystery_mode ?? true}
          bigScreen
          externalPlayNonce={session?.playback_nonce}
          externalPlaybackState={session?.playback_state}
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
              Waiting for the host to draw the first clip...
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
