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
});
