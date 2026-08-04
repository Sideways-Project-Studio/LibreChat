import type { Document, Types } from 'mongoose';

export interface ISpotifyArtist {
  id: string;
  name: string;
}

export interface ISpotifyAlbum {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface ISpotifyContext {
  type: string;
  uri: string;
}

export interface SpotifyListenInput {
  spotifyTrackId: string;
  trackName: string;
  artists: ISpotifyArtist[];
  album: ISpotifyAlbum;
  durationMs: number;
  explicit: boolean;
  externalUrl?: string;
  playedAt: Date;
  context?: ISpotifyContext;
}

export interface ISpotifyListen extends SpotifyListenInput, Document {
  userId: Types.ObjectId;
  tenantId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertSpotifyListensParams {
  userId: string | Types.ObjectId;
  listens: SpotifyListenInput[];
}

export interface SpotifyListenWriteResult {
  imported: number;
  existing: number;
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

export interface SpotifyVibeTag {
  name: string;
  count: number;
}

export type SpotifyVibeLabel = 'happy' | 'calm' | 'intense' | 'melancholic';

export interface SpotifyVibeSummary {
  label: SpotifyVibeLabel;
  positivity: number;
  intensity: number;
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

export interface ISpotifyVibe extends Document {
  userId: Types.ObjectId;
  spotifyTrackId: string;
  isrc?: string;
  metrics?: SpotifyVibeMetrics;
  spotifyMetrics?: SpotifyVibeMetrics;
  spotifyMeta?: SpotifyTrackMeta;
  tags?: SpotifyVibeTag[];
  lastFm?: SpotifyLastFmInfo;
  summary?: SpotifyVibeSummary;
  reccoEnrichedAt?: Date;
  lastFmEnrichedAt?: Date;
  spotifyEnrichedAt?: Date;
  tenantId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertSpotifyVibeParams {
  userId: string | Types.ObjectId;
  spotifyTrackId: string;
  isrc?: string;
  metrics?: SpotifyVibeMetrics;
  spotifyMetrics?: SpotifyVibeMetrics;
  spotifyMeta?: SpotifyTrackMeta;
  tags?: SpotifyVibeTag[];
  lastFm?: SpotifyLastFmInfo;
  summary?: SpotifyVibeSummary;
  reccoEnrichedAt?: Date;
  lastFmEnrichedAt?: Date;
  spotifyEnrichedAt?: Date;
}

export interface GetSpotifyVibesParams {
  userId: string | Types.ObjectId;
  spotifyTrackIds: string[];
}

export interface SpotifySyncUser {
  userId: Types.ObjectId;
  tenantId?: string;
}

export type SpotifySyncSource = 'manual' | 'scheduled';
export type SpotifySyncStatus = 'success' | 'error';

export interface SpotifyProviderStats {
  matched: number;
  missing: number;
  failed: number;
  skipped: number;
}

export interface ISpotifySyncLog extends Document {
  userId: Types.ObjectId;
  source: SpotifySyncSource;
  status: SpotifySyncStatus;
  imported: number;
  existing: number;
  fetched: number;
  reccoStats?: SpotifyProviderStats;
  lastFmStats?: SpotifyProviderStats;
  spotifyStats?: SpotifyProviderStats;
  spotifyNote?: string;
  bothMatched?: number;
  error?: string;
  syncedAt: Date;
  tenantId?: string;
}

export interface CreateSpotifySyncLogParams {
  userId: string | Types.ObjectId;
  source: SpotifySyncSource;
  status: SpotifySyncStatus;
  imported?: number;
  existing?: number;
  fetched?: number;
  reccoStats?: SpotifyProviderStats;
  lastFmStats?: SpotifyProviderStats;
  spotifyStats?: SpotifyProviderStats;
  spotifyNote?: string;
  bothMatched?: number;
  error?: string;
}

export interface GetSpotifySyncLogsParams {
  userId: string | Types.ObjectId;
  limit?: number;
}

export interface GetSpotifyListensParams {
  userId: string | Types.ObjectId;
  since?: Date;
  before?: Date;
  limit?: number;
  sort?: 'asc' | 'desc';
}

export type SpotifyListenLean = Omit<ISpotifyListen, keyof Document>;
export type SpotifySyncLogLean = Omit<ISpotifySyncLog, keyof Document>;
export type SpotifyVibeLean = Omit<ISpotifyVibe, keyof Document>;
export type SpotifyListenWithVibe = SpotifyListenLean & {
  vibe?: SpotifyVibeLean;
};
