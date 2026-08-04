import { Schema } from 'mongoose';
import type { ISpotifySyncLog } from '~/types';

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

const providerStatsSchema = new Schema(
  {
    matched: { type: Number, required: true },
    missing: { type: Number, required: true },
    failed: { type: Number, required: true },
    skipped: { type: Number, required: true },
  },
  { _id: false },
);

const spotifySyncSchema: Schema<ISpotifySyncLog> = new Schema<ISpotifySyncLog>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  source: {
    type: String,
    enum: ['manual', 'scheduled'],
    required: true,
  },
  status: {
    type: String,
    enum: ['success', 'error'],
    required: true,
  },
  imported: { type: Number, required: true, default: 0 },
  existing: { type: Number, required: true, default: 0 },
  fetched: { type: Number, required: true, default: 0 },
  reccoStats: providerStatsSchema,
  lastFmStats: providerStatsSchema,
  spotifyStats: providerStatsSchema,
  spotifyNote: String,
  bothMatched: Number,
  error: String,
  syncedAt: { type: Date, required: true, default: Date.now },
  tenantId: { type: String, index: true },
});

spotifySyncSchema.index({ tenantId: 1, userId: 1, syncedAt: -1 });
spotifySyncSchema.index({ syncedAt: 1 }, { expireAfterSeconds: THIRTY_DAYS_SECONDS });

export default spotifySyncSchema;
