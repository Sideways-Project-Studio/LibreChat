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

export interface SpotifySyncLog {
  _id: string;
  source: 'manual' | 'scheduled';
  status: 'success' | 'error';
  imported: number;
  existing: number;
  fetched: number;
  error?: string;
  syncedAt: string;
}

export interface SpotifySyncLogsResponse {
  logs: SpotifySyncLog[];
}
