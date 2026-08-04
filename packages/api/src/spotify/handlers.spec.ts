import type { Request, Response } from 'express';
import { createSpotifyHandlers, type SpotifyHandlerDependencies } from './handlers';

function createResponse(): {
  response: Response;
  status: jest.Mock;
  json: jest.Mock;
} {
  const status = jest.fn();
  const json = jest.fn();
  const responseLike = { status, json };
  status.mockReturnValue(responseLike);
  return {
    response: responseLike as Response,
    status,
    json,
  };
}

function createDependencies(): SpotifyHandlerDependencies {
  return {
    findToken: jest.fn(),
    createToken: jest.fn(),
    updateToken: jest.fn(),
    deleteTokens: jest.fn(),
    upsertSpotifyListens: jest.fn(),
    getSpotifyListens: jest.fn(),
    createSpotifySyncLog: jest.fn(),
    getSpotifySyncLogs: jest.fn(),
    getSpotifyVibes: jest.fn().mockResolvedValue([]),
    upsertSpotifyVibe: jest.fn(),
  };
}

describe('Spotify handlers', () => {
  const originalEnvironment = process.env;

  beforeEach(() => {
    process.env = { ...originalEnvironment };
    delete process.env.SPOTIFY_CLIENT_ID;
    delete process.env.SPOTIFY_CLIENT_SECRET;
  });

  afterAll(() => {
    process.env = originalEnvironment;
  });

  test('rejects an import outside the supported hours range', async () => {
    const deps = createDependencies();
    const handlers = createSpotifyHandlers(deps);
    const request = {
      body: { hours: 0 },
      user: { id: '507f1f77bcf86cd799439011' },
    } as Request & { user: { id: string } };
    const { response, status, json } = createResponse();

    await handlers.importListens(request, response);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: 'Hours must be an integer between 1 and 168',
    });
    expect(deps.upsertSpotifyListens).not.toHaveBeenCalled();
  });

  test('reports when Spotify credentials are not configured', async () => {
    const handlers = createSpotifyHandlers(createDependencies());
    const request = {
      user: { id: '507f1f77bcf86cd799439011' },
    } as Request & { user: { id: string } };
    const { response, status, json } = createResponse();

    await handlers.status(request, response);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ configured: false, connected: false });
  });

  test('loads a selected local day in ascending timestamp order', async () => {
    const deps = createDependencies();
    (deps.getSpotifyListens as jest.Mock).mockResolvedValue([]);
    const handlers = createSpotifyHandlers(deps);
    const request = {
      query: {
        start: '2026-08-02T14:00:00.000Z',
        end: '2026-08-03T14:00:00.000Z',
      },
      user: { id: '507f1f77bcf86cd799439011' },
    } as unknown as Request & { user: { id: string } };
    const { response, status, json } = createResponse();

    await handlers.analyzeListens(request, response);

    expect(deps.getSpotifyListens).toHaveBeenCalledWith({
      userId: '507f1f77bcf86cd799439011',
      since: new Date('2026-08-02T14:00:00.000Z'),
      before: new Date('2026-08-03T14:00:00.000Z'),
      limit: 500,
      sort: 'asc',
    });
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({
      listens: [],
      start: '2026-08-02T14:00:00.000Z',
      end: '2026-08-03T14:00:00.000Z',
      limited: false,
    });
  });

  test.each([
    [{ start: 'not-a-date', end: '2026-08-03T14:00:00.000Z' }],
    [{ start: '2026-08-03T14:00:00.000Z', end: '2026-08-02T14:00:00.000Z' }],
    [{ start: '2026-08-01T00:00:00.000Z', end: '2026-08-03T00:00:00.000Z' }],
  ])('rejects an invalid analysis range', async (query) => {
    const deps = createDependencies();
    const handlers = createSpotifyHandlers(deps);
    const request = {
      query,
      user: { id: '507f1f77bcf86cd799439011' },
    } as unknown as Request & { user: { id: string } };
    const { response, status } = createResponse();

    await handlers.analyzeListens(request, response);

    expect(status).toHaveBeenCalledWith(400);
    expect(deps.getSpotifyListens).not.toHaveBeenCalled();
  });
});
