import {
  logger,
  runAsSystem,
  tenantStorage,
  type SpotifyMethods,
  type TokenMethods,
} from '@librechat/data-schemas';
import { fetchSpotifyRecentListens, isSpotifyConfigured } from './service';
import { enrichSpotifyVibes } from './vibe';
import { registerShutdownTask } from '~/app/shutdown';

const DEFAULT_INTERVAL_MINUTES = 15;
const MIN_INTERVAL_MINUTES = 5;
const MAX_INTERVAL_MINUTES = 60;
const STARTUP_DELAY_MS = 10_000;

export interface SpotifySyncDependencies
  extends Pick<TokenMethods, 'findToken' | 'createToken' | 'updateToken' | 'deleteTokens'>,
    Pick<
      SpotifyMethods,
      | 'listSpotifySyncUsers'
      | 'upsertSpotifyListens'
      | 'createSpotifySyncLog'
      | 'getSpotifyVibes'
      | 'upsertSpotifyVibe'
    > {}

export interface SpotifySyncScheduler {
  runOnce: () => Promise<void>;
  stop: () => void;
}

function getIntervalMinutes(): number {
  const parsed = Number(process.env.SPOTIFY_SYNC_INTERVAL_MINUTES);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_INTERVAL_MINUTES;
  }
  return Math.min(MAX_INTERVAL_MINUTES, Math.max(MIN_INTERVAL_MINUTES, Math.floor(parsed)));
}

function isEnabled(): boolean {
  return process.env.SPOTIFY_SYNC_ENABLED?.trim().toLowerCase() !== 'false';
}

export function startSpotifySyncScheduler(deps: SpotifySyncDependencies): SpotifySyncScheduler {
  let stopped = false;
  let running = false;
  let timer: NodeJS.Timeout | undefined;
  const intervalMinutes = getIntervalMinutes();

  const runOnce = async (): Promise<void> => {
    if (stopped || running || !isEnabled() || !isSpotifyConfigured()) {
      return;
    }

    running = true;
    try {
      const users = await runAsSystem(() => deps.listSpotifySyncUsers());
      let imported = 0;
      let failed = 0;

      for (const user of users) {
        const userId = user.userId.toString();
        try {
          const result = await tenantStorage.run({ tenantId: user.tenantId, userId }, async () => {
            const { listens } = await fetchSpotifyRecentListens(deps, userId, new Date(0));
            const writeResult = await deps.upsertSpotifyListens({ userId, listens });
            const vibeResult = await enrichSpotifyVibes(deps, userId, listens);
            await deps.createSpotifySyncLog({
              userId,
              source: 'scheduled',
              status: 'success',
              imported: writeResult.imported,
              existing: writeResult.existing,
              fetched: listens.length,
              ...vibeResult,
            });
            return writeResult;
          });
          imported += result.imported;
        } catch (error) {
          failed += 1;
          logger.error('[SpotifySync] User sync failed:', error);
          const message = error instanceof Error ? error.message : 'Scheduled Spotify sync failed';
          await tenantStorage
            .run({ tenantId: user.tenantId, userId }, async () =>
              deps.createSpotifySyncLog({
                userId,
                source: 'scheduled',
                status: 'error',
                error: message,
              }),
            )
            .catch((logError) =>
              logger.error('[SpotifySync] Failed to record sync log:', logError),
            );
        }
      }

      logger.info(
        `[SpotifySync] Completed users=${users.length} imported=${imported} failed=${failed}`,
      );
    } catch (error) {
      logger.error('[SpotifySync] Scheduled run failed:', error);
    } finally {
      running = false;
    }
  };

  const scheduleNext = (delayMs: number) => {
    if (stopped) {
      return;
    }
    timer = setTimeout(async () => {
      await runOnce();
      scheduleNext(intervalMinutes * 60_000);
    }, delayMs);
    timer.unref?.();
  };

  const scheduler: SpotifySyncScheduler = {
    runOnce,
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    },
  };

  if (!isEnabled()) {
    logger.info('[SpotifySync] Scheduler disabled');
  } else if (!isSpotifyConfigured()) {
    logger.info('[SpotifySync] Scheduler waiting for Spotify configuration');
  } else {
    logger.info(`[SpotifySync] Scheduler enabled interval=${intervalMinutes}m`);
    scheduleNext(STARTUP_DELAY_MS);
  }

  registerShutdownTask('spotify sync scheduler', scheduler.stop);
  return scheduler;
}
