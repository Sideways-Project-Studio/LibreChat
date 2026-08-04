import axios from 'axios';
import {
  logger,
  type SpotifyLastFmInfo,
  type SpotifyMethods,
  type SpotifyProviderStats,
  type SpotifyVibeMetrics,
  type SpotifyVibeSummary,
  type SpotifyVibeTag,
} from '@librechat/data-schemas';
import { createSSRFSafeAgents } from '~/auth';

const RECCO_URL = 'https://api.reccobeats.com/v1/audio-features';
const LASTFM_URL = 'https://ws.audioscrobbler.com/2.0/';
const LASTFM_REQUEST_DELAY_MS = 210;
const MAX_TAGS = 20;

const vibeAgents = createSSRFSafeAgents();

interface VibeTrack {
  spotifyTrackId: string;
  trackName: string;
  artistName: string;
}

interface ReccoFeature extends SpotifyVibeMetrics {
  href: string;
  isrc?: string;
}

interface ReccoResponse {
  content: ReccoFeature[];
}

interface LastFmTag {
  name: string;
  count?: string | number;
}

interface LastFmTopTagsResponse {
  error?: number;
  message?: string;
  toptags?: {
    tag?: LastFmTag | LastFmTag[];
  };
}

interface LastFmInfoResponse {
  error?: number;
  message?: string;
  track?: {
    name?: string;
    mbid?: string;
    url?: string;
    duration?: string | number;
    listeners?: string | number;
    playcount?: string | number;
    album?: {
      title?: string;
    };
    toptags?: {
      tag?: LastFmTag | LastFmTag[];
    };
    wiki?: {
      summary?: string;
    };
  };
}

export type SpotifyVibeDependencies = Pick<SpotifyMethods, 'getSpotifyVibes' | 'upsertSpotifyVibe'>;

export interface SpotifyVibeEnrichmentResult {
  reccoStats: SpotifyProviderStats;
  lastFmStats: SpotifyProviderStats;
  bothMatched: number;
}

function emptyStats(): SpotifyProviderStats {
  return { matched: 0, missing: 0, failed: 0, skipped: 0 };
}

function getSummary(metrics: SpotifyVibeMetrics): SpotifyVibeSummary {
  const positive = metrics.valence >= 0.5;
  const energetic = metrics.energy >= 0.5;
  let label: SpotifyVibeSummary['label'] = 'melancholic';
  if (positive && energetic) {
    label = 'happy';
  } else if (positive) {
    label = 'calm';
  } else if (energetic) {
    label = 'intense';
  }

  return {
    label,
    positivity: metrics.valence,
    intensity: metrics.energy,
  };
}

