import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { tenantStorage } from '~/config/tenantContext';
import { createSpotifyListenModel } from '~/models/spotify';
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
});
