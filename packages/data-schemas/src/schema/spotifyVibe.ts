import { Schema } from 'mongoose';
import type { ISpotifyVibe } from '~/types';

const metricsSchema = new Schema(
  {
    acousticness: { type: Number, required: true },
    danceability: { type: Number, required: true },
    energy: { type: Number, required: true },
    instrumentalness: { type: Number, required: true },
    key: { type: Number, required: true },
    liveness: { type: Number, required: true },
    loudness: { type: Number, required: true },
    mode: { type: Number, required: true },
    speechiness: { type: Number, required: true },
    tempo: { type: Number, required: true },
    valence: { type: Number, required: true },
  },
  { _id: false },
);

const tagSchema = new Schema(
  {
    name: { type: String, required: true },
    count: { type: Number, required: true },
  },
  { _id: false },
);

const summarySchema = new Schema(
  {
    label: {
      type: String,
      enum: ['happy', 'calm', 'intense', 'melancholic'],
      required: true,
    },
    positivity: { type: Number, required: true },
    intensity: { type: Number, required: true },
  },
  { _id: false },
);

const lastFmSchema = new Schema(
  {
    listeners: Number,
    playcount: Number,
    durationMs: Number,
    url: String,
    mbid: String,
    albumTitle: String,
    wikiSummary: String,
  },
  { _id: false },
);

const spotifyMetaSchema = new Schema(
  {
    popularity: Number,
    isrc: String,
    discNumber: Number,
    trackNumber: Number,
    albumReleaseDate: String,
    availableMarkets: Number,
  },
  { _id: false },
);

const spotifyVibeSchema: Schema<ISpotifyVibe> = new Schema<ISpotifyVibe>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    spotifyTrackId: { type: String, required: true },
    isrc: String,
    metrics: metricsSchema,
    spotifyMetrics: metricsSchema,
    spotifyMeta: spotifyMetaSchema,
    tags: [tagSchema],
    lastFm: lastFmSchema,
    summary: summarySchema,
    reccoEnrichedAt: Date,
    lastFmEnrichedAt: Date,
    spotifyEnrichedAt: Date,
    tenantId: { type: String, index: true },
  },
  { timestamps: true },
);

spotifyVibeSchema.index({ tenantId: 1, userId: 1, spotifyTrackId: 1 }, { unique: true });

export default spotifyVibeSchema;
