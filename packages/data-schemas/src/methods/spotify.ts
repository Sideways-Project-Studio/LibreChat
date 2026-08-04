import type { Model } from 'mongoose';
import type * as t from '~/types';
import { tenantSafeBulkWrite } from '~/utils/tenantBulkWrite';

const DEFAULT_LISTEN_LIMIT = 100;
const MAX_LISTEN_LIMIT = 500;
const DEFAULT_SYNC_LOG_LIMIT = 10;
const MAX_SYNC_LOG_LIMIT = 50;

export function createSpotifyMethods(mongoose: typeof import('mongoose')): {
  upsertSpotifyListens: (
    params: t.UpsertSpotifyListensParams,
  ) => Promise<t.SpotifyListenWriteResult>;
  getSpotifyListens: (params: t.GetSpotifyListensParams) => Promise<t.SpotifyListenWithVibe[]>;
  getSpotifyVibes: (params: t.GetSpotifyVibesParams) => Promise<t.SpotifyVibeLean[]>;
  upsertSpotifyVibe: (params: t.UpsertSpotifyVibeParams) => Promise<t.SpotifyVibeLean>;
  listSpotifySyncUsers: () => Promise<t.SpotifySyncUser[]>;
  createSpotifySyncLog: (params: t.CreateSpotifySyncLogParams) => Promise<t.SpotifySyncLogLean>;
  getSpotifySyncLogs: (params: t.GetSpotifySyncLogsParams) => Promise<t.SpotifySyncLogLean[]>;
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
    before,
    limit = DEFAULT_LISTEN_LIMIT,
    sort = 'desc',
  }: t.GetSpotifyListensParams): Promise<t.SpotifyListenWithVibe[]> {
    const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), MAX_LISTEN_LIMIT);
    const playedAt = {
      ...(since ? { $gte: since } : {}),
      ...(before ? { $lt: before } : {}),
    };
    const hasDateRange = since != null || before != null;
    const filter = hasDateRange ? { userId, playedAt } : { userId };

    const listens = (await mongoose.models.SpotifyListen.find(filter)
      .sort({ playedAt: sort === 'asc' ? 1 : -1 })
      .limit(safeLimit)
      .lean()) as t.SpotifyListenLean[];
    const spotifyTrackIds = Array.from(new Set(listens.map((listen) => listen.spotifyTrackId)));
    const vibes = await getSpotifyVibes({ userId, spotifyTrackIds });
    const vibeByTrackId = new Map(vibes.map((vibe) => [vibe.spotifyTrackId, vibe]));

    return listens.map((listen) => ({
      ...listen,
      vibe: vibeByTrackId.get(listen.spotifyTrackId),
    }));
  }

  async function getSpotifyVibes({
    userId,
    spotifyTrackIds,
  }: t.GetSpotifyVibesParams): Promise<t.SpotifyVibeLean[]> {
    if (spotifyTrackIds.length === 0) {
      return [];
    }
    return (await mongoose.models.SpotifyVibe.find({
      userId,
      spotifyTrackId: { $in: spotifyTrackIds },
    }).lean()) as t.SpotifyVibeLean[];
  }

  async function upsertSpotifyVibe({
    userId,
    spotifyTrackId,
    isrc,
    metrics,
    spotifyMetrics,
    spotifyMeta,
    tags,
    lastFm,
    summary,
    reccoEnrichedAt,
    lastFmEnrichedAt,
    spotifyEnrichedAt,
  }: t.UpsertSpotifyVibeParams): Promise<t.SpotifyVibeLean> {
    const SpotifyVibe = mongoose.models.SpotifyVibe as Model<t.ISpotifyVibe>;
    return (await SpotifyVibe.findOneAndUpdate(
      { userId, spotifyTrackId },
      {
        $set: {
          ...(isrc ? { isrc } : {}),
          ...(metrics ? { metrics } : {}),
          ...(spotifyMetrics ? { spotifyMetrics } : {}),
          ...(spotifyMeta ? { spotifyMeta } : {}),
          ...(tags ? { tags } : {}),
          ...(lastFm ? { lastFm } : {}),
          ...(summary ? { summary } : {}),
          ...(reccoEnrichedAt ? { reccoEnrichedAt } : {}),
          ...(lastFmEnrichedAt ? { lastFmEnrichedAt } : {}),
          ...(spotifyEnrichedAt ? { spotifyEnrichedAt } : {}),
        },
        $setOnInsert: { userId, spotifyTrackId },
      },
      { upsert: true, new: true, lean: true },
    )) as t.SpotifyVibeLean;
  }

  async function listSpotifySyncUsers(): Promise<t.SpotifySyncUser[]> {
    const Token = mongoose.models.Token as Model<t.IToken>;
    const tokens = (await Token.find({
      identifier: 'spotify:refresh',
      expiresAt: { $gt: new Date() },
    })
      .select({ userId: 1, tenantId: 1 })
      .lean()) as Array<Pick<t.IToken, 'userId' | 'tenantId'>>;
    const users = new Map<string, t.SpotifySyncUser>();

    for (const token of tokens) {
      const key = `${token.tenantId ?? ''}:${token.userId.toString()}`;
      users.set(key, {
        userId: token.userId,
        tenantId: token.tenantId,
      });
    }

    return Array.from(users.values());
  }

  async function createSpotifySyncLog({
    userId,
    source,
    status,
    imported = 0,
    existing = 0,
    fetched = 0,
    reccoStats,
    lastFmStats,
    spotifyStats,
    spotifyNote,
    bothMatched,
    error,
  }: t.CreateSpotifySyncLogParams): Promise<t.SpotifySyncLogLean> {
    const SpotifySyncLog = mongoose.models.SpotifySyncLog as Model<t.ISpotifySyncLog>;
    const log = await SpotifySyncLog.create({
      userId,
      source,
      status,
      imported,
      existing,
      fetched,
      reccoStats,
      lastFmStats,
      spotifyStats,
      spotifyNote,
      bothMatched,
      error: error?.slice(0, 500),
      syncedAt: new Date(),
    });
    return log.toObject() as t.SpotifySyncLogLean;
  }

  async function getSpotifySyncLogs({
    userId,
    limit = DEFAULT_SYNC_LOG_LIMIT,
  }: t.GetSpotifySyncLogsParams): Promise<t.SpotifySyncLogLean[]> {
    const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), MAX_SYNC_LOG_LIMIT);
    return (await mongoose.models.SpotifySyncLog.find({ userId })
      .sort({ syncedAt: -1 })
      .limit(safeLimit)
      .lean()) as t.SpotifySyncLogLean[];
  }

  return {
    upsertSpotifyListens,
    getSpotifyListens,
    getSpotifyVibes,
    upsertSpotifyVibe,
    listSpotifySyncUsers,
    createSpotifySyncLog,
    getSpotifySyncLogs,
  };
}

export type SpotifyMethods = ReturnType<typeof createSpotifyMethods>;
