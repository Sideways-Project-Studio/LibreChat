import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { runAsSystem, tenantStorage } from '~/config/tenantContext';
import { createSpotifyListenModel } from '~/models/spotify';
import { createSpotifySyncModel } from '~/models/spotifySync';
import { createSpotifyVibeModel } from '~/models/spotifyVibe';
import { createTokenModel } from '~/models/token';
import type { SpotifyListenInput } from '~/types';
import { createSpotifyMethods } from './spotify';

let mongoServer: MongoMemoryServer | undefined;
let methods: ReturnType<typeof createSpotifyMethods>;

const userId = new mongoose.Types.ObjectId();
const firstPlayedAt = new Date('2026-08-03T08:00:00.000Z');
const secondPlayedAt = new Date('2026-08-03T09:00:00.000Z');

function createListen(
  spotifyTrackId: string,
  playedAt: Date,
  trackName = spotifyTrackId,
): SpotifyListenInput {
  return {
    spotifyTrackId,
    trackName,
    artists: [{ id: 'artist-1', name: 'Artist' }],
    album: { id: 'album-1', name: 'Album' },
    durationMs: 180000,
    explicit: false,
    externalUrl: `https://open.spotify.com/track/${spotifyTrackId}`,
    playedAt,
  };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  createSpotifyListenModel(mongoose);
  createSpotifySyncModel(mongoose);
  createSpotifyVibeModel(mongoose);
  createTokenModel(mongoose);
  methods = createSpotifyMethods(mongoose);
}, 120000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer?.stop();
});

beforeEach(async () => {
  await mongoose.connection.dropDatabase();
});

describe('Spotify methods', () => {
  test('bulk upserts listens idempotently and returns newest first', async () => {
    const listens = [
      createListen('track-1', firstPlayedAt),
      createListen('track-2', secondPlayedAt),
      createListen('track-1', firstPlayedAt),
    ];

    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await expect(methods.upsertSpotifyListens({ userId, listens })).resolves.toEqual({
        imported: 2,
        existing: 0,
      });
      await expect(methods.upsertSpotifyListens({ userId, listens })).resolves.toEqual({
        imported: 0,
        existing: 2,
      });

      const stored = await methods.getSpotifyListens({ userId });
      expect(stored).toHaveLength(2);
      expect(stored.map((listen) => listen.spotifyTrackId)).toEqual(['track-2', 'track-1']);
    });
  });

  test('isolates listening history by tenant and user', async () => {
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await methods.upsertSpotifyListens({
        userId,
        listens: [createListen('tenant-a-track', firstPlayedAt)],
      });
    });
    await tenantStorage.run({ tenantId: 'tenant-b', userId: userId.toString() }, async () => {
      await methods.upsertSpotifyListens({
        userId,
        listens: [createListen('tenant-b-track', secondPlayedAt)],
      });
    });

    const tenantAListens = await tenantStorage.run(
      { tenantId: 'tenant-a', userId: userId.toString() },
      async () => methods.getSpotifyListens({ userId }),
    );
    const tenantBListens = await tenantStorage.run(
      { tenantId: 'tenant-b', userId: userId.toString() },
      async () => methods.getSpotifyListens({ userId }),
    );

    expect(tenantAListens.map((listen) => listen.spotifyTrackId)).toEqual(['tenant-a-track']);
    expect(tenantBListens.map((listen) => listen.spotifyTrackId)).toEqual(['tenant-b-track']);
  });

  test('filters listens by cutoff time', async () => {
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await methods.upsertSpotifyListens({
        userId,
        listens: [
          createListen('older-track', firstPlayedAt),
          createListen('newer-track', secondPlayedAt),
        ],
      });
      const stored = await methods.getSpotifyListens({
        userId,
        since: new Date('2026-08-03T08:30:00.000Z'),
      });

      expect(stored.map((listen) => listen.spotifyTrackId)).toEqual(['newer-track']);
    });
  });

  test('filters an exclusive date range and returns listens oldest first', async () => {
    const rangeEnd = new Date('2026-08-03T09:00:00.000Z');
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await methods.upsertSpotifyListens({
        userId,
        listens: [
          createListen('before-range', new Date('2026-08-03T07:59:59.000Z')),
          createListen('range-first', firstPlayedAt),
          createListen('range-second', new Date('2026-08-03T08:30:00.000Z')),
          createListen('at-exclusive-end', rangeEnd),
        ],
      });
      const stored = await methods.getSpotifyListens({
        userId,
        since: firstPlayedAt,
        before: rangeEnd,
        sort: 'asc',
        limit: 500,
      });

      expect(stored.map((listen) => listen.spotifyTrackId)).toEqual([
        'range-first',
        'range-second',
      ]);
    });
  });

  test('attaches cached vibe data to listens', async () => {
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await methods.upsertSpotifyListens({
        userId,
        listens: [createListen('vibe-track', firstPlayedAt)],
      });
      await methods.upsertSpotifyVibe({
        userId,
        spotifyTrackId: 'vibe-track',
        metrics: {
          acousticness: 0.1,
          danceability: 0.8,
          energy: 0.7,
          instrumentalness: 0,
          key: 2,
          liveness: 0.1,
          loudness: -6,
          mode: 1,
          speechiness: 0.05,
          tempo: 120,
          valence: 0.9,
        },
        summary: { label: 'happy', positivity: 0.9, intensity: 0.7 },
        reccoEnrichedAt: new Date(),
      });

      const [listen] = await methods.getSpotifyListens({ userId });
      expect(listen.vibe).toEqual(
        expect.objectContaining({
          spotifyTrackId: 'vibe-track',
          summary: expect.objectContaining({ label: 'happy' }),
        }),
      );
    });
  });

  test('lists connected users across tenants for background sync', async () => {
    const secondUserId = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 60_000);

    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await mongoose.models.Token.create({
        userId,
        identifier: 'spotify:refresh',
        token: 'encrypted-a',
        expiresAt,
      });
    });
    await tenantStorage.run({ tenantId: 'tenant-b', userId: secondUserId.toString() }, async () => {
      await mongoose.models.Token.create({
        userId: secondUserId,
        identifier: 'spotify:refresh',
        token: 'encrypted-b',
        expiresAt,
      });
    });
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await mongoose.models.Token.create({
        userId,
        identifier: 'spotify',
        token: 'access-token',
        expiresAt,
      });
    });

    const users = await runAsSystem(() => methods.listSpotifySyncUsers());

    expect(users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId, tenantId: 'tenant-a' }),
        expect.objectContaining({ userId: secondUserId, tenantId: 'tenant-b' }),
      ]),
    );
    expect(users).toHaveLength(2);
  });

  test('stores newest sync runs first for the current user', async () => {
    await tenantStorage.run({ tenantId: 'tenant-a', userId: userId.toString() }, async () => {
      await methods.createSpotifySyncLog({
        userId,
        source: 'scheduled',
        status: 'success',
        imported: 2,
        existing: 48,
        fetched: 50,
      });
      await new Promise((resolve) => setTimeout(resolve, 2));
      await methods.createSpotifySyncLog({
        userId,
        source: 'manual',
        status: 'success',
        imported: 0,
        existing: 50,
        fetched: 50,
      });

      const logs = await methods.getSpotifySyncLogs({ userId });
      expect(logs).toHaveLength(2);
      expect(logs[0]).toEqual(
        expect.objectContaining({
          source: 'manual',
          imported: 0,
          existing: 50,
        }),
      );
      expect(logs[1]).toEqual(
        expect.objectContaining({
          source: 'scheduled',
          imported: 2,
          existing: 48,
        }),
      );
    });
  });
});
