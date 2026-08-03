import { Schema } from 'mongoose';
import type { ISpotifyListen } from '~/types';

const artistSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
  },
  { _id: false },
);

const albumSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    imageUrl: String,
  },
  { _id: false },
);

const contextSchema = new Schema(
  {
    type: { type: String, required: true },
    uri: { type: String, required: true },
  },
  { _id: false },
);

const spotifyListenSchema: Schema<ISpotifyListen> = new Schema<ISpotifyListen>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    spotifyTrackId: { type: String, required: true },
    trackName: { type: String, required: true },
    artists: { type: [artistSchema], required: true },
    album: { type: albumSchema, required: true },
    durationMs: { type: Number, required: true },
    explicit: { type: Boolean, required: true },
    externalUrl: String,
    playedAt: { type: Date, required: true },
    context: contextSchema,
    tenantId: { type: String, index: true },
  },
  { timestamps: true },
);

spotifyListenSchema.index(
  { tenantId: 1, userId: 1, spotifyTrackId: 1, playedAt: 1 },
  { unique: true },
);
spotifyListenSchema.index({ tenantId: 1, userId: 1, playedAt: -1 });

export default spotifyListenSchema;
