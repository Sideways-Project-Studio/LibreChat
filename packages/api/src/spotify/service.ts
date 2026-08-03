import axios from 'axios';
import {
  logger,
  encryptV2,
  decryptV2,
  type TokenMethods,
  type SpotifyListenInput,
} from '@librechat/data-schemas';
import { createSSRFSafeAgents } from '~/auth';
import { logAxiosError } from '~/utils';

const SPOTIFY_ACCOUNTS_URL = 'https://accounts.spotify.com';
const SPOTIFY_API_URL = 'https://api.spotify.com/v1';
const SPOTIFY_TOKEN_IDENTIFIER = 'spotify';
const SPOTIFY_REFRESH_IDENTIFIER = 'spotify:refresh';
const REFRESH_TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;
export const SPOTIFY_RECENT_LIMIT = 50;

const spotifyAgents = createSSRFSafeAgents();

interface SpotifyTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  expires_in: number;
  refresh_token?: string;
}

interface SpotifyImage {
  url: string;
}

interface SpotifyArtist {
  id: string;
  name: string;
}

interface SpotifyTrack {
  id: string | null;
  name: string;
  duration_ms: number;
  explicit: boolean;
  is_local: boolean;
  external_urls: {
    spotify?: string;
  };
  artists: SpotifyArtist[];
  album: {
    id: string;
    name: string;
    images: SpotifyImage[];
  };
}

interface SpotifyRecentItem {
  track: SpotifyTrack;
  played_at: string;
  context: {
    type: string;
    uri: string;
  } | null;
}

interface SpotifyRecentResponse {
  items: SpotifyRecentItem[];
}

export interface SpotifyTokenDependencies {
  findToken: TokenMethods['findToken'];
  createToken: TokenMethods['createToken'];
  updateToken: TokenMethods['updateToken'];
  deleteTokens: TokenMethods['deleteTokens'];
}

function getSpotifyConfig(): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} | null {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  const serverDomain = process.env.DOMAIN_SERVER?.replace(/\/$/, '');
  const redirectUri =
    process.env.SPOTIFY_REDIRECT_URI?.trim() ||
    (serverDomain ? `${serverDomain}/api/spotify/oauth/callback` : '');

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  return { clientId, clientSecret, redirectUri };
}

export function isSpotifyConfigured(): boolean {
  return getSpotifyConfig() != null;
}

function getBasicAuthorization(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
}

async function requestTokens(params: URLSearchParams): Promise<SpotifyTokenResponse> {
  const config = getSpotifyConfig();
  if (!config) {
    throw new Error('Spotify integration is not configured');
  }

  try {
    const response = await axios.post<SpotifyTokenResponse>(
      `${SPOTIFY_ACCOUNTS_URL}/api/token`,
      params.toString(),
      {
        headers: {
          Authorization: getBasicAuthorization(config.clientId, config.clientSecret),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        maxRedirects: 0,
        proxy: false,
        httpAgent: spotifyAgents.httpAgent,
        httpsAgent: spotifyAgents.httpsAgent,
      },
    );
    return response.data;
  } catch (error) {
    logAxiosError({ message: 'Spotify token request failed', error });
    throw new Error('Spotify authorization failed');
  }
}

async function storeToken(
  deps: SpotifyTokenDependencies,
  token: string,
  userId: string,
  identifier: string,
  expiresIn: number,
  type: string,
): Promise<void> {
  const encryptedToken = await encryptV2(token);
  const tokenData = {
    userId,
    identifier,
    token: encryptedToken,
    expiresIn,
    type,
  };
  const existing = await deps.findToken({ userId, identifier });

  if (existing) {
    await deps.updateToken({ userId, identifier }, tokenData);
    return;
  }

  await deps.createToken(tokenData);
}

async function storeTokenResponse(
  deps: SpotifyTokenDependencies,
  userId: string,
  tokens: SpotifyTokenResponse,
): Promise<void> {
  await storeToken(
    deps,
    tokens.access_token,
    userId,
    SPOTIFY_TOKEN_IDENTIFIER,
    tokens.expires_in,
    'spotify_oauth',
  );

  if (tokens.refresh_token) {
    await storeToken(
      deps,
      tokens.refresh_token,
      userId,
      SPOTIFY_REFRESH_IDENTIFIER,
      REFRESH_TOKEN_TTL_SECONDS,
      'spotify_oauth_refresh',
    );
  }
}

export function createSpotifyAuthorizationUrl(state: string): string {
  const config = getSpotifyConfig();
  if (!config) {
    throw new Error('Spotify integration is not configured');
  }

  const query = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: config.redirectUri,
    scope: 'user-read-recently-played',
    state,
  });

  return `${SPOTIFY_ACCOUNTS_URL}/authorize?${query.toString()}`;
}

