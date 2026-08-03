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

export interface SpotifySyncUser {
  userId: Types.ObjectId;
  tenantId?: string;
}

export type SpotifySyncSource = 'manual' | 'scheduled';
export type SpotifySyncStatus = 'success' | 'error';

export interface ISpotifySyncLog extends Document {
  userId: Types.ObjectId;
  source: SpotifySyncSource;
  status: SpotifySyncStatus;
  imported: number;
  existing: number;
  fetched: number;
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
  error?: string;
}

export interface GetSpotifySyncLogsParams {
  userId: string | Types.ObjectId;
  limit?: number;
}

export interface GetSpotifyListensParams {
  userId: string | Types.ObjectId;
  since?: Date;
  limit?: number;
}

export type SpotifyListenLean = Omit<ISpotifyListen, keyof Document>;
export type SpotifySyncLogLean = Omit<ISpotifySyncLog, keyof Document>;
