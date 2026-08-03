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

export interface GetSpotifyListensParams {
  userId: string | Types.ObjectId;
  since?: Date;
  limit?: number;
}

export type SpotifyListenLean = Omit<ISpotifyListen, keyof Document>;
