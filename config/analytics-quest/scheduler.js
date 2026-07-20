const mongoose = require('mongoose');
const { getAnalyticsQuestService } = require('./service');

const DEFAULT_TIMEZONE = process.env.TZ || 'Australia/Sydney';
const DEFAULT_AT = '23:59';

/**
 * @param {string} timeZone
 * @param {Date} [date]
 * @returns {{ year: string, month: string, day: string, hour: string, minute: string, second: string }}
 */
function getZonedParts(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === '24' ? '00' : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Approximate UTC millis for a civil time in a timezone.
 * @param {string} timeZone
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @param {number} hour
 * @param {number} minute
 */
function zonedTimeToUtcMs(timeZone, year, month, day, hour, minute) {
  let guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 3; i += 1) {
    const parts = getZonedParts(timeZone, new Date(guess));
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
    guess += targetAsUtc - asUtc;
  }
  return guess;
}

/**
 * @param {string} value
 * @returns {{ hour: number, minute: number }}
 */
function parseClockTime(value) {
  const match = typeof value === 'string' ? value.trim().match(/^(\d{1,2}):(\d{2})$/) : null;
  if (!match) {
    return { hour: 23, minute: 59 };
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) {
    return { hour: 23, minute: 59 };
  }
  return { hour, minute };
}

/**
 * @param {string} timeZone
 * @param {number} hour
 * @param {number} minute
 * @param {Date} [now]
 */
function msUntilNextLocalTime(timeZone, hour, minute, now = new Date()) {
  const parts = getZonedParts(timeZone, now);
  let target = zonedTimeToUtcMs(
    timeZone,
    Number(parts.year),
    Number(parts.month),
    Number(parts.day),
    hour,
    minute,
  );

  if (target <= now.getTime()) {
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowParts = getZonedParts(timeZone, tomorrow);
    target = zonedTimeToUtcMs(
      timeZone,
      Number(tomorrowParts.year),
      Number(tomorrowParts.month),
      Number(tomorrowParts.day),
      hour,
      minute,
    );
  }

  // If still not after now (DST edge), advance calendar day via local parts
  if (target <= now.getTime()) {
    const localMidnight = zonedTimeToUtcMs(
      timeZone,
      Number(parts.year),
      Number(parts.month),
      Number(parts.day),
      0,
      0,
    );
    const nextDay = new Date(localMidnight + 36 * 60 * 60 * 1000);
    const nextParts = getZonedParts(timeZone, nextDay);
    target = zonedTimeToUtcMs(
      timeZone,
      Number(nextParts.year),
      Number(nextParts.month),
      Number(nextParts.day),
      hour,
      minute,
    );
  }

  return Math.max(1000, target - now.getTime());
}

/**
 * @param {string} timeZone
 * @param {Date} [now]
 */
function formatLocalDate(timeZone, now = new Date()) {
  const parts = getZonedParts(timeZone, now);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * @param {string} date YYYY-MM-DD
 * @param {string} timezone
 * @returns {Promise<string[]>}
 */
async function findUsersWithChatsOnDate(date, timezone) {
  const Message = mongoose.models.Message;
  if (!Message) {
    return [];
  }

  const rows = await Message.aggregate([
    {
      $match: {
        isTemporary: { $ne: true },
      },
    },
    {
      $addFields: {
        localDate: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$createdAt',
            timezone,
          },
        },
      },
    },
    {
      $match: {
        localDate: date,
      },
    },
    {
      $group: {
        _id: '$user',
      },
    },
  ]);

  return rows
    .map((row) => (row?._id != null ? String(row._id) : null))
    .filter((userId) => Boolean(userId));
}

/**
 * @param {{
 *   repoRoot: string,
 *   timezone?: string,
 *   at?: string,
 *   enabled?: boolean,
 *   logger?: { info: Function, warn: Function, error: Function },
 *   registerShutdownTask?: (name: string, fn: () => void) => void,
 * }} options
 */
function startAnalyticsAutoAnalyzeScheduler(options) {
  const {
    repoRoot,
    timezone = DEFAULT_TIMEZONE,
    at = process.env.ANALYTICS_AUTO_ANALYZE_AT || DEFAULT_AT,
    enabled = true,
    logger = console,
    registerShutdownTask,
  } = options;

  if (!enabled) {
    logger.info?.('[analytics-auto] Scheduler disabled');
    return { stop: () => {} };
  }

  const { hour, minute } = parseClockTime(at);
  const questService = getAnalyticsQuestService(repoRoot);
  let stopped = false;
  let timer;

  const scheduleNext = () => {
    if (stopped) {
      return;
    }
    const delayMs = msUntilNextLocalTime(timezone, hour, minute);
    const nextAt = new Date(Date.now() + delayMs).toISOString();
    logger.info?.(
      `[analytics-auto] Next run at local ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${timezone} (in ${Math.round(delayMs / 1000)}s, ~${nextAt})`,
    );
    timer = setTimeout(() => {
      void tick();
    }, delayMs);
    timer.unref?.();
  };

  const tick = async () => {
    if (stopped) {
      return;
    }

    const date = formatLocalDate(timezone);
    try {
      const userIds = await findUsersWithChatsOnDate(date, timezone);
      logger.info?.(
        `[analytics-auto] Enqueuing analyze for ${userIds.length} user(s) on ${date} (${timezone})`,
      );

      for (const userId of userIds) {
        if (!questService.normalizeUserId(userId)) {
          continue;
        }
        const result = questService.enqueueQuest({
          type: 'analyze',
          date,
          user: userId,
          timezone,
          source: 'nightly',
          skipIfAnalyzed: true,
        });
        if (result?.skipped) {
          logger.info?.(
            `[analytics-auto] Skip ${userId} ${date}: ${result.reason || 'already_analyzed'}`,
          );
        }
      }
    } catch (error) {
      logger.error?.('[analytics-auto] Nightly run failed', error);
    }

    scheduleNext();
  };

  const scheduler = {
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    },
    /** @internal test helper */
    runOnce: tick,
    formatLocalDate: () => formatLocalDate(timezone),
  };

  scheduleNext();

  if (typeof registerShutdownTask === 'function') {
    registerShutdownTask('analytics auto-analyze scheduler', () => {
      scheduler.stop();
    });
  }

  return scheduler;
}

module.exports = {
  startAnalyticsAutoAnalyzeScheduler,
  findUsersWithChatsOnDate,
  formatLocalDate,
  msUntilNextLocalTime,
  parseClockTime,
  getZonedParts,
};
