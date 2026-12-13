import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Disc3,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shield,
  ShieldOff,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ClipItem } from '../types';
import { CardSnowCap, HollySprig } from './ChristmasDecor';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayerInstance;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number; endSeconds?: number }) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number; endSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getPlayerState?: () => number;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  setVolume: (vol: number) => Promise<void>;
  addListener: (event: string, cb: (payload: Record<string, unknown>) => void) => void;
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };
    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

let spotifySdkPromise: Promise<void> | null = null;
function loadSpotifySdk(): Promise<void> {
  if (window.Spotify?.Player) return Promise.resolve();
  if (spotifySdkPromise) return spotifySdkPromise;

  spotifySdkPromise = new Promise((resolve) => {
    const prev = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (prev) prev();
      resolve();
    };
    const existing = document.querySelector(
      'script[src="https://sdk.scdn.co/spotify-player.js"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return spotifySdkPromise;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function isVideoFilename(path?: string | null): boolean {
  if (!path) return false;
  const lower = path.toLowerCase().split('?')[0];
  return lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.m4v');
}

function extractSpotifyTrackId(uri?: string | null): string | null {
  if (!uri) return null;
  const parts = uri.split(':');
  return parts.length === 3 ? parts[2] : null;
}

export interface ClipPlayerHandle {
  togglePlay: () => void;
  replay: () => void;
  pause: () => void;
}

interface ClipPlayerProps {
  clip: ClipItem | null;
  roundLabel?: string;
  isRevealed: boolean;
  mysteryMode: boolean;
  bigScreen?: boolean;
  showControls?: boolean;
  nextLoading?: boolean;
  externalPlayNonce?: number;
  externalPlaybackState?: 'idle' | 'playing' | 'paused';
  onToggleReveal?: () => void;
  onToggleMystery?: () => void;
  onNextRandom?: () => void;
  onOpenSearch?: (clip: ClipItem) => void;
  onUpdateClipTiming?: (clipId: number, startSeconds: number, durationSeconds: number) => Promise<void>;
  onMarkCalled?: (clip: ClipItem) => void;
  onPlaybackChange?: (state: 'idle' | 'playing' | 'paused', trigger?: boolean) => void;
  playerHandleRef?: React.MutableRefObject<ClipPlayerHandle | null>;
}

const FADE_DURATION_SECONDS = 2.0;

export const ClipPlayer: React.FC<ClipPlayerProps> = ({
  clip,
  roundLabel,
  isRevealed,
  mysteryMode,
  bigScreen = false,
  showControls,
  nextLoading = false,
  externalPlayNonce,
  externalPlaybackState,
  onToggleReveal,
  onToggleMystery,
  onNextRandom,
  onOpenSearch,
  onUpdateClipTiming,
  onMarkCalled,
  onPlaybackChange,
  playerHandleRef,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [ytReady, setYtReady] = useState(false);
  const [showTrimmer, setShowTrimmer] = useState(false);
  const [trimStart, setTrimStart] = useState(30);
  const [trimDuration, setTrimDuration] = useState(38);
  const [showSpotifyTokenBox, setShowSpotifyTokenBox] = useState(false);
  const [spotifyToken, setSpotifyToken] = useState(
    () => localStorage.getItem('holiday_bingo_spotify_token') || ''
  );
  const [spotifyDeviceId, setSpotifyDeviceId] = useState<string | null>(null);

  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const spotifyPlayerRef = useRef<SpotifyPlayerInstance | null>(null);

  const rafRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const startedWallRef = useRef<number | null>(null);
  const elapsedOffsetRef = useRef<number>(0);
  const isPlayingRef = useRef(false);
  const isMutedRef = useRef(false);
  const lastNonceRef = useRef<number | undefined>(externalPlayNonce);
  const latestClipRef = useRef<ClipItem | null>(clip);
  const completedStopAtRef = useRef<number>(0);
  const mediaStartOffsetRef = useRef<number>(0);
  const startTimerRef = useRef<((clipRef: ClipItem, resumeFromElapsed: number) => void) | null>(
    null
  );
  const stopAllEnginesRef = useRef<((resetProgress?: boolean) => void) | null>(null);
  const onPlaybackChangeRef = useRef(onPlaybackChange);

  latestClipRef.current = clip;
  onPlaybackChangeRef.current = onPlaybackChange;

  const duration = clip?.duration_seconds ?? 38;
  const startSeconds = clip?.start_seconds ?? 30;
  const remaining = Math.max(0, duration - elapsed);
  const progress = duration > 0 ? Math.min(1, elapsed / duration) : 0;

  const isLocalVideo = clip?.media_source === 'local' && isVideoFilename(clip.local_file_path);
  const isItunesVideo = clip?.media_source === 'itunes' && isVideoFilename(clip.itunes_preview_url);
  const hasNativeVideo = isLocalVideo || isItunesVideo;
  const showSpoilerShield = mysteryMode && !isRevealed;

  useEffect(() => {
    isMutedRef.current = isMuted;
    if (ytPlayerRef.current) {
      if (isMuted) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    }
    if (htmlAudioRef.current) htmlAudioRef.current.muted = isMuted;
    if (htmlVideoRef.current) htmlVideoRef.current.muted = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (clip) {
      setTrimStart(clip.start_seconds);
      setTrimDuration(clip.duration_seconds);
    }
  }, [clip?.id, clip?.start_seconds, clip?.duration_seconds]);

  const stopTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    startedWallRef.current = null;
  }, []);

  const stopAllEngines = useCallback(
    (resetProgress = false) => {
      stopTimer();
      isPlayingRef.current = false;
      setIsPlaying(false);

      try {
        ytPlayerRef.current?.pauseVideo();
        ytPlayerRef.current?.setVolume(100);
      } catch {
        // Ignore player teardown race
      }
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.volume = 1;
      }
      if (htmlVideoRef.current) {
        htmlVideoRef.current.pause();
        htmlVideoRef.current.volume = 1;
      }
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.pause().catch(() => {});
        spotifyPlayerRef.current.setVolume(1).catch(() => {});
      }

      if (resetProgress) {
        elapsedOffsetRef.current = 0;
        setElapsed(0);
      }
    },
    [stopTimer]
  );

  // Initialize / update YouTube IFrame player when clip uses YouTube
  useEffect(() => {
    if (!clip || clip.media_source !== 'youtube' || !clip.youtube_video_id) {
      return;
    }

    let cancelled = false;
    setStatusMessage(null);

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !window.YT?.Player || !ytMountRef.current) return;

      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.cueVideoById({
            videoId: clip.youtube_video_id!,
            startSeconds: clip.start_seconds,
            endSeconds: clip.start_seconds + clip.duration_seconds,
          });
          setYtReady(true);
          return;
        } catch {
          try {
            ytPlayerRef.current.destroy();
          } catch {
            // ignore
          }
          ytPlayerRef.current = null;
        }
      }

      ytMountRef.current.innerHTML = '';
      const playerNode = document.createElement('div');
      ytMountRef.current.appendChild(playerNode);

      ytPlayerRef.current = new window.YT.Player(playerNode, {
        videoId: clip.youtube_video_id!,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          start: clip.start_seconds,
          end: clip.start_seconds + clip.duration_seconds,
        },
        events: {
          onReady: () => {
            if (!cancelled) setYtReady(true);
          },
          onStateChange: (evt) => {
            if (cancelled) return;
            const activeClip = latestClipRef.current;
            if (!activeClip || activeClip.media_source !== 'youtube') return;

            const states = window.YT?.PlayerState;
            if (!states) return;

            if (evt.data === states.PLAYING) {
              // Suppress any buffering race resume right after auto-stop
              if (performance.now() - completedStopAtRef.current < 1500) {
                try {
                  evt.target.pauseVideo();
                } catch {
                  // ignore
                }
                return;
              }

              let ytPos = activeClip.start_seconds;
              try {
                ytPos = evt.target.getCurrentTime();
              } catch {
                // fallback
              }

              const endAt = activeClip.start_seconds + activeClip.duration_seconds;
              if (ytPos >= endAt - 0.05) {
                completedStopAtRef.current = performance.now();
                setElapsed(activeClip.duration_seconds);
                stopAllEnginesRef.current?.(false);
                onPlaybackChangeRef.current?.('paused', false);
                return;
              }

              // If user clicked Play directly inside the YouTube iframe, sync countdown & auto-stop
              if (!isPlayingRef.current) {
                const ytElapsed =
                  ytPos >= activeClip.start_seconds ? ytPos - activeClip.start_seconds : 0;
                isPlayingRef.current = true;
                setIsPlaying(true);
                startTimerRef.current?.(activeClip, ytElapsed);
                onPlaybackChangeRef.current?.('playing', false);
              }
            } else if (evt.data === states.PAUSED) {
              if (isPlayingRef.current) {
                stopTimer();
                isPlayingRef.current = false;
                setIsPlaying(false);
                onPlaybackChangeRef.current?.('paused', false);
              }
            } else if (evt.data === states.ENDED) {
              completedStopAtRef.current = performance.now();
              setElapsed(activeClip.duration_seconds);
              stopAllEnginesRef.current?.(false);
              onPlaybackChangeRef.current?.('paused', false);
            }
          },
          onError: (evt) => {
            if (cancelled) return;
            const code = evt.data;
            if (code === 101 || code === 150) {
              setStatusMessage(
                'This YouTube video disables embedding. Click "Swap Media" to pick another embeddable video.'
              );
            } else {
              setStatusMessage(
                `YouTube player error (code ${code}). Try swapping media in Search.`
              );
            }
            stopAllEngines(false);
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [clip?.id, clip?.media_source, clip?.youtube_video_id, clip?.start_seconds, clip?.duration_seconds, stopAllEngines, stopTimer]);

  // Destroy YouTube player on unmount or when leaving YouTube source
  useEffect(() => {
    if (clip?.media_source !== 'youtube' && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.destroy();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      setYtReady(false);
    }
  }, [clip?.media_source]);

  useEffect(() => {
    return () => {
      stopAllEngines(true);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
        spotifyPlayerRef.current = null;
      }
    };
  }, [stopAllEngines]);

  // Reset playback state when active clip changes
  useEffect(() => {
    completedStopAtRef.current = 0;
    stopAllEngines(true);
    setStatusMessage(null);
  }, [clip?.id, stopAllEngines]);

  // Connect optional Spotify Web Playback SDK when token is configured
  useEffect(() => {
    if (!spotifyToken.trim()) {
      setSpotifyDeviceId(null);
      return;
    }
    let cancelled = false;
    loadSpotifySdk().then(() => {
      if (cancelled || !window.Spotify?.Player) return;
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
      }
      const sp = new window.Spotify.Player({
        name: 'Holiday Bingo Web Player',
        getOAuthToken: (cb) => cb(spotifyToken.trim()),
        volume: 1.0,
      });
      sp.addListener('ready', (payload) => {
        if (!cancelled && typeof payload.device_id === 'string') {
          setSpotifyDeviceId(payload.device_id);
        }
      });
      sp.addListener('authentication_error', () => {
        if (!cancelled) {
          setSpotifyDeviceId(null);
          setStatusMessage('Spotify Premium token expired or invalid. Falling back to 30s preview.');
        }
      });
      sp.connect().catch(() => {});
      spotifyPlayerRef.current = sp;
    });
    return () => {
      cancelled = true;
    };
  }, [spotifyToken]);

  const startPrecisionTimer = useCallback(
    (clipRef: ClipItem, resumeFromElapsed: number) => {
      stopTimer();
      const targetDuration = clipRef.duration_seconds;
      const baseStart = clipRef.start_seconds;
      elapsedOffsetRef.current = resumeFromElapsed;
      startedWallRef.current = performance.now();

      const updateStep = (): boolean => {
        if (!isPlayingRef.current || startedWallRef.current === null) return false;

        let currentElapsed =
          elapsedOffsetRef.current + (performance.now() - startedWallRef.current) / 1000;

        // Sync with authoritative media clock when available
        if (clipRef.media_source === 'youtube' && ytPlayerRef.current) {
          try {
            const ytState = ytPlayerRef.current.getPlayerState?.();
            const ytPos = ytPlayerRef.current.getCurrentTime();
            if (ytState === window.YT?.PlayerState.ENDED) {
              currentElapsed = targetDuration;
            } else if (ytPos >= baseStart + targetDuration) {
              currentElapsed = targetDuration;
            } else if (ytPos >= baseStart) {
              currentElapsed = ytPos - baseStart;
            }
          } catch {
            // fallback to wall timer
          }
        } else if (clipRef.media_source === 'local' || clipRef.media_source === 'itunes') {
          const mediaUrl =
            clipRef.media_source === 'local'
              ? clipRef.local_file_path
              : clipRef.itunes_preview_url;
          const mediaEl = isVideoFilename(mediaUrl)
            ? htmlVideoRef.current
            : htmlAudioRef.current;
          if (mediaEl && !Number.isNaN(mediaEl.currentTime)) {
            const refStart =
              clipRef.media_source === 'itunes' ? mediaStartOffsetRef.current : baseStart;
            currentElapsed = Math.max(0, mediaEl.currentTime - refStart);
            if (mediaEl.ended) {
              currentElapsed = targetDuration;
            }
          }
        } else if (
          clipRef.media_source === 'spotify' &&
          !spotifyDeviceId &&
          clipRef.spotify_preview_url &&
          htmlAudioRef.current
        ) {
          currentElapsed = htmlAudioRef.current.currentTime;
        }

        const clampedElapsed = Math.min(targetDuration, Math.max(0, currentElapsed));
        setElapsed(clampedElapsed);

        const secsLeft = targetDuration - clampedElapsed;

        // Smooth 2-second fade-out before stopping
        if (secsLeft <= FADE_DURATION_SECONDS && secsLeft > 0) {
          const fadeRatio = Math.max(0, Math.min(1, secsLeft / FADE_DURATION_SECONDS));
          if (!isMutedRef.current) {
            if (clipRef.media_source === 'youtube' && ytPlayerRef.current) {
              try {
                ytPlayerRef.current.setVolume(Math.round(fadeRatio * 100));
              } catch {
                // ignore
              }
            } else if (clipRef.media_source === 'local' || clipRef.media_source === 'itunes') {
              const mediaUrl =
                clipRef.media_source === 'local'
                  ? clipRef.local_file_path
                  : clipRef.itunes_preview_url;
              const mediaEl = isVideoFilename(mediaUrl)
                ? htmlVideoRef.current
                : htmlAudioRef.current;
              if (mediaEl) mediaEl.volume = fadeRatio;
            } else if (clipRef.media_source === 'spotify') {
              if (spotifyDeviceId && spotifyPlayerRef.current) {
                spotifyPlayerRef.current.setVolume(fadeRatio).catch(() => {});
              } else if (htmlAudioRef.current) {
                htmlAudioRef.current.volume = fadeRatio;
              }
            }
          }
        }

        if (clampedElapsed >= targetDuration) {
          completedStopAtRef.current = performance.now();
          setElapsed(targetDuration);
          stopAllEngines(false);
          onPlaybackChange?.('paused', false);
          return false;
        }

        return true;
      };

      const tick = () => {
        if (updateStep()) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
      // Backup interval ensures auto-pause fires on time even if rAF is throttled
      intervalRef.current = window.setInterval(() => {
        updateStep();
      }, 200);
    },
    [onPlaybackChange, spotifyDeviceId, stopAllEngines, stopTimer]
  );

  startTimerRef.current = startPrecisionTimer;
  stopAllEnginesRef.current = stopAllEngines;

  const playClip = useCallback(
    async (fromBeginning = false) => {
      if (!clip) return;
      setStatusMessage(null);

      const resumeElapsed =
        fromBeginning || elapsed >= clip.duration_seconds - 0.25 ? 0 : elapsed;
      const seekTarget = clip.start_seconds + resumeElapsed;

      completedStopAtRef.current = 0;
      isPlayingRef.current = true;
      setIsPlaying(true);

      if (clip.media_source === 'youtube' && clip.youtube_video_id) {
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.setVolume(100);
            if (isMutedRef.current) ytPlayerRef.current.mute();
            else ytPlayerRef.current.unMute();

            if (resumeElapsed === 0) {
              ytPlayerRef.current.loadVideoById({
                videoId: clip.youtube_video_id,
                startSeconds: clip.start_seconds,
                endSeconds: clip.start_seconds + clip.duration_seconds,
              });
            } else {
              ytPlayerRef.current.seekTo(seekTarget, true);
              ytPlayerRef.current.playVideo();
            }
          } catch {
            setStatusMessage('YouTube player is still initializing—click Play again in a second.');
          }
        }
        startPrecisionTimer(clip, resumeElapsed);
        onPlaybackChange?.('playing', fromBeginning);
        return;
      }

      if (clip.media_source === 'spotify') {
        if (spotifyDeviceId && spotifyToken.trim() && clip.spotify_track_uri) {
          try {
            const resp = await fetch(
              `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(
                spotifyDeviceId
              )}`,
              {
                method: 'PUT',
                headers: {
                  Authorization: `Bearer ${spotifyToken.trim()}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  uris: [clip.spotify_track_uri],
                  position_ms: Math.round(seekTarget * 1000),
                }),
              }
            );
            if (!resp.ok) {
              throw new Error(`Spotify SDK play error ${resp.status}`);
            }
            await spotifyPlayerRef.current?.setVolume(1.0);
            startPrecisionTimer(clip, resumeElapsed);
            onPlaybackChange?.('playing', fromBeginning);
            return;
          } catch {
            setStatusMessage(
              'Spotify Premium playback failed; trying 30s preview fallback.'
            );
          }
        }

        if (clip.spotify_preview_url && htmlAudioRef.current) {
          try {
            htmlAudioRef.current.volume = 1;
            htmlAudioRef.current.currentTime = resumeElapsed;
            await htmlAudioRef.current.play();
            startPrecisionTimer(clip, resumeElapsed);
            onPlaybackChange?.('playing', fromBeginning);
            return;
          } catch {
            setStatusMessage('Browser blocked autoplay—click Play again to start audio.');
            stopAllEngines(false);
            return;
          }
        }

        // Spotify embed fallback — still run countdown timer for host!
        setStatusMessage(
          'No 30s preview available for this track. Press Play inside the Spotify card or connect a Spotify Premium token.'
        );
        startPrecisionTimer(clip, resumeElapsed);
        onPlaybackChange?.('playing', fromBeginning);
        return;
      }

      if (clip.media_source === 'itunes' && clip.itunes_preview_url) {
        const mediaEl = isVideoFilename(clip.itunes_preview_url)
          ? htmlVideoRef.current
          : htmlAudioRef.current;
        if (mediaEl) {
          try {
            mediaEl.volume = 1;
            const maxStart =
              Number.isFinite(mediaEl.duration) && mediaEl.duration > 0
                ? Math.min(seekTarget, Math.max(0, mediaEl.duration - 2))
                : seekTarget;
            mediaStartOffsetRef.current = maxStart - resumeElapsed;
            mediaEl.currentTime = maxStart;
            await mediaEl.play();
            startPrecisionTimer(clip, resumeElapsed);
            onPlaybackChange?.('playing', fromBeginning);
            return;
          } catch {
            setStatusMessage('Browser blocked autoplay—click Play Clip again to start audio.');
            stopAllEngines(false);
            return;
          }
        }
      }

      if (clip.media_source === 'local' && clip.local_file_path) {
        const mediaEl = isVideoFilename(clip.local_file_path)
          ? htmlVideoRef.current
          : htmlAudioRef.current;
        if (mediaEl) {
          try {
            mediaEl.volume = 1;
            mediaEl.currentTime = seekTarget;
            await mediaEl.play();
            startPrecisionTimer(clip, resumeElapsed);
            onPlaybackChange?.('playing', fromBeginning);
            return;
          } catch {
            setStatusMessage('Unable to play local file. Verify it exists in /app/media.');
            stopAllEngines(false);
            return;
          }
        }
      }

      // Unlinked clip: run silent Mystery Countdown timer so host can still run Bingo with external speakers
      startPrecisionTimer(clip, resumeElapsed);
      onPlaybackChange?.('playing', fromBeginning);
    },
    [clip, elapsed, onPlaybackChange, spotifyDeviceId, spotifyToken, startPrecisionTimer, stopAllEngines]
  );

  const pauseClip = useCallback(() => {
    stopAllEngines(false);
    onPlaybackChange?.('paused', false);
  }, [onPlaybackChange, stopAllEngines]);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      pauseClip();
    } else {
      void playClip(false);
    }
  }, [pauseClip, playClip]);

  const replayClip = useCallback(() => {
    void playClip(true);
  }, [playClip]);

  // Expose imperative handle for keyboard shortcuts
  useEffect(() => {
    if (playerHandleRef) {
      playerHandleRef.current = {
        togglePlay,
        replay: replayClip,
        pause: pauseClip,
      };
    }
  }, [pauseClip, playerHandleRef, replayClip, togglePlay]);

  // Sync with Big-Screen external playback commands
  useEffect(() => {
    if (externalPlayNonce === undefined || externalPlayNonce === lastNonceRef.current) {
      return;
    }
    lastNonceRef.current = externalPlayNonce;
    if (externalPlaybackState === 'playing') {
      void playClip(true);
    } else if (externalPlaybackState === 'paused') {
      pauseClip();
    }
  }, [externalPlayNonce, externalPlaybackState, pauseClip, playClip]);

  const eqBars = useMemo(
    () => [
      { delay: '0ms', height: '55%' },
      { delay: '140ms', height: '90%' },
      { delay: '280ms', height: '72%' },
      { delay: '90ms', height: '100%' },
      { delay: '340ms', height: '64%' },
      { delay: '190ms', height: '86%' },
      { delay: '40ms', height: '50%' },
      { delay: '240ms', height: '94%' },
      { delay: '120ms', height: '68%' },
    ],
    []
  );

  // SVG countdown ring math
  const ringSize = bigScreen ? 176 : 132;
  const strokeWidth = bigScreen ? 9 : 7;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const handleSaveTiming = async () => {
    if (!clip || !onUpdateClipTiming) return;
    const clampedDuration = Math.max(15, Math.min(60, trimDuration));
    const clampedStart = Math.max(0, trimStart);
    await onUpdateClipTiming(clip.id, clampedStart, clampedDuration);
    setShowTrimmer(false);
  };

  const handleSaveSpotifyToken = () => {
    localStorage.setItem('holiday_bingo_spotify_token', spotifyToken.trim());
    setShowSpotifyTokenBox(false);
  };

  if (!clip) {
    return (
      <div className="rounded-2xl border border-gold-400/20 bg-pine-900/80 p-10 text-center backdrop-blur-md">
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-gold-400" />
        <h3 className="font-display text-2xl font-bold text-white">
          Ready to Host Holiday Bingo!
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-300">
          Pick any square from the round queue or hit{' '}
          <span className="font-semibold text-gold-300">Next Random Clip (N)</span> to start
          the show.
        </p>
        {onNextRandom && (
          <button
            onClick={onNextRandom}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-holly-500 to-holly-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-holly-600/30 transition hover:brightness-110"
          >
            <Shuffle className="h-4 w-4" />
            Draw First Mystery Clip
          </button>
        )}
      </div>
    );
  }

  const spotifyTrackId = extractSpotifyTrackId(clip.spotify_track_uri);

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-gold-400/35 bg-gradient-to-b from-[#0b231d]/95 via-[#081c1a]/92 to-[#061316]/95 shadow-2xl shadow-black/60 backdrop-blur-md ${
        bigScreen ? 'p-6 md:p-8' : 'p-4 md:p-6'
      }`}
    >
      {/* Candy-cane festive top ribbon & subtle snow cap */}
      <div className="candy-cane-strip absolute inset-x-0 top-0 h-1.5 opacity-90" />
      <CardSnowCap />
      <HollySprig className="pointer-events-none absolute -right-1 top-3 h-9 w-9 opacity-80 drop-shadow-md" />

      {/* Top Status Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {roundLabel && (
            <span className="rounded-full border border-gold-400/30 bg-gold-400/10 px-3 py-1 text-xs font-semibold tracking-wide text-gold-300">
              {roundLabel}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              clip.media_type === 'movie'
                ? 'border border-purple-400/30 bg-purple-500/15 text-purple-200'
                : 'border border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {clip.media_type === 'movie' ? (
              <Film className="h-3.5 w-3.5" />
            ) : (
              <Music className="h-3.5 w-3.5" />
            )}
            {clip.media_type === 'movie' ? 'Holiday Movie Clip' : 'Holiday Song'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              clip.media_source === 'youtube'
                ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                : clip.media_source === 'spotify'
                ? 'bg-green-500/15 text-green-300 border border-green-500/30'
                : clip.media_source === 'itunes'
                ? 'bg-pink-500/15 text-pink-200 border border-pink-400/35'
                : clip.media_source === 'local'
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
            }`}
          >
            {clip.media_source === 'youtube'
              ? 'YouTube'
              : clip.media_source === 'spotify'
              ? spotifyDeviceId
                ? 'Spotify SDK'
                : 'Spotify'
              : clip.media_source === 'itunes'
              ? 'Apple iTunes'
              : clip.media_source === 'local'
              ? 'Local Media'
              : 'Not Linked Yet'}
          </span>

          {clip.is_called && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gold-400/20 px-2.5 py-1 text-xs font-semibold text-gold-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Called #{clip.called_order ?? '•'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300">
          <span className="rounded-lg bg-pine-800/80 px-2.5 py-1 font-mono text-gold-300">
            {formatClock(startSeconds)} → {formatClock(startSeconds + duration)} ({duration}s)
          </span>
          {!bigScreen && onOpenSearch && (
            <button
              onClick={() => onOpenSearch(clip)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-gold-400/50 hover:bg-white/10"
              title="Search YouTube / Spotify or choose local file"
            >
              <Search className="h-3.5 w-3.5 text-gold-300" />
              Swap Media
            </button>
          )}
          {!bigScreen && onUpdateClipTiming && (
            <button
              onClick={() => setShowTrimmer((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                showTrimmer
                  ? 'border-gold-400 bg-gold-400/20 text-gold-200'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
              title="Adjust clip start time & duration"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Trim
            </button>
          )}
        </div>
      </div>

      {/* Inline Clip Window Trimmer (Host Only) */}
      {!bigScreen && showTrimmer && (
        <div className="mb-4 flex flex-wrap items-end gap-4 rounded-2xl border border-gold-400/25 bg-pine-950/90 p-3.5">
          <div className="flex-1 min-w-[140px]">
            <label className="block text-xs font-medium text-slate-300">
              Start Offset: <span className="font-mono text-gold-300">{formatClock(trimStart)} ({trimStart}s)</span>
            </label>
            <input
              type="range"
              min={0}
              max={240}
              value={trimStart}
              onChange={(e) => setTrimStart(Number(e.target.value))}
              className="mt-1.5 w-full accent-gold-400"
            />
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="block text-xs font-medium text-slate-300">
              Clip Duration: <span className="font-mono text-gold-300">{trimDuration}s</span>
            </label>
            <input
              type="range"
              min={30}
              max={45}
              value={Math.min(45, Math.max(30, trimDuration))}
              onChange={(e) => setTrimDuration(Number(e.target.value))}
              className="mt-1.5 w-full accent-holly-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveTiming}
              className="rounded-lg bg-gold-400 px-3.5 py-2 text-xs font-bold text-pine-950 transition hover:bg-gold-300"
            >
              Save Window
            </button>
            {clip.media_source === 'spotify' && (
              <button
                onClick={() => setShowSpotifyTokenBox((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-green-400/30 bg-green-500/10 px-2.5 py-2 text-xs font-medium text-green-300 hover:bg-green-500/20"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Spotify SDK Token
              </button>
            )}
          </div>
        </div>
      )}

      {!bigScreen && showSpotifyTokenBox && (
        <div className="mb-4 rounded-2xl border border-green-500/30 bg-pine-950/90 p-3.5">
          <p className="text-xs text-slate-300">
            Optional: Paste a Spotify Premium Web Playback OAuth token to play full Spotify
            tracks from <code className="text-green-300">start_seconds</code> with auto-fade.
            Leave blank to use 30s preview fallback.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              type="password"
              value={spotifyToken}
              onChange={(e) => setSpotifyToken(e.target.value)}
              placeholder="BQD... Spotify Premium OAuth Access Token"
              className="flex-1 rounded-lg border border-white/15 bg-pine-900 px-3 py-1.5 text-xs text-white focus:border-green-400 focus:outline-none"
            />
            <button
              onClick={handleSaveSpotifyToken}
              className="rounded-lg bg-green-500 px-3 py-1.5 text-xs font-semibold text-pine-950 hover:bg-green-400"
            >
              Connect SDK
            </button>
          </div>
        </div>
      )}

      {/* MAIN MEDIA STAGE */}
      <div
        className={`relative w-full overflow-hidden rounded-2xl border border-white/10 bg-pine-950 ${
          bigScreen ? 'aspect-[16/8.5] min-h-[380px]' : 'aspect-video min-h-[270px]'
        }`}
      >
        {/* Underlying Media Engines */}
        {clip.media_source === 'youtube' && clip.youtube_video_id && (
          <div
            ref={ytMountRef}
            className={
              showSpoilerShield
                ? 'pointer-events-none absolute left-0 top-0 h-1 w-1 overflow-hidden opacity-0'
                : 'absolute inset-0 h-full w-full'
            }
            aria-hidden={showSpoilerShield}
          />
        )}

        {clip.media_source === 'local' && clip.local_file_path && isLocalVideo && (
          <video
            ref={htmlVideoRef}
            src={clip.local_file_path}
            className="absolute inset-0 h-full w-full bg-black object-contain"
            playsInline
            onEnded={() => {
              setElapsed(duration);
              stopAllEngines(false);
              onPlaybackChange?.('paused', false);
            }}
          />
        )}

        {clip.media_source === 'itunes' && clip.itunes_preview_url && isItunesVideo && (
          <video
            ref={htmlVideoRef}
            src={clip.itunes_preview_url}
            className="absolute inset-0 h-full w-full bg-black object-contain"
            playsInline
            onEnded={() => {
              setElapsed(duration);
              stopAllEngines(false);
              onPlaybackChange?.('paused', false);
            }}
          />
        )}

        {clip.media_source === 'itunes' && clip.itunes_preview_url && !isItunesVideo && (
          <audio
            ref={htmlAudioRef}
            src={clip.itunes_preview_url}
            preload="auto"
            onEnded={() => {
              setElapsed(duration);
              stopAllEngines(false);
              onPlaybackChange?.('paused', false);
            }}
          />
        )}

        {clip.media_source === 'local' && clip.local_file_path && !isLocalVideo && (
          <audio
            ref={htmlAudioRef}
            src={clip.local_file_path}
            preload="auto"
            onEnded={() => {
              setElapsed(duration);
              stopAllEngines(false);
              onPlaybackChange?.('paused', false);
            }}
          />
        )}

        {clip.media_source === 'spotify' && clip.spotify_preview_url && (
          <audio
            ref={htmlAudioRef}
            src={clip.spotify_preview_url}
            preload="auto"
            onEnded={() => {
              setElapsed(duration);
              stopAllEngines(false);
              onPlaybackChange?.('paused', false);
            }}
          />
        )}

        {/* Revealed View for Audio-Only Sources (iTunes Audio / Spotify / Local Audio / Unlinked) */}
        {!showSpoilerShield &&
          !(clip.media_source === 'youtube' && clip.youtube_video_id) &&
          !hasNativeVideo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-pine-900 via-pine-950 to-holly-600/20 p-6 text-center">
              {clip.media_source === 'spotify' &&
              !clip.spotify_preview_url &&
              !spotifyDeviceId &&
              spotifyTrackId ? (
                <iframe
                  title="Spotify Embed"
                  src={`https://open.spotify.com/embed/track/${spotifyTrackId}?utm_source=generator&theme=0`}
                  width="100%"
                  height="152"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  className="max-w-lg rounded-xl border-0 shadow-xl"
                />
              ) : (
                <>
                  {clip.itunes_artwork_url || clip.spotify_album_art ? (
                    <img
                      src={(clip.itunes_artwork_url || clip.spotify_album_art)!}
                      alt={clip.title}
                      className="mb-4 h-40 w-40 rounded-2xl border-2 border-gold-400/60 object-cover shadow-2xl"
                    />
                  ) : (
                    <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-full border-2 border-gold-400/40 bg-gold-400/15">
                      {clip.media_type === 'movie' ? (
                        <Film className="h-12 w-12 text-gold-300" />
                      ) : (
                        <Disc3
                          className={`h-12 w-12 text-gold-300 ${
                            isPlaying ? 'animate-spin-slow' : ''
                          }`}
                        />
                      )}
                    </div>
                  )}
                  <p className="text-xs uppercase tracking-[0.25em] text-gold-300">
                    Answer Revealed
                  </p>
                </>
              )}
            </div>
          )}

        {/* SPOILER SHIELD (MYSTERY MODE OVERLAY) */}
        {showSpoilerShield && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-br from-[#071f18] via-[#0c1d24] to-[#280d17] p-6 text-center">
            {/* Ambient festive crimson, evergreen & gold glows */}
            <div className="pointer-events-none absolute -top-24 left-1/4 h-64 w-64 rounded-full bg-holly-500/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 right-1/4 h-64 w-64 rounded-full bg-gold-400/20 blur-3xl" />
            <div className="pointer-events-none absolute left-8 top-8 h-40 w-40 rounded-full bg-emerald-500/15 blur-3xl" />

            {/* Twinkling starlight & frosty corner accents inside Mystery Stage */}
            <span className="star-twinkle pointer-events-none absolute left-8 top-6 text-lg text-gold-300/80">✦</span>
            <span className="star-twinkle pointer-events-none absolute right-10 top-8 text-base text-sky-200/75" style={{ animationDelay: '0.9s' }}>❄</span>
            <span className="star-twinkle pointer-events-none absolute bottom-10 left-12 text-base text-sky-200/75" style={{ animationDelay: '1.6s' }}>❅</span>
            <span className="star-twinkle pointer-events-none absolute bottom-8 right-12 text-lg text-gold-300/80" style={{ animationDelay: '0.4s' }}>✦</span>
            <HollySprig className="pointer-events-none absolute left-4 top-4 h-8 w-8 opacity-85" />
            <HollySprig className="pointer-events-none absolute right-4 top-4 h-8 w-8 -scale-x-100 opacity-85" />

            <div className="relative z-10 flex flex-col items-center">
              {/* Golden Ornament Cap above Countdown Ring */}
              <div className="mb-[-6px] flex flex-col items-center">
                <div className="h-3 w-3 rounded-full border-2 border-gold-300/90" />
                <div className="h-2.5 w-8 rounded-t-md border border-gold-300/60 bg-gradient-to-r from-gold-600 via-gold-300 to-gold-600 shadow" />
              </div>

              {/* Countdown Ring styled as a Glowing Christmas Ornament */}
              <div className="relative flex items-center justify-center rounded-full bg-gradient-to-br from-holly-600/25 via-pine-950/60 to-emerald-900/35 p-1 shadow-[0_0_32px_rgba(217,56,72,0.28)]">
                <svg
                  width={ringSize}
                  height={ringSize}
                  className="-rotate-90 drop-shadow-[0_0_16px_rgba(247,202,79,0.38)]"
                >
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.1)"
                    strokeWidth={strokeWidth}
                  />
                  <circle
                    cx={ringSize / 2}
                    cy={ringSize / 2}
                    r={radius}
                    fill="none"
                    stroke={remaining <= 5 ? '#ef5b67' : '#f7ca4f'}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-100 ease-linear"
                  />
                </svg>

                {/* Center Spinning Vinyl or Cinema Reel */}
                <div className="absolute flex flex-col items-center justify-center">
                  <div
                    className={`flex items-center justify-center rounded-full border-2 border-gold-400/50 bg-pine-900/90 shadow-inner ${
                      bigScreen ? 'h-28 w-28' : 'h-20 w-20'
                    }`}
                  >
                    {clip.media_type === 'movie' ? (
                      <Film
                        className={`${
                          bigScreen ? 'h-12 w-12' : 'h-9 w-9'
                        } text-gold-300 ${isPlaying ? 'animate-spin-reel' : ''}`}
                      />
                    ) : (
                      <Disc3
                        className={`${
                          bigScreen ? 'h-14 w-14' : 'h-10 w-10'
                        } text-gold-300 ${isPlaying ? 'animate-spin-slow' : ''}`}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Countdown Readout */}
              <div className="mt-4 flex items-center gap-3">
                <span
                  className={`font-mono font-bold tracking-wider ${
                    bigScreen ? 'text-4xl' : 'text-2xl'
                  } ${remaining <= 5 && isPlaying ? 'text-holly-400' : 'text-gold-300'}`}
                >
                  {formatClock(Math.ceil(remaining))}
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-slate-300">
                  {isPlaying
                    ? remaining <= 2
                      ? 'Fading Out...'
                      : 'Now Playing'
                    : elapsed >= duration - 0.1
                    ? 'Clip Complete'
                    : 'Mystery Mode'}
                </span>
              </div>

              {/* Animated Festive Audio Equalizer */}
              <div className="mt-4 flex h-10 items-end gap-1.5">
                {eqBars.map((bar, idx) => (
                  <span
                    key={idx}
                    style={{
                      height: bar.height,
                      animationDelay: bar.delay,
                    }}
                    className={`w-2 rounded-full bg-gradient-to-t from-holly-500 via-gold-400 to-emerald-300 ${
                      isPlaying ? 'eq-bar' : 'eq-bar-paused opacity-45'
                    }`}
                  />
                ))}
              </div>

              <p
                className={`mt-3 font-display font-semibold text-white/90 ${
                  bigScreen ? 'text-2xl' : 'text-base'
                }`}
              >
                {clip.media_type === 'movie'
                  ? 'Name That Holiday Movie Scene!'
                  : 'Name That Holiday Song!'}
              </p>

              {/* Host-only gentle whisper if clip isn't linked yet */}
              {!bigScreen && clip.media_source === 'unlinked' && onOpenSearch && (
                <button
                  onClick={() => onOpenSearch(clip)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-gold-400/40 bg-gold-400/15 px-4 py-2 text-xs font-semibold text-gold-200 transition hover:bg-gold-400/25"
                >
                  <Search className="h-3.5 w-3.5" />
                  Link YouTube, Spotify, or Local Clip to Play Audio
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating Countdown Pill when Revealed & Playing */}
        {!showSpoilerShield && (
          <div className="pointer-events-none absolute right-3 top-3 z-20 flex items-center gap-2 rounded-full border border-gold-400/40 bg-pine-950/85 px-3 py-1 font-mono text-xs font-semibold text-gold-300 backdrop-blur">
            <span>{formatClock(Math.ceil(remaining))} left</span>
          </div>
        )}
      </div>

      {/* Warning / Status Banner */}
      {statusMessage && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          {statusMessage}
        </div>
      )}

      {/* REVEALED ANSWER CARD */}
      {isRevealed ? (
        <div className="animate-reveal relative mt-4 overflow-hidden rounded-2xl border-2 border-gold-400/55 bg-gradient-to-r from-holly-600/35 via-[#102d24]/95 to-gold-500/25 p-4 shadow-lg shadow-holly-600/20 md:p-5">
          <HollySprig className="pointer-events-none absolute right-3 top-2 h-8 w-8 opacity-85" />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">
                {clip.media_type === 'movie' ? 'Movie Revealed' : 'Song Revealed'} • {clip.year}
              </p>
              <h2
                className={`mt-1 font-display font-bold text-white ${
                  bigScreen ? 'text-4xl md:text-5xl' : 'text-2xl md:text-3xl'
                }`}
              >
                {clip.title}
              </h2>
              <p
                className={`mt-1 font-medium text-gold-200 ${
                  bigScreen ? 'text-xl md:text-2xl' : 'text-base'
                }`}
              >
                {clip.artist_or_character}
              </p>
              {clip.scene_hint && (
                <p className="mt-1.5 text-xs text-slate-300 md:text-sm">
                  {clip.scene_hint}
                </p>
              )}
            </div>

            {!bigScreen && onMarkCalled && !clip.is_called && (
              <button
                onClick={() => onMarkCalled(clip)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-pine-950 transition hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Called
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-pine-950/60 px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              {bigScreen ? 'Listen Carefully & Stamp Your Card!' : 'Host Cue (Hidden on Big Screen)'}
            </p>
            {!bigScreen ? (
              <p className="mt-0.5 text-sm text-slate-200">
                <span className="font-semibold text-white">{clip.title}</span>{' '}
                <span className="text-slate-400">— {clip.artist_or_character} ({clip.year})</span>
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-gold-200/90">
                Answer will appear when the host flips the Mystery Card.
              </p>
            )}
          </div>
          <span className="hidden rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-400 sm:inline-block">
            {bigScreen ? 'Mystery Active' : 'Press Space / R to Reveal'}
          </span>
        </div>
      )}

      {/* Progress Bar */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-100 ${
            remaining <= 5
              ? 'bg-gradient-to-r from-gold-400 to-holly-500'
              : 'bg-gradient-to-r from-emerald-400 via-gold-400 to-gold-300'
          }`}
          style={{ width: `${Math.min(100, progress * 100)}%` }}
        />
      </div>

      {/* Playback & Stage Controls */}
      {(showControls ?? !bigScreen) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={togglePlay}
              disabled={clip.media_source === 'youtube' && !ytReady && Boolean(clip.youtube_video_id)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-gold-400 to-gold-500 px-5 py-2.5 text-sm font-bold text-pine-950 shadow-lg shadow-gold-500/20 transition hover:brightness-110 disabled:opacity-60"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying ? 'Pause' : 'Play Clip'}
              <kbd className="ml-1 rounded bg-pine-950/20 px-1.5 py-0.5 font-mono text-[10px]">
                P
              </kbd>
            </button>

            <button
              onClick={replayClip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm font-medium text-slate-100 transition hover:bg-white/10"
              title="Restart clip from start_seconds"
            >
              <RotateCcw className="h-4 w-4" />
              Replay
            </button>

            <button
              onClick={() => setIsMuted((m) => !m)}
              className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 p-2.5 text-slate-200 transition hover:bg-white/10"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-holly-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onToggleMystery && (
              <button
                onClick={onToggleMystery}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                  mysteryMode
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Toggle Mystery Mode Spoiler Shield (M)"
              >
                {mysteryMode ? <Shield className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}
                {mysteryMode ? 'Shield ON' : 'Shield OFF'}
              </button>
            )}

            {onToggleReveal && (
              <button
                onClick={onToggleReveal}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                  isRevealed
                    ? 'border border-gold-400/40 bg-gold-400/20 text-gold-200 hover:bg-gold-400/30'
                    : 'bg-gradient-to-r from-holly-500 to-holly-600 text-white shadow-lg shadow-holly-600/30 hover:brightness-110'
                }`}
              >
                {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {isRevealed ? 'Hide Answer' : 'Reveal Answer'}
                <kbd className="ml-1 rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">
                  Space
                </kbd>
              </button>
            )}

            {onNextRandom && (
              <button
                onClick={onNextRandom}
                disabled={nextLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/45 bg-gradient-to-r from-gold-400/20 to-holly-500/20 px-4 py-2.5 text-sm font-bold text-gold-200 transition hover:from-gold-400/30 hover:to-holly-500/30 disabled:opacity-60"
                title="Shuffle and call the next random uncalled clip (N)"
              >
                <Shuffle className={`h-4 w-4 ${nextLoading ? 'animate-spin' : ''}`} />
                Next / Shuffle
                <kbd className="ml-1 rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">
                  N
                </kbd>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
