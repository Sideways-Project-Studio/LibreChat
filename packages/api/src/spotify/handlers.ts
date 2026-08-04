import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import {
  logger,
  getTenantId,
  tenantStorage,
  type SpotifyMethods,
  type TokenMethods,
} from '@librechat/data-schemas';
import type { Request, Response } from 'express';
import {
  createSpotifyAuthorizationUrl,
  disconnectSpotify,
  exchangeSpotifyCode,
  fetchSpotifyRecentListens,
  hasSpotifyConnection,
  isSpotifyConfigured,
  SPOTIFY_RECENT_LIMIT,
  type SpotifyTokenDependencies,
} from './service';
import { enrichSpotifyVibes } from './vibe';
import { setOAuthCsrfCookie, validateOAuthCsrf, validateOAuthSession } from '~/oauth/csrf';

const DEFAULT_HOURS = 24;
const MIN_HOURS = 1;
const MAX_HOURS = 168;
const ANALYSIS_LISTEN_LIMIT = 500;
const MAX_ANALYSIS_RANGE_MS = 25 * 60 * 60 * 1000;
const OAUTH_COOKIE_PATH = '/api/spotify';
const OAUTH_AUDIENCE = 'librechat-spotify';

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
  };
}

interface SpotifyState {
  userId: string;
  tenantId?: string;
  nonce: string;
}

export interface SpotifyHandlerDependencies
  extends Pick<TokenMethods, 'findToken' | 'createToken' | 'updateToken' | 'deleteTokens'>,
    Pick<
      SpotifyMethods,
      | 'upsertSpotifyListens'
      | 'getSpotifyListens'
      | 'createSpotifySyncLog'
      | 'getSpotifySyncLogs'
      | 'getSpotifyVibes'
      | 'upsertSpotifyVibe'
    > {}

function getUserId(req: AuthenticatedRequest): string {
  if (!req.user?.id) {
    throw new Error('Authenticated user is required');
  }
  return req.user.id;
}

function parseHours(value: unknown, fallback = DEFAULT_HOURS): number | null {
  if (value == null || value === '') {
    return fallback;
  }
  const hours = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(hours) || hours < MIN_HOURS || hours > MAX_HOURS) {
    return null;
  }
  return hours;
}

function parseAnalysisRange(
  startValue: unknown,
  endValue: unknown,
): { start: Date; end: Date } | null {
  if (typeof startValue !== 'string' || typeof endValue !== 'string') {
    return null;
  }
  const start = new Date(startValue);
  const end = new Date(endValue);
  const duration = end.getTime() - start.getTime();
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    duration <= 0 ||
    duration > MAX_ANALYSIS_RANGE_MS
  ) {
    return null;
  }
  return { start, end };
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required for Spotify OAuth');
  }
  return secret;
}

function createState(userId: string): string {
  const payload: SpotifyState = {
    userId,
    tenantId: getTenantId(),
    nonce: crypto.randomUUID(),
  };
  return jwt.sign(payload, getJwtSecret(), {
    audience: OAUTH_AUDIENCE,
    expiresIn: '10m',
  });
}

function verifyState(state: string): SpotifyState {
  const decoded = jwt.verify(state, getJwtSecret(), {
    audience: OAUTH_AUDIENCE,
  });
  if (
    typeof decoded === 'string' ||
    typeof decoded.userId !== 'string' ||
    typeof decoded.nonce !== 'string'
  ) {
    throw new Error('Invalid Spotify OAuth state');
  }
  return {
    userId: decoded.userId,
    tenantId: typeof decoded.tenantId === 'string' ? decoded.tenantId : undefined,
    nonce: decoded.nonce,
  };
}

function getClientRedirect(path: 'success' | 'error', message?: string): string {
  const clientDomain = process.env.DOMAIN_CLIENT?.replace(/\/$/, '') || '';
  const query =
    path === 'success'
      ? '?serverName=Spotify'
      : `?message=${encodeURIComponent(message || 'Spotify authorization failed')}`;
  return `${clientDomain}/oauth/${path}${query}`;
}