export async function exchangeSpotifyCode(
  deps: SpotifyTokenDependencies,
  userId: string,
  code: string,
): Promise<void> {
  const config = getSpotifyConfig();
  if (!config) {
    throw new Error('Spotify integration is not configured');
  }

  const tokens = await requestTokens(
    new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: config.redirectUri,
    }),
  );
  await storeTokenResponse(deps, userId, tokens);
}

export async function hasSpotifyConnection(
  deps: SpotifyTokenDependencies,
  userId: string,
): Promise<boolean> {
  const refreshToken = await deps.findToken({
    userId,
    identifier: SPOTIFY_REFRESH_IDENTIFIER,
  });
  return refreshToken != null;
}

async function refreshSpotifyAccessToken(
  deps: SpotifyTokenDependencies,
  userId: string,
): Promise<string> {
  const storedRefreshToken = await deps.findToken({
    userId,
    identifier: SPOTIFY_REFRESH_IDENTIFIER,
  });
  if (!storedRefreshToken) {
    throw new Error('Spotify connection has expired');
  }

  const refreshToken = await decryptV2(storedRefreshToken.token);
  const tokens = await requestTokens(
    new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  );
  await storeTokenResponse(deps, userId, tokens);
  return tokens.access_token;
}

export async function getSpotifyAccessToken(
  deps: SpotifyTokenDependencies,
  userId: string,
): Promise<string> {
  const storedAccessToken = await deps.findToken({
    userId,
    identifier: SPOTIFY_TOKEN_IDENTIFIER,
  });
  const isValid =
    storedAccessToken?.expiresAt != null &&
    new Date(storedAccessToken.expiresAt).getTime() > Date.now() + 30_000;

  if (storedAccessToken && isValid) {
    return decryptV2(storedAccessToken.token);
  }

  return refreshSpotifyAccessToken(deps, userId);
}

export async function disconnectSpotify(
  deps: SpotifyTokenDependencies,
  userId: string,
): Promise<void> {
  await Promise.all([
    deps.deleteTokens({ userId, identifier: SPOTIFY_TOKEN_IDENTIFIER }),
    deps.deleteTokens({ userId, identifier: SPOTIFY_REFRESH_IDENTIFIER }),
  ]);
}

function normalizeRecentItem(item: SpotifyRecentItem): SpotifyListenInput | null {
  const track = item.track;
  if (!track.id || track.is_local) {
    return null;
  }

  return {
    spotifyTrackId: track.id,
    trackName: track.name,
    artists: track.artists.map(({ id, name }) => ({ id, name })),
    album: {
      id: track.album.id,
      name: track.album.name,
      imageUrl: track.album.images[0]?.url,
    },
    durationMs: track.duration_ms,
    explicit: track.explicit,
    externalUrl: track.external_urls.spotify,
    playedAt: new Date(item.played_at),
    context: item.context
      ? {
          type: item.context.type,
          uri: item.context.uri,
        }
      : undefined,
  };
}

export async function fetchSpotifyRecentListens(
  deps: SpotifyTokenDependencies,
  userId: string,
  since: Date,
): Promise<{ listens: SpotifyListenInput[]; available: number }> {
  const requestRecent = async (accessToken: string) =>
    axios.get<SpotifyRecentResponse>(`${SPOTIFY_API_URL}/me/player/recently-played`, {
      params: { limit: SPOTIFY_RECENT_LIMIT },
      headers: { Authorization: `Bearer ${accessToken}` },
      maxRedirects: 0,
      proxy: false,
      httpAgent: spotifyAgents.httpAgent,
      httpsAgent: spotifyAgents.httpsAgent,
    });

  let accessToken = await getSpotifyAccessToken(deps, userId);

  try {
    let response;
    try {
      response = await requestRecent(accessToken);
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) {
        throw error;
      }
      accessToken = await refreshSpotifyAccessToken(deps, userId);
      response = await requestRecent(accessToken);
    }

    const listens: SpotifyListenInput[] = [];

    for (const item of response.data.items) {
      const normalized = normalizeRecentItem(item);
      if (normalized && normalized.playedAt >= since) {
        listens.push(normalized);
      }
    }

    return { listens, available: response.data.items.length };
  } catch (error) {
    logger.error('[Spotify] Failed to fetch recent listens');
    logAxiosError({ message: 'Spotify recently played request failed', error });
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      throw new Error('Spotify authorization expired. Disconnect and connect again.');
    }
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      throw new Error(
        'Spotify denied access. Confirm Web API access and that your account is an authorized user.',
      );
    }
    if (axios.isAxiosError(error) && error.response?.status === 500) {
      throw new Error(
        'Spotify returned a server error for recently played. Disconnect, reconnect, and confirm the app owner has Premium.',
      );
    }
    throw new Error('Unable to fetch recent Spotify listens');
  }
}