function getSpotifyTrackId(href: string): string {
  return href.split('/').pop() ?? '';
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

function normalizeTags(rawTags: LastFmTag | LastFmTag[] | undefined): SpotifyVibeTag[] {
  if (!rawTags) {
    return [];
  }
  const tags = Array.isArray(rawTags) ? rawTags : [rawTags];
  return tags
    .map((tag) => ({
      name: tag.name.trim(),
      count: Number(tag.count) || 0,
    }))
    .filter((tag) => tag.name.length > 0)
    .slice(0, MAX_TAGS);
}

function mergeTags(primary: SpotifyVibeTag[], secondary: SpotifyVibeTag[]): SpotifyVibeTag[] {
  const byName = new Map<string, SpotifyVibeTag>();
  for (const tag of [...secondary, ...primary]) {
    const existing = byName.get(tag.name.toLowerCase());
    if (!existing || tag.count > existing.count) {
      byName.set(tag.name.toLowerCase(), tag);
    }
  }
  return Array.from(byName.values())
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
    .slice(0, MAX_TAGS);
}

function toVibeMetrics(feature: SpotifyVibeMetrics): SpotifyVibeMetrics {
  return {
    acousticness: feature.acousticness,
    danceability: feature.danceability,
    energy: feature.energy,
    instrumentalness: feature.instrumentalness,
    key: feature.key,
    liveness: feature.liveness,
    loudness: feature.loudness,
    mode: feature.mode,
    speechiness: feature.speechiness,
    tempo: feature.tempo,
    valence: feature.valence,
  };
}

async function enrichFromRecco(
  deps: SpotifyVibeDependencies,
  userId: string,
  tracks: VibeTrack[],
): Promise<{ stats: SpotifyProviderStats; matchedIds: Set<string> }> {
  const stats = emptyStats();
  const matchedIds = new Set<string>();
  if (tracks.length === 0) {
    return { stats, matchedIds };
  }

  try {
    const response = await axios.get<ReccoResponse>(RECCO_URL, {
      params: { ids: tracks.map((track) => track.spotifyTrackId).join(',') },
      proxy: false,
      httpAgent: vibeAgents.httpAgent,
      httpsAgent: vibeAgents.httpsAgent,
      timeout: 15_000,
    });

    for (const feature of response.data.content) {
      const spotifyTrackId = getSpotifyTrackId(feature.href);
      if (!spotifyTrackId) {
        continue;
      }
      const metrics = toVibeMetrics(feature);
      await deps.upsertSpotifyVibe({
        userId,
        spotifyTrackId,
        isrc: feature.isrc,
        metrics,
        summary: getSummary(metrics),
        reccoEnrichedAt: new Date(),
      });
      matchedIds.add(spotifyTrackId);
    }
    stats.matched = matchedIds.size;
    stats.missing = tracks.length - stats.matched;
  } catch (error) {
    stats.failed = tracks.length;
    logger.error('[SpotifyVibe] ReccoBeats enrichment failed', error);
  }

  return { stats, matchedIds };
}

async function enrichFromLastFm(
  deps: SpotifyVibeDependencies,
  userId: string,
  tracks: VibeTrack[],
): Promise<{ stats: SpotifyProviderStats; matchedIds: Set<string> }> {
  const stats = emptyStats();
  const matchedIds = new Set<string>();
  const apiKey = process.env.LASTFM_API_KEY?.trim();
  if (!apiKey) {
    stats.skipped = tracks.length;
    return { stats, matchedIds };
  }

  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index];
    try {
      const infoResponse = await axios.get<LastFmInfoResponse>(LASTFM_URL, {
        params: {
          method: 'track.getInfo',
          artist: track.artistName,
          track: track.trackName,
          autocorrect: 1,
          api_key: apiKey,
          format: 'json',
        },
        proxy: false,
        httpAgent: vibeAgents.httpAgent,
        httpsAgent: vibeAgents.httpsAgent,
        timeout: 15_000,
      });

      await new Promise((resolve) => setTimeout(resolve, LASTFM_REQUEST_DELAY_MS));

      const tagsResponse = await axios.get<LastFmTopTagsResponse>(LASTFM_URL, {
        params: {
          method: 'track.getTopTags',
          artist: track.artistName,
          track: track.trackName,
          autocorrect: 1,
          api_key: apiKey,
          format: 'json',
        },
        proxy: false,
        httpAgent: vibeAgents.httpAgent,
        httpsAgent: vibeAgents.httpsAgent,
        timeout: 15_000,
      });

      const infoTrack = infoResponse.data.track;
      const tags = mergeTags(
        normalizeTags(tagsResponse.data.toptags?.tag),
        normalizeTags(infoTrack?.toptags?.tag),
      );
      const lastFm: SpotifyLastFmInfo = {
        listeners:
          infoTrack?.listeners != null ? Number(infoTrack.listeners) || undefined : undefined,
        playcount:
          infoTrack?.playcount != null ? Number(infoTrack.playcount) || undefined : undefined,
        durationMs:
          infoTrack?.duration != null ? Number(infoTrack.duration) || undefined : undefined,
        url: infoTrack?.url,
        mbid: infoTrack?.mbid || undefined,
        albumTitle: infoTrack?.album?.title,
        wikiSummary: infoTrack?.wiki?.summary ? stripHtml(infoTrack.wiki.summary) : undefined,
      };
      const hasInfo =
        lastFm.listeners != null ||
        lastFm.playcount != null ||
        Boolean(lastFm.url) ||
        Boolean(lastFm.wikiSummary) ||
        tags.length > 0;

      if (infoResponse.data.error || tagsResponse.data.error || !hasInfo) {
        stats.missing += 1;
        await deps.upsertSpotifyVibe({
          userId,
          spotifyTrackId: track.spotifyTrackId,
          tags: [],
          lastFm: {},
          lastFmEnrichedAt: new Date(),
        });
      } else {
        await deps.upsertSpotifyVibe({
          userId,
          spotifyTrackId: track.spotifyTrackId,
          tags,
          lastFm,
          lastFmEnrichedAt: new Date(),
        });
        stats.matched += 1;
        matchedIds.add(track.spotifyTrackId);
      }
    } catch (error) {
      stats.failed += 1;
      logger.error(`[SpotifyVibe] Last.fm enrichment failed track=${track.spotifyTrackId}`, error);
    }

    if (index < tracks.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, LASTFM_REQUEST_DELAY_MS));
    }
  }

  return { stats, matchedIds };
}

export async function enrichSpotifyVibes(
  deps: SpotifyVibeDependencies,
  userId: string,
  listens: Array<{
    spotifyTrackId: string;
    trackName: string;
    artists: Array<{ name: string }>;
  }>,
): Promise<SpotifyVibeEnrichmentResult> {
  const uniqueTracks = new Map<string, VibeTrack>();
  for (const listen of listens) {
    if (!uniqueTracks.has(listen.spotifyTrackId)) {
      uniqueTracks.set(listen.spotifyTrackId, {
        spotifyTrackId: listen.spotifyTrackId,
        trackName: listen.trackName,
        artistName: listen.artists[0]?.name ?? '',
      });
    }
  }

  const tracks = Array.from(uniqueTracks.values());
  const existing = await deps.getSpotifyVibes({
    userId,
    spotifyTrackIds: tracks.map((track) => track.spotifyTrackId),
  });
  const existingByTrackId = new Map(existing.map((vibe) => [vibe.spotifyTrackId, vibe]));
  const reccoTracks = tracks.filter(
    (track) => !existingByTrackId.get(track.spotifyTrackId)?.metrics,
  );
  const lastFmTracks = tracks.filter((track) => {
    const vibe = existingByTrackId.get(track.spotifyTrackId);
    return !vibe?.lastFm;
  });

  const recco = await enrichFromRecco(deps, userId, reccoTracks);
  const lastFm = await enrichFromLastFm(deps, userId, lastFmTracks);
  const bothMatched = Array.from(recco.matchedIds).reduce(
    (count, spotifyTrackId) => count + (lastFm.matchedIds.has(spotifyTrackId) ? 1 : 0),
    0,
  );

  recco.stats.skipped = tracks.length - reccoTracks.length;
  lastFm.stats.skipped += tracks.length - lastFmTracks.length;

  return {
    reccoStats: recco.stats,
    lastFmStats: lastFm.stats,
    bothMatched,
  };
}