export function createSpotifyHandlers(deps: SpotifyHandlerDependencies): {
  status: (req: AuthenticatedRequest, res: Response) => Promise<void>;
  connect: (req: AuthenticatedRequest, res: Response) => Promise<Response | undefined>;
  callback: (req: Request, res: Response) => Promise<void>;
  disconnect: (req: AuthenticatedRequest, res: Response) => Promise<void>;
  importListens: (req: AuthenticatedRequest, res: Response) => Promise<Response | undefined>;
  listListens: (req: AuthenticatedRequest, res: Response) => Promise<Response | undefined>;
  analyzeListens: (req: AuthenticatedRequest, res: Response) => Promise<Response | undefined>;
  listSyncLogs: (req: AuthenticatedRequest, res: Response) => Promise<void>;
} {
  const tokenDeps: SpotifyTokenDependencies = deps;

  async function status(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const configured = isSpotifyConfigured();
      const connected = configured && (await hasSpotifyConnection(tokenDeps, getUserId(req)));
      res.status(200).json({ configured, connected });
    } catch (error) {
      logger.error('[Spotify] Failed to get connection status', error);
      res.status(500).json({ error: 'Failed to get Spotify connection status' });
    }
  }

  async function connect(req: AuthenticatedRequest, res: Response): Promise<Response | undefined> {
    try {
      if (!isSpotifyConfigured()) {
        return res.status(503).json({ error: 'Spotify integration is not configured' });
      }
      const state = createState(getUserId(req));
      setOAuthCsrfCookie(res, state, OAUTH_COOKIE_PATH);
      res.status(200).json({ authorizationUrl: createSpotifyAuthorizationUrl(state) });
    } catch (error) {
      logger.error('[Spotify] Failed to start OAuth flow', error);
      res.status(500).json({ error: 'Failed to start Spotify authorization' });
    }
  }

  async function callback(req: Request, res: Response): Promise<void> {
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const providerError = typeof req.query.error === 'string' ? req.query.error : '';

    if (
      providerError ||
      !state ||
      !code ||
      !validateOAuthCsrf(req, res, state, OAUTH_COOKIE_PATH)
    ) {
      res.redirect(getClientRedirect('error', providerError || 'Invalid Spotify OAuth callback'));
      return;
    }

    try {
      const payload = verifyState(state);
      if (!validateOAuthSession(req, payload.userId)) {
        throw new Error('Spotify OAuth session mismatch');
      }
      await tenantStorage.run({ tenantId: payload.tenantId, userId: payload.userId }, async () =>
        exchangeSpotifyCode(tokenDeps, payload.userId, code),
      );
      res.redirect(getClientRedirect('success'));
    } catch (error) {
      logger.error('[Spotify] OAuth callback failed', error);
      res.redirect(getClientRedirect('error'));
    }
  }

  async function disconnect(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      await disconnectSpotify(tokenDeps, getUserId(req));
      res.status(200).json({ connected: false });
    } catch (error) {
      logger.error('[Spotify] Failed to disconnect', error);
      res.status(500).json({ error: 'Failed to disconnect Spotify' });
    }
  }

  async function importListens(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<Response | undefined> {
    const hours = parseHours(req.body?.hours);
    if (hours == null) {
      return res.status(400).json({
        error: `Hours must be an integer between ${MIN_HOURS} and ${MAX_HOURS}`,
      });
    }

    const userId = getUserId(req);
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      const { listens, available } = await fetchSpotifyRecentListens(tokenDeps, userId, since);
      const result = await deps.upsertSpotifyListens({ userId, listens });
      const vibeResult = await enrichSpotifyVibes(deps, userId, listens);
      await deps.createSpotifySyncLog({
        userId,
        source: 'manual',
        status: 'success',
        imported: result.imported,
        existing: result.existing,
        fetched: listens.length,
        ...vibeResult,
      });

      res.status(200).json({
        ...result,
        fetched: listens.length,
        hours,
        limited: available === SPOTIFY_RECENT_LIMIT,
      });
    } catch (error) {
      logger.error('[Spotify] Import failed', error);
      const message = error instanceof Error ? error.message : 'Spotify import failed';
      await deps
        .createSpotifySyncLog({
          userId,
          source: 'manual',
          status: 'error',
          error: message,
        })
        .catch((logError) => logger.error('[Spotify] Failed to record import log', logError));
      res.status(502).json({
        error: message,
      });
    }
  }

  async function listListens(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<Response | undefined> {
    const hours = parseHours(req.query.hours, MAX_HOURS);
    if (hours == null) {
      return res.status(400).json({
        error: `Hours must be an integer between ${MIN_HOURS} and ${MAX_HOURS}`,
      });
    }

    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      const listens = await deps.getSpotifyListens({
        userId: getUserId(req),
        since,
        limit: 50,
      });
      res.status(200).json({ listens, hours });
    } catch (error) {
      logger.error('[Spotify] Failed to list listens', error);
      res.status(500).json({ error: 'Failed to load Spotify listening history' });
    }
  }

  async function analyzeListens(
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<Response | undefined> {
    const range = parseAnalysisRange(req.query.start, req.query.end);
    if (!range) {
      return res.status(400).json({
        error: 'Start and end must be valid ISO timestamps spanning no more than one local day',
      });
    }

    try {
      const listens = await deps.getSpotifyListens({
        userId: getUserId(req),
        since: range.start,
        before: range.end,
        limit: ANALYSIS_LISTEN_LIMIT,
        sort: 'asc',
      });
      res.status(200).json({
        listens,
        start: range.start.toISOString(),
        end: range.end.toISOString(),
        limited: listens.length === ANALYSIS_LISTEN_LIMIT,
      });
    } catch (error) {
      logger.error('[Spotify] Failed to analyze listens', error);
      res.status(500).json({ error: 'Failed to load Spotify listening analysis' });
    }
  }

  async function listSyncLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const logs = await deps.getSpotifySyncLogs({
        userId: getUserId(req),
        limit: 3,
      });
      res.status(200).json({ logs });
    } catch (error) {
      logger.error('[Spotify] Failed to list sync logs', error);
      res.status(500).json({ error: 'Failed to load Spotify sync history' });
    }
  }

  return {
    status,
    connect,
    callback,
    disconnect,
    importListens,
    listListens,
    analyzeListens,
    listSyncLogs,
  };
}
