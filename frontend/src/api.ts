import type {
  AutoResolveResponse,
  BingoCard,
  ClipItem,
  GameDetail,
  GameSummary,
  HealthStatus,
  ITunesSearchResult,
  LocalMediaFile,
  SessionState,
  SpotifySearchResult,
  YouTubeSearchResult,
} from './types';

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(message: string, status: number, detail: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const detail = (data as { detail?: unknown })?.detail ?? data;
    const msg =
      typeof detail === 'string'
        ? detail
        : typeof (detail as { error?: string })?.error === 'string'
        ? (detail as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, detail);
  }

  return data as T;
}

export const api = {
  getHealth: () => request<HealthStatus>('/api/health'),

  listGames: () => request<GameSummary[]>('/api/games'),

  getGame: (gameId: number) => request<GameDetail>(`/api/games/${gameId}`),

  addClip: (gameId: number, payload: Partial<ClipItem>) =>
    request<ClipItem>(`/api/games/${gameId}/clips`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClip: (clipId: number, payload: Partial<ClipItem>) =>
    request<ClipItem>(`/api/clips/${clipId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteClip: (clipId: number) =>
    request<{ deleted: boolean; clip_id: number }>(`/api/clips/${clipId}`, {
      method: 'DELETE',
    }),

  callClip: (gameId: number, clipId: number, autoPlay = false) =>
    request<SessionState>(
      `/api/games/${gameId}/call/${clipId}?auto_play=${autoPlay}`,
      { method: 'POST' }
    ),

  nextRandomClip: (gameId: number, markCalled = true, preferLinked = false) =>
    request<SessionState>(
      `/api/games/${gameId}/next-random?mark_called=${markCalled}&prefer_linked=${preferLinked}`,
      { method: 'POST' }
    ),

  resetGame: (gameId: number) =>
    request<GameDetail>(`/api/games/${gameId}/reset`, { method: 'POST' }),

  getSession: () => request<SessionState>('/api/session'),

  updateSession: (payload: {
    active_game_id?: number;
    current_clip_id?: number;
    clear_current_clip?: boolean;
    is_revealed?: boolean;
    mystery_mode?: boolean;
    playback_state?: 'idle' | 'playing' | 'paused';
    trigger_playback?: boolean;
  }) =>
    request<SessionState>('/api/session', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  searchYouTube: (query: string, maxResults = 8) =>
    request<{
      provider: string;
      query: string;
      count: number;
      results: YouTubeSearchResult[];
    }>(
      `/api/search/youtube?q=${encodeURIComponent(query)}&max_results=${maxResults}`
    ),

  searchSpotify: (query: string, limit = 8) =>
    request<{
      provider: string;
      query: string;
      count: number;
      results: SpotifySearchResult[];
    }>(
      `/api/search/spotify?q=${encodeURIComponent(query)}&limit=${limit}`
    ),

  searchITunes: (query: string, media: 'music' | 'movie' = 'music', limit = 8) =>
    request<{
      provider: string;
      media: string;
      query: string;
      count: number;
      results: ITunesSearchResult[];
    }>(
      `/api/search/itunes?q=${encodeURIComponent(query)}&media=${media}&limit=${limit}`
    ),

  autoResolveGame: (gameId: number, overwrite = false) =>
    request<AutoResolveResponse>(
      `/api/games/${gameId}/auto-resolve?overwrite=${overwrite}`,
      { method: 'POST' }
    ),

  autoResolveGameITunes: (gameId: number, overwrite = false) =>
    request<AutoResolveResponse>(
      `/api/games/${gameId}/auto-resolve-itunes?overwrite=${overwrite}`,
      { method: 'POST' }
    ),

  listLocalMedia: () =>
    request<{ media_dir: string; files: LocalMediaFile[] }>('/api/media/local'),

  generateCards: (
    gameId: number,
    options?: {
      count?: number;
      seed?: string;
      gridSize?: 4 | 5;
      poolMode?: 'auto' | 'all_games';
    }
  ) => {
    const params = new URLSearchParams();
    params.set('count', String(options?.count ?? 4));
    if (options?.seed) params.set('seed', options.seed);
    params.set('grid_size', String(options?.gridSize ?? 5));
    params.set('pool_mode', options?.poolMode ?? 'auto');
    return request<{
      game_id: number;
      round_number: number;
      game_title: string;
      grid_size: number;
      pool_mode: string;
      count: number;
      cards: BingoCard[];
    }>(`/api/games/${gameId}/cards?${params.toString()}`);
  },

  verifyCard: (
    gameId: number,
    cardCode: string,
    gridSize: 4 | 5 = 5,
    poolMode: 'auto' | 'all_games' = 'auto'
  ) =>
    request<BingoCard>(
      `/api/games/${gameId}/verify-card?card_code=${encodeURIComponent(
        cardCode
      )}&grid_size=${gridSize}&pool_mode=${poolMode}`
    ),
};
