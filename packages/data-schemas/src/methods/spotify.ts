import type { Model } from 'mongoose';
import type * as t from '~/types';
import { tenantSafeBulkWrite } from '~/utils/tenantBulkWrite';

const DEFAULT_LISTEN_LIMIT = 100;
const MAX_LISTEN_LIMIT = 500;

export function createSpotifyMethods(mongoose: typeof import('mongoose')): {
  upsertSpotifyListens: (
    params: t.UpsertSpotifyListensParams,
  ) => Promise<t.SpotifyListenWriteResult>;
  getSpotifyListens: (params: t.GetSpotifyListensParams) => Promise<t.SpotifyListenLean[]>;
} {
  async function upsertSpotifyListens({
    userId,
    listens,
  }: t.UpsertSpotifyListensParams): Promise<t.SpotifyListenWriteResult> {
    if (listens.length === 0) {
      return { imported: 0, existing: 0 };
    }

    const uniqueListens = new Map<string, t.SpotifyListenInput>();

    for (const listen of listens) {
      uniqueListens.set(`${listen.spotifyTrackId}:${listen.playedAt.getTime()}`, listen);
    }

    const operations = Array.from(uniqueListens.values(), (listen) => ({
      updateOne: {
        filter: {
          userId,
          spotifyTrackId: listen.spotifyTrackId,
          playedAt: listen.playedAt,
        },
        update: {
          $setOnInsert: {
            userId,
            ...listen,
          },
        },
        upsert: true,
      },
    }));

    const SpotifyListen = mongoose.models.SpotifyListen as Model<t.ISpotifyListen>;
    const result = await tenantSafeBulkWrite(SpotifyListen, operations, {
      ordered: false,
    });
    const imported = result.upsertedCount;

    return {
      imported,
      existing: uniqueListens.size - imported,
    };
  }

  async function getSpotifyListens({
    userId,
    since,
    limit = DEFAULT_LISTEN_LIMIT,
  }: t.GetSpotifyListensParams): Promise<t.SpotifyListenLean[]> {
    const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), MAX_LISTEN_LIMIT);
    const playedAt = since ? { $gte: since } : undefined;
    const filter = playedAt ? { userId, playedAt } : { userId };

    return (await mongoose.models.SpotifyListen.find(filter)
      .sort({ playedAt: -1 })
      .limit(safeLimit)
      .lean()) as t.SpotifyListenLean[];
  }

  return {
    upsertSpotifyListens,
    getSpotifyListens,
  };
}

export type SpotifyMethods = ReturnType<typeof createSpotifyMethods>;
