export interface SpotifyArtist {
  id: string;
  name: string;
}

export interface SpotifyAlbum {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface SpotifyListen {
  _id: string;
  spotifyTrackId: string;
  trackName: string;
  artists: SpotifyArtist[];
  album: SpotifyAlbum;
  durationMs: number;
  explicit: boolean;
  externalUrl?: string;
  playedAt: string;
  context?: {
    type: string;
    uri: string;
  };
  vibe?: SpotifyVibe;
}

export interface SpotifyVibeMetrics {
  acousticness: number;
  danceability: number;
  energy: number;
  instrumentalness: number;
  key: number;
  liveness: number;
  loudness: number;
  mode: number;
  speechiness: number;
  tempo: number;
  valence: number;
}

export interface SpotifyLastFmInfo {
  listeners?: number;
  playcount?: number;
  durationMs?: number;
  url?: string;
  mbid?: string;
  albumTitle?: string;
  wikiSummary?: string;
}

export interface SpotifyTrackMeta {
  popularity?: number;
  isrc?: string;
  discNumber?: number;
  trackNumber?: number;
  albumReleaseDate?: string;
  availableMarkets?: number;
}

export interface SpotifyVibe {
  isrc?: string;
  metrics?: SpotifyVibeMetrics;
  spotifyMetrics?: SpotifyVibeMetrics;
  spotifyMeta?: SpotifyTrackMeta;
  tags?: Array<{ name: string; count: number }>;
  lastFm?: SpotifyLastFmInfo;
  summary?: {
    label: 'happy' | 'calm' | 'intense' | 'melancholic';
    positivity: number;
    intensity: number;
  };
}

export interface SpotifyStatusResponse {
  configured: boolean;
  connected: boolean;
}

export interface SpotifyConnectResponse {
  authorizationUrl: string;
}

export interface SpotifyImportRequest {
  hours: number;
}

export interface SpotifyImportResponse {
  imported: number;
  existing: number;
  fetched: number;
  hours: number;
  limited: boolean;
}

export interface SpotifyListensResponse {
  listens: SpotifyListen[];
  hours: number;
}

export interface SpotifyAnalysisRequest {
  start: string;
  end: string;
}

export interface SpotifyAnalysisResponse extends SpotifyAnalysisRequest {
  listens: SpotifyListen[];
  limited: boolean;
}

export interface SpotifySyncLog {
  _id: string;
  source: 'manual' | 'scheduled';
  status: 'success' | 'error';
  imported: number;
  existing: number;
  fetched: number;
  reccoStats?: SpotifyProviderStats;
  lastFmStats?: SpotifyProviderStats;
  spotifyStats?: SpotifyProviderStats;
  spotifyNote?: string;
  bothMatched?: number;
  error?: string;
  syncedAt: string;
}

export interface SpotifyProviderStats {
  matched: number;
  missing: number;
  failed: number;
  skipped: number;
}

export interface SpotifySyncLogsResponse {
  logs: SpotifySyncLog[];
}
