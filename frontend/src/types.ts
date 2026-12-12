export type MediaType = 'song' | 'movie';
export type MediaSource = 'youtube' | 'spotify' | 'itunes' | 'local' | 'unlinked';

export interface ClipItem {
  id: number;
  game_id: number;
  order_index: number;
  title: string;
  artist_or_character: string;
  scene_hint?: string | null;
  year: number;
  media_type: MediaType;
  search_query: string;
  media_source: MediaSource;
  youtube_video_id?: string | null;
  youtube_title?: string | null;
  youtube_thumbnail?: string | null;
  spotify_track_uri?: string | null;
  spotify_preview_url?: string | null;
  spotify_track_name?: string | null;
  spotify_album_art?: string | null;
  itunes_track_id?: string | null;
  itunes_preview_url?: string | null;
  itunes_track_name?: string | null;
  itunes_artwork_url?: string | null;
  local_file_path?: string | null;
  start_seconds: number;
  duration_seconds: number;
  is_called: boolean;
  called_at?: string | null;
  called_order?: number | null;
  notes?: string | null;
}

export interface GameSummary {
  id: number;
  round_number: number;
  title: string;
  subtitle: string;
  theme_color: string;
  icon: string;
  description: string;
  total_clips: number;
  linked_clips: number;
  called_clips: number;
}

export interface GameDetail extends GameSummary {
  clips: ClipItem[];
}

export interface SessionState {
  id: number;
  active_game_id: number | null;
  current_clip_id: number | null;
  is_revealed: boolean;
  mystery_mode: boolean;
  playback_state: 'idle' | 'playing' | 'paused';
  playback_nonce: number;
  updated_at: string;
  active_game: GameSummary | null;
  current_clip: ClipItem | null;
  called_clips: ClipItem[];
}

export interface HealthStatus {
  status: string;
  games_count: number;
  clips_count: number;
  youtube_configured: boolean;
  spotify_configured: boolean;
  local_media_count: number;
  default_clip_duration: number;
  lan_ip?: string | null;
  lan_url?: string | null;
}

export interface YouTubeSearchResult {
  video_id: string;
  title: string;
  channel_title: string;
  description: string;
  thumbnail: string;
  published_at?: string;
  embed_url: string;
}

export interface SpotifySearchResult {
  track_id: string;
  uri: string;
  name: string;
  artists: string;
  album: string;
  album_art?: string | null;
  preview_url?: string | null;
  duration_ms: number;
  external_url?: string | null;
}

export interface ITunesSearchResult {
  track_id: string;
  name: string;
  artist: string;
  album: string;
  artwork_url?: string | null;
  preview_url: string;
  kind: string;
  release_date?: string;
  duration_ms: number;
  is_video: boolean;
}

export interface LocalMediaFile {
  filename: string;
  url: string;
  media_kind: 'audio' | 'video';
  size_bytes: number;
}

export interface BingoCell {
  index: number;
  row: number;
  col: number;
  is_free: boolean;
  clip_id: number | null;
  title: string;
  artist_or_character: string;
  media_type: 'song' | 'movie' | 'free';
  year: number | null;
  from_active_game: boolean;
  is_called: boolean;
}

export interface BingoCard {
  card_code: string;
  game_id: number;
  round_number: number;
  game_title: string;
  grid_size: number;
  pool_mode: string;
  has_bingo: boolean;
  winning_lines: number[][];
  cells: BingoCell[];
}

export interface AutoResolveResponse {
  game_id: number;
  game_title: string;
  resolved_count: number;
  skipped_count: number;
  failed_count: number;
  results: Array<{
    clip_id: number;
    title: string;
    status: string;
    video_id?: string;
    youtube_title?: string;
    error?: string;
  }>;
}
