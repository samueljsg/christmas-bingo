import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  FolderOpen,
  Link2,
  Loader2,
  Music,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type {
  ClipItem,
  ITunesSearchResult,
  LocalMediaFile,
  SpotifySearchResult,
  YouTubeSearchResult,
} from '../types';

interface SearchModalProps {
  clip: ClipItem | null;
  onClose: () => void;
  onClipUpdated: (updated: ClipItem) => void;
}

type TabKey = 'itunes' | 'youtube' | 'spotify' | 'local' | 'manual';

function extractYouTubeId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /^([A-Za-z0-9_-]{11})$/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return trimmed;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  clip,
  onClose,
  onClipUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('itunes');
  const [itunesMedia, setItunesMedia] = useState<'music' | 'movie'>('music');
  const [query, setQuery] = useState('');
  const [startSeconds, setStartSeconds] = useState(30);
  const [durationSeconds, setDurationSeconds] = useState(38);

  const [itunesResults, setItunesResults] = useState<ITunesSearchResult[]>([]);
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [spResults, setSpResults] = useState<SpotifySearchResult[]>([]);
  const [localFiles, setLocalFiles] = useState<LocalMediaFile[]>([]);
  const [localDir, setLocalDir] = useState('/app/media');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const [manualYoutube, setManualYoutube] = useState('');
  const [manualSpotifyUri, setManualSpotifyUri] = useState('');
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);

  useEffect(() => {
    if (!clip) return;
    const defaultQuery =
      clip.media_type === 'song'
        ? `${clip.title} ${clip.artist_or_character}`
        : clip.title.split('(')[0].trim();
    setQuery(activeTab === 'itunes' ? defaultQuery : clip.search_query);
    setItunesMedia(clip.media_type === 'movie' ? 'movie' : 'music');
    setStartSeconds(clip.start_seconds);
    setDurationSeconds(clip.duration_seconds);
    setManualYoutube(clip.youtube_video_id || '');
    setManualSpotifyUri(clip.spotify_track_uri || '');
    setItunesResults([]);
    setYtResults([]);
    setSpResults([]);
    setErrorMsg(null);
    setErrorHint(null);
    setPreviewVideoId(null);
  }, [clip]);

  useEffect(() => {
    if (activeTab === 'local') {
      setLoading(true);
      setErrorMsg(null);
      api
        .listLocalMedia()
        .then((res) => {
          setLocalFiles(res.files);
          setLocalDir(res.media_dir);
        })
        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to list local media'))
        .finally(() => setLoading(false));
    }
  }, [activeTab]);

  if (!clip) return null;

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setErrorHint(null);

    try {
      if (activeTab === 'itunes') {
        const res = await api.searchITunes(query.trim(), itunesMedia, 8);
        setItunesResults(res.results);
      } else if (activeTab === 'youtube') {
        const res = await api.searchYouTube(query.trim(), 8);
        setYtResults(res.results);
      } else if (activeTab === 'spotify') {
        const res = await api.searchSpotify(query.trim(), 8);
        setSpResults(res.results);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        const hint = (err.detail as { hint?: string })?.hint;
        if (hint) setErrorHint(hint);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Search failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const bindITunes = async (item: ITunesSearchResult) => {
    setSaving(true);
    try {
      const updated = await api.updateClip(clip.id, {
        media_source: 'itunes',
        itunes_track_id: item.track_id,
        itunes_preview_url: item.preview_url,
        itunes_track_name: `${item.name} — ${item.artist}`,
        itunes_artwork_url: item.artwork_url || null,
        start_seconds: item.is_video ? startSeconds : 0,
        duration_seconds: item.is_video ? durationSeconds : 30,
      });
      onClipUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save iTunes clip');
    } finally {
      setSaving(false);
    }
  };

  const bindYouTube = async (item: YouTubeSearchResult) => {
    setSaving(true);
    try {
      const updated = await api.updateClip(clip.id, {
        media_source: 'youtube',
        youtube_video_id: item.video_id,
        youtube_title: item.title,
        youtube_thumbnail: item.thumbnail,
        start_seconds: startSeconds,
        duration_seconds: durationSeconds,
        search_query: query.trim() || clip.search_query,
      });
      onClipUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save clip');
    } finally {
      setSaving(false);
    }
  };

  const bindSpotify = async (track: SpotifySearchResult) => {
    setSaving(true);
    try {
      const updated = await api.updateClip(clip.id, {
        media_source: 'spotify',
        spotify_track_uri: track.uri,
        spotify_preview_url: track.preview_url || null,
        spotify_track_name: `${track.name} — ${track.artists}`,
        spotify_album_art: track.album_art || null,
        start_seconds: startSeconds,
        duration_seconds: durationSeconds,
        search_query: query.trim() || clip.search_query,
      });
      onClipUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save track');
    } finally {
      setSaving(false);
    }
  };

  const bindLocal = async (file: LocalMediaFile) => {
    setSaving(true);
    try {
      const updated = await api.updateClip(clip.id, {
        media_source: 'local',
        local_file_path: file.url,
        start_seconds: startSeconds,
        duration_seconds: durationSeconds,
      });
      onClipUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to link local file');
    } finally {
      setSaving(false);
    }
  };

  const saveManualBinding = async (provider: 'youtube' | 'spotify') => {
    setSaving(true);
    setErrorMsg(null);
    try {
      if (provider === 'youtube') {
        const videoId = extractYouTubeId(manualYoutube);
        if (!videoId) {
          setErrorMsg('Please paste a valid YouTube URL or 11-character video ID.');
          setSaving(false);
          return;
        }
        const updated = await api.updateClip(clip.id, {
          media_source: 'youtube',
          youtube_video_id: videoId,
          youtube_title: clip.youtube_title || clip.title,
          youtube_thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          start_seconds: startSeconds,
          duration_seconds: durationSeconds,
        });
        onClipUpdated(updated);
        onClose();
      } else {
        const raw = manualSpotifyUri.trim();
        let uri = raw;
        const urlMatch = raw.match(/open\.spotify\.com\/track\/([A-Za-z0-9]+)/);
        if (urlMatch?.[1]) {
          uri = `spotify:track:${urlMatch[1]}`;
        }
        if (!uri.startsWith('spotify:track:')) {
          setErrorMsg('Paste a Spotify track URL or spotify:track:... URI.');
          setSaving(false);
          return;
        }
        const updated = await api.updateClip(clip.id, {
          media_source: 'spotify',
          spotify_track_uri: uri,
          spotify_track_name: clip.title,
          start_seconds: startSeconds,
          duration_seconds: durationSeconds,
        });
        onClipUpdated(updated);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save manual link');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-gold-400/30 bg-pine-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 bg-pine-950/70 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold-300">
              Media Search &amp; Clip Trimmer
            </p>
            <h3 className="mt-0.5 font-display text-xl font-bold text-white">
              {clip.title}{' '}
              <span className="font-sans text-sm font-normal text-slate-400">
                — {clip.artist_or_character} ({clip.year})
              </span>
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clip Window Controls */}
        <div className="border-b border-white/10 bg-pine-950/40 px-6 py-3.5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-gold-300" />
                  Start Offset
                </span>
                <span className="font-mono font-bold text-gold-300">
                  {formatSeconds(startSeconds)} ({startSeconds}s)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={240}
                value={startSeconds}
                onChange={(e) => setStartSeconds(Number(e.target.value))}
                className="mt-1.5 w-full accent-gold-400"
              />
              <div className="mt-1 flex gap-1.5">
                {[0, 15, 30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setStartSeconds(sec)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                      startSeconds === sec
                        ? 'bg-gold-400 text-pine-950 font-bold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {formatSeconds(sec)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">
                  Auto-Stop Duration (30–45s)
                </span>
                <span className="font-mono font-bold text-holly-400">
                  {durationSeconds}s (ends {formatSeconds(startSeconds + durationSeconds)})
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={45}
                value={Math.max(30, Math.min(45, durationSeconds))}
                onChange={(e) => setDurationSeconds(Number(e.target.value))}
                className="mt-1.5 w-full accent-holly-500"
              />
              <div className="mt-1 flex gap-1.5">
                {[30, 35, 38, 42, 45].map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDurationSeconds(dur)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                      durationSeconds === dur
                        ? 'bg-holly-500 text-white font-bold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {dur}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Provider Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-white/10 bg-pine-950/30 px-6 pt-3">
          {(
            [
              { id: 'itunes', label: 'Apple iTunes (Free)', icon: Music },
              { id: 'youtube', label: 'YouTube Search', icon: Video },
              { id: 'spotify', label: 'Spotify Search', icon: Music },
              { id: 'local', label: 'Local /app/media', icon: FolderOpen },
              { id: 'manual', label: 'Manual URL / ID', icon: Link2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setErrorMsg(null);
                  setErrorHint(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-t-xl px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'border-t border-x border-gold-400/30 bg-pine-900 text-gold-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {(activeTab === 'itunes' || activeTab === 'youtube' || activeTab === 'spotify') && (
            <form onSubmit={runSearch} className="mb-4 flex flex-wrap gap-2">
              {activeTab === 'itunes' && (
                <select
                  value={itunesMedia}
                  onChange={(e) => setItunesMedia(e.target.value as 'music' | 'movie')}
                  className="rounded-xl border border-white/15 bg-pine-950 px-3 py-2.5 text-xs font-semibold text-white"
                >
                  <option value="music">Songs (30s Audio)</option>
                  <option value="movie">Movies (Video Preview)</option>
                </select>
              )}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    activeTab === 'itunes'
                      ? 'Search Apple iTunes (no API key needed)...'
                      : activeTab === 'youtube'
                      ? 'Search YouTube for song or movie clip...'
                      : 'Search Spotify tracks...'
                  }
                  className="w-full rounded-xl border border-white/15 bg-pine-950 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-gold-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-5 py-2.5 text-sm font-bold text-pine-950 transition hover:bg-gold-300 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Search
              </button>
            </form>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-2xl border border-holly-500/40 bg-holly-500/10 p-4 text-sm text-holly-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-holly-400" />
                <div>
                  <p className="font-semibold text-white">{errorMsg}</p>
                  {errorHint && <p className="mt-1 text-xs text-slate-300">{errorHint}</p>}
                </div>
              </div>
            </div>
          )}

          {/* Apple iTunes Results (Free, Zero API Key) */}
          {activeTab === 'itunes' && (
            <div className="space-y-3">
              {itunesResults.length === 0 && !loading && !errorMsg && (
                <p className="py-8 text-center text-sm text-slate-400">
                  Click <span className="font-semibold text-gold-300">Search</span> to query the
                  free Apple iTunes Search API (no API key needed) for{' '}
                  <span className="italic text-slate-200">"{query}"</span>.
                </p>
              )}

              {itunesResults.map((item) => (
                <div
                  key={item.track_id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-pine-950/60 p-3 transition hover:border-pink-400/40 sm:flex-row sm:items-center"
                >
                  {item.artwork_url ? (
                    <img
                      src={item.artwork_url}
                      alt={item.name}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-pink-500/15">
                      <Music className="h-7 w-7 text-pink-300" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.name}</p>
                    <p className="truncate text-xs text-slate-300">
                      {item.artist}
                      {item.album ? ` • ${item.album}` : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="rounded bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold text-pink-200">
                        {item.is_video ? 'Video Preview' : '30s Audio Preview'}
                      </span>
                      {!item.is_video && (
                        <audio controls src={item.preview_url} className="h-7 max-w-[220px]" />
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => bindITunes(item)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-pink-400 px-3.5 py-2 text-xs font-bold text-pine-950 hover:bg-pink-300 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Select
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* YouTube Results */}
          {activeTab === 'youtube' && (
            <div className="space-y-3">
              {previewVideoId && (
                <div className="mb-4 overflow-hidden rounded-2xl border border-gold-400/30 bg-black">
                  <div className="flex items-center justify-between bg-pine-950 px-3 py-1.5 text-xs text-slate-300">
                    <span>Previewing at {formatSeconds(startSeconds)}</span>
                    <button
                      onClick={() => setPreviewVideoId(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      Close preview
                    </button>
                  </div>
                  <iframe
                    title="YouTube Preview"
                    src={`https://www.youtube.com/embed/${previewVideoId}?start=${startSeconds}&autoplay=1`}
                    className="aspect-video w-full border-0"
                    allow="autoplay; encrypted-media"
                    allowFullScreen
                  />
                </div>
              )}

              {ytResults.length === 0 && !loading && !errorMsg && (
                <p className="py-8 text-center text-sm text-slate-400">
                  Click <span className="font-semibold text-gold-300">Search</span> to query the
                  YouTube Data API v3 for embeddable videos matching{' '}
                  <span className="italic text-slate-200">"{query}"</span>.
                </p>
              )}

              {ytResults.map((item) => (
                <div
                  key={item.video_id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-pine-950/60 p-3 transition hover:border-gold-400/35 sm:flex-row sm:items-center"
                >
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="h-20 w-36 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{item.channel_title}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      ID: {item.video_id}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewVideoId(item.video_id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => bindYouTube(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-pine-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Select
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Spotify Results */}
          {activeTab === 'spotify' && (
            <div className="space-y-3">
              {spResults.length === 0 && !loading && !errorMsg && (
                <p className="py-8 text-center text-sm text-slate-400">
                  Click <span className="font-semibold text-gold-300">Search</span> to query the
                  Spotify Web API for holiday tracks.
                </p>
              )}

              {spResults.map((track) => (
                <div
                  key={track.track_id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-pine-950/60 p-3 transition hover:border-green-400/35 sm:flex-row sm:items-center"
                >
                  {track.album_art ? (
                    <img
                      src={track.album_art}
                      alt={track.name}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-green-500/15">
                      <Music className="h-7 w-7 text-green-300" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{track.name}</p>
                    <p className="truncate text-xs text-slate-300">
                      {track.artists} • <span className="text-slate-400">{track.album}</span>
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      {track.preview_url ? (
                        <span className="rounded bg-green-500/15 px-2 py-0.5 text-[10px] font-semibold text-green-300">
                          30s Preview Ready
                        </span>
                      ) : (
                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-slate-400">
                          Spotify SDK / Embed
                        </span>
                      )}
                      {track.preview_url && (
                        <audio controls src={track.preview_url} className="h-7 max-w-[200px]" />
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => bindSpotify(track)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-green-500 px-3.5 py-2 text-xs font-bold text-pine-950 hover:bg-green-400 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Select
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Local Media Tab */}
          {activeTab === 'local' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-sky-400/20 bg-sky-500/10 p-3 text-xs text-sky-200">
                Mounted media directory: <code className="font-mono text-white">{localDir}</code>.
                Drop <code>.mp3</code> or <code>.mp4</code> files into your host <code>./media</code>{' '}
                folder to use them completely offline!
              </div>

              {loading && (
                <div className="flex items-center justify-center py-8 text-slate-400">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Scanning media folder...
                </div>
              )}

              {!loading && localFiles.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-400">
                  No local audio/video files found in <code>{localDir}</code> yet.
                </p>
              )}

              {localFiles.map((file) => (
                <div
                  key={file.filename}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-pine-950/60 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {file.media_kind === 'video' ? (
                      <Video className="h-5 w-5 shrink-0 text-sky-300" />
                    ) : (
                      <Music className="h-5 w-5 shrink-0 text-emerald-300" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{file.filename}</p>
                      <p className="text-xs text-slate-400">
                        {file.media_kind.toUpperCase()} • {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => bindLocal(file)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-400 px-3.5 py-2 text-xs font-bold text-pine-950 hover:bg-sky-300"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Attach
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Manual Paste Tab */}
          {activeTab === 'manual' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-pine-950/60 p-4">
                <h4 className="text-sm font-bold text-white">Paste YouTube URL or Video ID</h4>
                <p className="mt-1 text-xs text-slate-400">
                  Works immediately even without a YouTube Data API key configured.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={manualYoutube}
                    onChange={(e) => setManualYoutube(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ or video ID"
                    className="flex-1 rounded-xl border border-white/15 bg-pine-900 px-3.5 py-2 text-sm text-white focus:border-gold-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveManualBinding('youtube')}
                    className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400"
                  >
                    Bind YouTube
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-pine-950/60 p-4">
                <h4 className="text-sm font-bold text-white">Paste Spotify Track URL or URI</h4>
                <p className="mt-1 text-xs text-slate-400">
                  Accepts <code>spotify:track:...</code> or <code>https://open.spotify.com/track/...</code>.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={manualSpotifyUri}
                    onChange={(e) => setManualSpotifyUri(e.target.value)}
                    placeholder="spotify:track:0bYg9bo50gSsH3LtXe2SQn"
                    className="flex-1 rounded-xl border border-white/15 bg-pine-900 px-3.5 py-2 text-sm text-white focus:border-green-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveManualBinding('spotify')}
                    className="rounded-xl bg-green-500 px-4 py-2 text-xs font-bold text-pine-950 hover:bg-green-400"
                  >
                    Bind Spotify
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
