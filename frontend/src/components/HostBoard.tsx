import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Film,
  ListChecks,
  Music,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '../api';
import type { BingoCard, ClipItem, GameDetail, GameSummary } from '../types';
import { CardSnowCap } from './ChristmasDecor';

interface HostBoardProps {
  games: GameSummary[];
  activeGame: GameDetail | null;
  currentClipId: number | null;
  onSelectGame: (gameId: number) => void;
  onSelectClip: (clip: ClipItem, markCalled?: boolean) => void;
  onToggleCalled: (clip: ClipItem) => void;
  onOpenSearch: (clip: ClipItem) => void;
  onResetRound: (gameId: number) => void;
  onAutoResolve: (gameId: number) => void;
  onAutoResolveITunes: (gameId: number) => void;
  autoResolving: boolean;
  onClipAdded: () => void;
  onDeleteClip: (clipId: number) => void;
}

type FilterMode = 'all' | 'uncalled' | 'songs' | 'movies' | 'unlinked';
type BoardTab = 'queue' | 'called';

export const HostBoard: React.FC<HostBoardProps> = ({
  games,
  activeGame,
  currentClipId,
  onSelectGame,
  onSelectClip,
  onToggleCalled,
  onOpenSearch,
  onResetRound,
  onAutoResolve,
  onAutoResolveITunes,
  autoResolving,
  onClipAdded,
  onDeleteClip,
}) => {
  const [boardTab, setBoardTab] = useState<BoardTab>('queue');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchText, setSearchText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Winner card verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<BingoCard | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Add custom clip state
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newYear, setNewYear] = useState(2024);
  const [newType, setNewType] = useState<'song' | 'movie'>('song');
  const [addingClip, setAddingClip] = useState(false);

  const clips = activeGame?.clips ?? [];

  const filteredClips = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return clips.filter((c) => {
      if (filterMode === 'uncalled' && c.is_called) return false;
      if (filterMode === 'songs' && c.media_type !== 'song') return false;
      if (filterMode === 'movies' && c.media_type !== 'movie') return false;
      if (filterMode === 'unlinked' && c.media_source !== 'unlinked') return false;
      if (
        q &&
        !c.title.toLowerCase().includes(q) &&
        !c.artist_or_character.toLowerCase().includes(q) &&
        !(c.scene_hint ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [clips, filterMode, searchText]);

  const calledClips = useMemo(() => {
    return clips
      .filter((c) => c.is_called)
      .sort((a, b) => (a.called_order ?? 999) - (b.called_order ?? 999));
  }, [clips]);

  const handleVerifyCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGame || !verifyCode.trim()) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const card = await api.verifyCard(activeGame.id, verifyCode.trim());
      setVerifyResult(card);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to verify card code');
    } finally {
      setVerifying(false);
    }
  };

  const handleAddCustomClip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGame || !newTitle.trim() || !newArtist.trim()) return;
    setAddingClip(true);
    try {
      await api.addClip(activeGame.id, {
        title: newTitle.trim(),
        artist_or_character: newArtist.trim(),
        year: newYear,
        media_type: newType,
        search_query: `${newArtist.trim()} ${newTitle.trim()} ${newType === 'movie' ? 'scene' : 'official'}`,
        start_seconds: 25,
        duration_seconds: 38,
      });
      setNewTitle('');
      setNewArtist('');
      setShowAddForm(false);
      onClipAdded();
    } finally {
      setAddingClip(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 5-Game Round Selector Strip */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {games.map((g) => {
          const isActive = activeGame?.id === g.id;
          const pct = g.total_clips > 0 ? Math.round((g.called_clips / g.total_clips) * 100) : 0;
          return (
            <button
              key={g.id}
              onClick={() => onSelectGame(g.id)}
              className={`group relative overflow-hidden rounded-2xl border p-3 text-left transition ${
                isActive
                  ? 'border-gold-400 bg-gradient-to-br from-[#0f2f25]/95 via-[#0b231d]/95 to-holly-600/20 shadow-lg shadow-gold-500/20'
                  : 'border-white/15 bg-[#081d18]/75 hover:border-gold-400/35 hover:bg-[#0d2a22]/80'
              }`}
            >
              {isActive && <div className="candy-cane-strip absolute inset-x-0 top-0 h-1" />}
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    isActive
                      ? 'bg-gold-400 text-pine-950'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Round {g.round_number}
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {g.called_clips}/{g.total_clips}
                </span>
              </div>
              <p className="mt-2 line-clamp-1 text-xs font-bold text-white">{g.title}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {g.linked_clips}/{g.total_clips} linked
              </p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isActive ? '#f7ca4f' : g.theme_color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Round Queue & Called Tracker Container */}
      {activeGame && (
        <div className="relative overflow-hidden rounded-3xl border border-gold-400/20 bg-[#081d18]/85 p-4 shadow-xl backdrop-blur-md md:p-5">
          <CardSnowCap />
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setBoardTab('queue')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  boardTab === 'queue'
                    ? 'bg-gold-400 text-pine-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Round {activeGame.round_number} Queue ({clips.length})
              </button>
              <button
                onClick={() => setBoardTab('called')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  boardTab === 'called'
                    ? 'bg-emerald-400 text-pine-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Called Board ({calledClips.length}/{clips.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onAutoResolveITunes(activeGame.id)}
                disabled={autoResolving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-pink-400/35 bg-pink-500/15 px-3 py-2 text-xs font-semibold text-pink-200 transition hover:bg-pink-500/25 disabled:opacity-50"
                title="Auto-link unlinked songs & movies using Apple iTunes Search API (free, no key needed)"
              >
                <Wand2 className={`h-3.5 w-3.5 ${autoResolving ? 'animate-spin' : ''}`} />
                {autoResolving ? 'Linking...' : 'Auto-Link (Free iTunes)'}
              </button>

              <button
                onClick={() => onAutoResolve(activeGame.id)}
                disabled={autoResolving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/35 bg-gold-400/15 px-3 py-2 text-xs font-semibold text-gold-200 transition hover:bg-gold-400/25 disabled:opacity-50"
                title="Automatically search and bind top YouTube embeds for unlinked clips in this round"
              >
                <Wand2 className={`h-3.5 w-3.5 ${autoResolving ? 'animate-spin' : ''}`} />
                Auto-Resolve YouTube
              </button>

              <button
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Clip
              </button>

              <button
                onClick={() => {
                  if (
                    window.confirm(
                      `Reset all called markers for Round ${activeGame.round_number}: ${activeGame.title}?`
                    )
                  ) {
                    onResetRound(activeGame.id);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-holly-500/30 bg-holly-500/10 px-3 py-2 text-xs font-semibold text-holly-300 transition hover:bg-holly-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Round
              </button>
            </div>
          </div>

          {/* Add Custom Clip Drawer */}
          {showAddForm && (
            <form
              onSubmit={handleAddCustomClip}
              className="mt-4 grid gap-3 rounded-2xl border border-gold-400/25 bg-pine-950/75 p-4 sm:grid-cols-4"
            >
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Song or Movie Title"
                className="rounded-xl border border-white/15 bg-pine-900 px-3 py-2 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
              <input
                type="text"
                required
                value={newArtist}
                onChange={(e) => setNewArtist(e.target.value)}
                placeholder="Artist or Character / Scene"
                className="rounded-xl border border-white/15 bg-pine-900 px-3 py-2 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
              <div className="flex gap-2">
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as 'song' | 'movie')}
                  className="flex-1 rounded-xl border border-white/15 bg-pine-900 px-2.5 py-2 text-xs text-white"
                >
                  <option value="song">Song</option>
                  <option value="movie">Movie Clip</option>
                </select>
                <input
                  type="number"
                  value={newYear}
                  onChange={(e) => setNewYear(Number(e.target.value))}
                  className="w-20 rounded-xl border border-white/15 bg-pine-900 px-2.5 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={addingClip}
                className="rounded-xl bg-gold-400 px-4 py-2 text-xs font-bold text-pine-950 hover:bg-gold-300"
              >
                {addingClip ? 'Adding...' : 'Save Custom Square'}
              </button>
            </form>
          )}

          {/* TAB 1: ROUND QUEUE */}
          {boardTab === 'queue' && (
            <div className="mt-4 space-y-3">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['uncalled', 'Uncalled'],
                      ['songs', 'Songs'],
                      ['movies', 'Movies'],
                      ['unlinked', 'Unlinked'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setFilterMode(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        filterMode === key
                          ? 'bg-white/15 text-gold-300'
                          : 'bg-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[200px]">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Filter songs or movies..."
                    className="w-full rounded-xl border border-white/10 bg-pine-950/70 py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-gold-400/50 focus:outline-none"
                  />
                </div>
              </div>

              {/* Clip Rows */}
              <div className="grid gap-2 md:grid-cols-2">
                {filteredClips.map((clip) => {
                  const isCurrent = clip.id === currentClipId;
                  return (
                    <div
                      key={clip.id}
                      className={`group flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        isCurrent
                          ? 'border-gold-400 bg-gold-400/10 shadow-md shadow-gold-500/10'
                          : clip.is_called
                          ? 'border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-400/40'
                          : 'border-white/10 bg-pine-950/55 hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCalled(clip)}
                        className="shrink-0 text-slate-400 transition hover:text-emerald-300"
                        title={clip.is_called ? 'Mark as uncalled' : 'Mark as called'}
                      >
                        {clip.is_called ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectClip(clip, true)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          {clip.media_type === 'movie' ? (
                            <Film className="h-3.5 w-3.5 shrink-0 text-purple-300" />
                          ) : (
                            <Music className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                          )}
                          <span className="truncate text-sm font-semibold text-white">
                            {clip.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            ({clip.year})
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {clip.artist_or_character}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-[10px]">
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                              clip.media_source === 'youtube'
                                ? 'bg-red-500/15 text-red-300'
                                : clip.media_source === 'spotify'
                                ? 'bg-green-500/15 text-green-300'
                                : clip.media_source === 'itunes'
                                ? 'bg-pink-500/15 text-pink-200'
                                : clip.media_source === 'local'
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {clip.media_source}
                          </span>
                          <span className="font-mono text-slate-400">
                            {clip.start_seconds}s + {clip.duration_seconds}s
                          </span>
                          {clip.called_order && (
                            <span className="font-semibold text-emerald-300">
                              Called #{clip.called_order}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectClip(clip, true)}
                          className="rounded-lg bg-gold-400/15 p-2 text-gold-300 transition hover:bg-gold-400 hover:text-pine-950"
                          title="Load & Call on Stage"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSearch(clip)}
                          className="rounded-lg bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
                          title="Search YouTube / Spotify / Local Media"
                        >
                          <Search className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete "${clip.title}" from this game?`)) {
                              onDeleteClip(clip.id);
                            }
                          }}
                          className="rounded-lg p-2 text-slate-500 opacity-0 transition hover:bg-holly-500/20 hover:text-holly-300 group-hover:opacity-100"
                          title="Delete clip"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredClips.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-400">
                  No clips match your current filter.
                </p>
              )}
            </div>
          )}

          {/* TAB 2: CALLED BOARD TRACKER & WINNER VERIFIER */}
          {boardTab === 'called' && (
            <div className="mt-4 space-y-5">
              {/* Instant Card Code Winner Verifier */}
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-white">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      Instant Winner Bingo Verifier
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Enter a player's Card Code (e.g., <code className="text-gold-300">R{activeGame.round_number}-A1B2</code>) to verify their 5x5 card against called squares.
                    </p>
                  </div>

                  <form onSubmit={handleVerifyCard} className="flex gap-2">
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder={`Card Code (R${activeGame.round_number}-...)`}
                      className="rounded-xl border border-white/15 bg-pine-950 px-3 py-2 font-mono text-xs text-white uppercase focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifying}
                      className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-pine-950 hover:bg-emerald-300"
                    >
                      {verifying ? 'Checking...' : 'Verify Bingo'}
                    </button>
                  </form>
                </div>

                {verifyError && (
                  <p className="mt-2 text-xs text-holly-300">{verifyError}</p>
                )}

                {verifyResult && (
                  <div className="mt-4 rounded-xl border border-white/10 bg-pine-950/80 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-gold-300">
                        Card {verifyResult.card_code}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          verifyResult.has_bingo
                            ? 'bg-emerald-400 text-pine-950'
                            : 'bg-holly-500/20 text-holly-300'
                        }`}
                      >
                        {verifyResult.has_bingo
                          ? `VERIFIED BINGO! (${verifyResult.winning_lines.length} line${
                              verifyResult.winning_lines.length > 1 ? 's' : ''
                            })`
                          : 'No Completed Line Yet'}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-5 gap-1.5">
                      {verifyResult.cells.map((cell) => {
                        const inWin = verifyResult.winning_lines.some((line) =>
                          line.includes(cell.index)
                        );
                        return (
                          <div
                            key={cell.index}
                            className={`rounded-lg border p-1.5 text-center text-[10px] leading-tight ${
                              inWin
                                ? 'border-gold-400 bg-gold-400/25 font-bold text-gold-200'
                                : cell.is_called || cell.is_free
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                                : 'border-white/10 bg-white/5 text-slate-500'
                            }`}
                          >
                            <span className="line-clamp-2">{cell.title}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Chronological Called Squares Matrix */}
              {calledClips.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 py-10 text-center text-sm text-slate-400">
                  No squares have been called in Round {activeGame.round_number} yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {calledClips.map((clip) => (
                    <div
                      key={clip.id}
                      onClick={() => onSelectClip(clip, false)}
                      className="cursor-pointer rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/15 to-pine-950/90 p-3 transition hover:border-gold-400/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-emerald-400/20 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                          #{clip.called_order}
                        </span>
                        <span className="text-[10px] uppercase text-slate-400">
                          {clip.media_type}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs font-bold text-white">
                        {clip.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-300">
                        {clip.artist_or_character}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
