import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Music2, History, ExternalLink, RefreshCw, Unplug } from 'lucide-react';
import { useMediaQuery, useToastContext } from '@librechat/client';
import type { SpotifyListen, SpotifySyncLog } from 'librechat-data-provider';
import {
  useSpotifyStatusQuery,
  useSpotifyListensQuery,
  useSpotifyAnalysisQuery,
  useSpotifySyncLogsQuery,
  useSpotifyImportMutation,
  useSpotifyConnectMutation,
  useSpotifyDisconnectMutation,
} from '~/data-provider';
import ListeningAnalysisChart from './ListeningAnalysisChart';
import OpenSidebar from '~/components/Chat/Menus/OpenSidebar';
import { useLocalize } from '~/hooks';

const DEFAULT_HOURS = 24;
const MIN_HOURS = 1;
const MAX_HOURS = 168;

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalDayRange(dateValue: string): { start: string; end: string } {
  const [year, month, day] = dateValue.split('-').map(Number);
  const start = new Date(year, month - 1, day);
  const end = new Date(year, month - 1, day + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export default function SpotifyView() {
  const localize = useLocalize();
  const { showToast } = useToastContext();
  const [hours, setHours] = useState(DEFAULT_HOURS);
  const [selectedDate, setSelectedDate] = useState(() => formatDateInput(new Date()));
  const analysisRange = useMemo(() => getLocalDayRange(selectedDate), [selectedDate]);
  const popupRef = useRef<Window | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const statusQuery = useSpotifyStatusQuery();
  const listensQuery = useSpotifyListensQuery(hours, statusQuery.data?.connected === true);
  const analysisQuery = useSpotifyAnalysisQuery(
    analysisRange,
    statusQuery.data?.connected === true,
  );
  const syncLogsQuery = useSpotifySyncLogsQuery(statusQuery.data?.connected === true);
  const connectMutation = useSpotifyConnectMutation();
  const disconnectMutation = useSpotifyDisconnectMutation();
  const importMutation = useSpotifyImportMutation();

  const stopPopupPolling = useCallback(() => {
    if (popupTimerRef.current != null) {
      window.clearInterval(popupTimerRef.current);
      popupTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPopupPolling();
      popupRef.current?.close();
    };
  }, [stopPopupPolling]);

  const connect = async () => {
    try {
      const { authorizationUrl } = await connectMutation.mutateAsync();
      const popup = window.open(
        authorizationUrl,
        'spotify-oauth',
        'popup=yes,width=520,height=720',
      );
      if (!popup) {
        showToast({ status: 'error', message: localize('com_spotify_popup_blocked') });
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      popupTimerRef.current = window.setInterval(() => {
        if (!popup.closed) {
          return;
        }
        stopPopupPolling();
        popupRef.current = null;
        statusQuery.refetch();
      }, 500);
    } catch {
      showToast({ status: 'error', message: localize('com_spotify_connect_error') });
    }
  };

  const disconnect = async () => {
    try {
      await disconnectMutation.mutateAsync();
      showToast({ status: 'success', message: localize('com_spotify_disconnected') });
    } catch {
      showToast({ status: 'error', message: localize('com_spotify_disconnect_error') });
    }
  };

  const importListens = async () => {
    try {
      const result = await importMutation.mutateAsync({ hours });
      showToast({
        status: 'success',
        message: localize('com_spotify_import_result', {
          imported: result.imported,
          existing: result.existing,
        }),
      });
    } catch {
      showToast({ status: 'error', message: localize('com_spotify_import_error') });
    }
  };

  const isBusy =
    connectMutation.isLoading || disconnectMutation.isLoading || importMutation.isLoading;

  return (
    <main className="flex h-full w-full flex-col overflow-y-auto bg-presentation">
      <MobileSidebarToggle />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 md:px-8">
        <header className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-green-500/15 p-3 text-green-600 dark:text-green-400">
              <Music2 aria-hidden="true" className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-text-primary">
                {localize('com_spotify_title')}
              </h1>
              <p className="text-sm text-text-secondary">{localize('com_spotify_description')}</p>
            </div>
          </div>
        </header>

        {statusQuery.isLoading && <DashboardMessage text={localize('com_ui_loading')} />}

        {statusQuery.isError && (
          <DashboardMessage text={localize('com_spotify_status_error')} tone="error" />
        )}

        {statusQuery.data && !statusQuery.data.configured && (
          <DashboardMessage text={localize('com_spotify_not_configured')} tone="warning" />
        )}

        {statusQuery.data?.configured && !statusQuery.data.connected && (
          <section className="rounded-2xl border border-border-light bg-surface-primary p-6">
            <h2 className="text-lg font-medium text-text-primary">
              {localize('com_spotify_connect_heading')}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-text-secondary">
              {localize('com_spotify_connect_description')}
            </p>
            <button
              type="button"
              disabled={isBusy}
              onClick={connect}
              className="mt-5 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {localize('com_spotify_connect')}
            </button>
          </section>
        )}

        {statusQuery.data?.connected && (
          <>
            <section className="flex flex-col gap-4 rounded-2xl border border-border-light bg-surface-primary p-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <label
                  htmlFor="spotify-hours"
                  className="block text-sm font-medium text-text-primary"
                >
                  {localize('com_spotify_hours_label')}
                </label>
                <p className="mt-1 text-xs text-text-secondary">
                  {localize('com_spotify_limit_notice')}
                </p>
                <input
                  id="spotify-hours"
                  type="number"
                  min={MIN_HOURS}
                  max={MAX_HOURS}
                  value={hours}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isInteger(value)) {
                      setHours(Math.min(Math.max(value, MIN_HOURS), MAX_HOURS));
                    }
                  }}
                  className="mt-3 w-28 rounded-lg border border-border-medium bg-surface-secondary px-3 py-2 text-text-primary"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={importListens}
                  className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-4 w-4 ${importMutation.isLoading ? 'animate-spin' : ''}`}
                  />
                  {localize('com_spotify_import')}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={disconnect}
                  className="inline-flex items-center gap-2 rounded-lg border border-border-medium px-4 py-2 text-sm font-medium text-text-primary hover:bg-surface-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Unplug aria-hidden="true" className="h-4 w-4" />
                  {localize('com_spotify_disconnect')}
                </button>
              </div>
            </section>

            <section
              aria-labelledby="spotify-analysis-heading"
              className="rounded-2xl border border-border-light bg-surface-primary p-5"
            >
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2
                    id="spotify-analysis-heading"
                    className="text-lg font-medium text-text-primary"
                  >
                    {localize('com_spotify_analysis_heading')}
                  </h2>
                  <p className="mt-1 text-sm text-text-secondary">
                    {localize('com_spotify_analysis_description')}
                  </p>
                </div>
                <div className="shrink-0">
                  <label
                    htmlFor="spotify-analysis-date"
                    className="block text-xs font-medium text-text-primary"
                  >
                    {localize('com_spotify_analysis_date')}
                  </label>
                  <input
                    id="spotify-analysis-date"
                    type="date"
                    max={formatDateInput(new Date())}
                    value={selectedDate}
                    onChange={(event) => {
                      if (event.target.value) {
                        setSelectedDate(event.target.value);
                      }
                    }}
                    className="mt-1 rounded-lg border border-border-medium bg-surface-secondary px-3 py-2 text-sm text-text-primary"
                  />
                </div>
              </div>

              {analysisQuery.isLoading && (
                <p className="text-sm text-text-secondary">{localize('com_ui_loading')}</p>
              )}
              {analysisQuery.isError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {localize('com_spotify_analysis_error')}
                </p>
              )}
              {analysisQuery.data?.listens.length === 0 && (
                <p className="rounded-xl border border-border-medium bg-surface-secondary p-5 text-sm text-text-secondary">
                  {localize('com_spotify_analysis_empty')}
                </p>
              )}
              {analysisQuery.data && analysisQuery.data.listens.length > 0 && (
                <ListeningAnalysisChart
                  listens={analysisQuery.data.listens}
                  start={analysisQuery.data.start}
                  end={analysisQuery.data.end}
                  limited={analysisQuery.data.limited}
                />
              )}
            </section>

            <section
              aria-labelledby="spotify-sync-history-heading"
              className="rounded-2xl border border-border-light bg-surface-primary p-5"
            >
              <div className="mb-3 flex items-center gap-2">
                <History aria-hidden="true" className="h-4 w-4 text-text-secondary" />
                <h2
                  id="spotify-sync-history-heading"
                  className="text-base font-medium text-text-primary"
                >
                  {localize('com_spotify_sync_history')}
                </h2>
              </div>
              {syncLogsQuery.isLoading && (
                <p className="text-sm text-text-secondary">{localize('com_ui_loading')}</p>
              )}
              {syncLogsQuery.isError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {localize('com_spotify_sync_history_error')}
                </p>
              )}
              {syncLogsQuery.data?.logs.length === 0 && (
                <p className="text-sm text-text-secondary">
                  {localize('com_spotify_sync_history_empty')}
                </p>
              )}
              {syncLogsQuery.data && syncLogsQuery.data.logs.length > 0 && (
                <ol className="divide-y divide-border-light">
                  {syncLogsQuery.data.logs.map((log) => (
                    <SyncLogRow key={log._id} log={log} />
                  ))}
                </ol>
              )}
            </section>

            <section aria-labelledby="spotify-recent-heading">
              <h2
                id="spotify-recent-heading"
                className="mb-3 text-lg font-medium text-text-primary"
              >
                {localize('com_spotify_recent')}
              </h2>
              {listensQuery.isLoading && <DashboardMessage text={localize('com_ui_loading')} />}
              {listensQuery.isError && (
                <DashboardMessage text={localize('com_spotify_history_error')} tone="error" />
              )}
              {listensQuery.data?.listens.length === 0 && (
                <DashboardMessage text={localize('com_spotify_empty')} />
              )}
              {listensQuery.data && listensQuery.data.listens.length > 0 && (
                <ul className="grid gap-3">
                  {listensQuery.data.listens.map((listen) => (
                    <ListenRow key={listen._id} listen={listen} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function SyncLogRow({ log }: { log: SpotifySyncLog }) {
  const localize = useLocalize();
  const syncedAt = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(log.syncedAt));
  const source =
    log.source === 'scheduled'
      ? localize('com_spotify_sync_automatic')
      : localize('com_spotify_sync_manual');

  return (
    <li className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">
          {log.status === 'success'
            ? localize('com_spotify_sync_added', { count: log.imported })
            : localize('com_spotify_sync_failed')}
        </p>
        {log.error && (
          <p className="truncate text-xs text-red-600 dark:text-red-400">{log.error}</p>
        )}
        <p className="text-xs text-text-secondary">{source}</p>
        {log.reccoStats && (
          <p className="text-xs text-text-secondary">
            {localize('com_spotify_provider_stats', {
              provider: 'ReccoBeats',
              matched: log.reccoStats.matched,
              missing: log.reccoStats.missing,
              failed: log.reccoStats.failed,
              skipped: log.reccoStats.skipped,
            })}
          </p>
        )}
        {log.lastFmStats && (
          <p className="text-xs text-text-secondary">
            {localize('com_spotify_provider_stats', {
              provider: 'Last.fm',
              matched: log.lastFmStats.matched,
              missing: log.lastFmStats.missing,
              failed: log.lastFmStats.failed,
              skipped: log.lastFmStats.skipped,
            })}
          </p>
        )}
      </div>
      <time dateTime={log.syncedAt} className="shrink-0 text-right text-xs text-text-secondary">
        {syncedAt}
      </time>
    </li>
  );
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatKey(key: number, mode: number): string {
  const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const note = notes[key] ?? String(key);
  return `${note} ${mode === 1 ? 'Major' : 'Minor'}`;
}

function ListenRow({ listen }: { listen: SpotifyListen }) {
  const localize = useLocalize();
  const playedAt = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(listen.playedAt));
  let vibeLabel = '';
  if (listen.vibe?.summary?.label === 'happy') {
    vibeLabel = localize('com_spotify_vibe_happy');
  } else if (listen.vibe?.summary?.label === 'calm') {
    vibeLabel = localize('com_spotify_vibe_calm');
  } else if (listen.vibe?.summary?.label === 'intense') {
    vibeLabel = localize('com_spotify_vibe_intense');
  } else if (listen.vibe?.summary?.label === 'melancholic') {
    vibeLabel = localize('com_spotify_vibe_melancholic');
  }

  const metrics = listen.vibe?.metrics;
  const lastFm = listen.vibe?.lastFm;
  const tags = listen.vibe?.tags ?? [];
  const hasLastFm =
    tags.length > 0 ||
    lastFm?.listeners != null ||
    lastFm?.playcount != null ||
    Boolean(lastFm?.wikiSummary) ||
    Boolean(lastFm?.url);

  return (
    <li className="rounded-xl border border-border-light bg-surface-primary p-4">
      <div className="flex items-start gap-4">
        {listen.album.imageUrl ? (
          <img
            src={listen.album.imageUrl}
            alt=""
            loading="lazy"
            className="h-14 w-14 shrink-0 rounded-md object-cover"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-surface-secondary">
            <Music2 aria-hidden="true" className="h-5 w-5 text-text-secondary" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-text-primary">{listen.trackName}</p>
              <p className="truncate text-sm text-text-secondary">
                {listen.artists.map((artist) => artist.name).join(', ')}
              </p>
            </div>
            {listen.externalUrl && (
              <a
                href={listen.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-text-secondary hover:text-text-primary"
                aria-label={localize('com_spotify_open_track')}
              >
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </a>
            )}
          </div>

          <div className="mt-3 space-y-2 text-xs text-text-secondary">
            <div>
              <p className="font-medium text-text-primary">
                {localize('com_spotify_section_spotify')}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                  {listen.album.name}
                </span>
                <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                  {formatDuration(listen.durationMs)}
                </span>
                {listen.explicit && (
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_explicit')}
                  </span>
                )}
                {listen.context?.type && (
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {listen.context.type}
                  </span>
                )}
                <span className="rounded-full bg-surface-secondary px-2 py-0.5">{playedAt}</span>
              </div>
            </div>

            {hasLastFm && (
              <div>
                <p className="font-medium text-text-primary">
                  {localize('com_spotify_section_lastfm')}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {lastFm?.listeners != null && (
                    <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-700 dark:text-purple-300">
                      {localize('com_spotify_lastfm_listeners', {
                        count: lastFm.listeners,
                      })}
                    </span>
                  )}
                  {lastFm?.playcount != null && (
                    <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-700 dark:text-purple-300">
                      {localize('com_spotify_lastfm_plays', {
                        count: lastFm.playcount,
                      })}
                    </span>
                  )}
                  {lastFm?.albumTitle && (
                    <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-700 dark:text-purple-300">
                      {lastFm.albumTitle}
                    </span>
                  )}
                  {lastFm?.durationMs != null && lastFm.durationMs > 0 && (
                    <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-700 dark:text-purple-300">
                      {formatDuration(lastFm.durationMs)}
                    </span>
                  )}
                  {tags.map((tag) => (
                    <span
                      key={tag.name}
                      className="rounded-full bg-purple-500/10 px-2 py-0.5 text-purple-700 dark:text-purple-300"
                    >
                      {tag.count > 0 ? `${tag.name} (${tag.count})` : tag.name}
                    </span>
                  ))}
                </div>
                {lastFm?.wikiSummary && (
                  <p className="mt-1 line-clamp-2 text-text-secondary">{lastFm.wikiSummary}</p>
                )}
              </div>
            )}

            {metrics && (
              <div>
                <p className="font-medium text-text-primary">
                  {localize('com_spotify_section_recco')}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {vibeLabel && (
                    <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-green-700 dark:text-green-400">
                      {vibeLabel}
                    </span>
                  )}
                  <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-green-700 dark:text-green-400">
                    {Math.round(metrics.tempo)} BPM
                  </span>
                  <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-green-700 dark:text-green-400">
                    {formatKey(metrics.key, metrics.mode)}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_energy', {
                      value: Math.round(metrics.energy * 100),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_positivity', {
                      value: Math.round(metrics.valence * 100),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_danceability', {
                      value: formatPercent(metrics.danceability),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_acousticness', {
                      value: formatPercent(metrics.acousticness),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_instrumentalness', {
                      value: formatPercent(metrics.instrumentalness),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_speechiness', {
                      value: formatPercent(metrics.speechiness),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_liveness', {
                      value: formatPercent(metrics.liveness),
                    })}
                  </span>
                  <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                    {localize('com_spotify_vibe_loudness', {
                      value: `${metrics.loudness.toFixed(1)} dB`,
                    })}
                  </span>
                  {listen.vibe?.isrc && (
                    <span className="rounded-full bg-surface-secondary px-2 py-0.5">
                      ISRC {listen.vibe.isrc}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function DashboardMessage({
  text,
  tone = 'neutral',
}: {
  text: string;
  tone?: 'neutral' | 'warning' | 'error';
}) {
  let toneClass = 'border-border-light text-text-secondary';
  if (tone === 'error') {
    toneClass = 'border-red-500/30 text-red-600 dark:text-red-400';
  } else if (tone === 'warning') {
    toneClass = 'border-amber-500/30 text-amber-700 dark:text-amber-400';
  }
  return (
    <div className={`rounded-xl border bg-surface-primary p-5 text-sm ${toneClass}`}>{text}</div>
  );
}

function MobileSidebarToggle() {
  const isSmallScreen = useMediaQuery('(max-width: 768px)');
  if (!isSmallScreen) {
    return null;
  }
  return (
    <div className="flex shrink-0 items-center px-4 pt-3">
      <OpenSidebar />
    </div>
  );
}
