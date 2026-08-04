import { useQuery } from '@tanstack/react-query';
import { dataService, QueryKeys } from 'librechat-data-provider';
import type {
  SpotifyAnalysisRequest,
  SpotifyAnalysisResponse,
  SpotifyListensResponse,
  SpotifyStatusResponse,
  SpotifySyncLogsResponse,
} from 'librechat-data-provider';

export const useSpotifyStatusQuery = () =>
  useQuery<SpotifyStatusResponse>([QueryKeys.spotifyStatus], () => dataService.getSpotifyStatus(), {
    refetchOnWindowFocus: true,
  });

export const useSpotifyListensQuery = (hours: number, enabled: boolean) =>
  useQuery<SpotifyListensResponse>(
    [QueryKeys.spotifyListens, hours],
    () => dataService.getSpotifyListens(hours),
    {
      enabled,
      keepPreviousData: true,
    },
  );

export const useSpotifyAnalysisQuery = (params: SpotifyAnalysisRequest, enabled: boolean) =>
  useQuery<SpotifyAnalysisResponse>(
    [QueryKeys.spotifyAnalysis, params.start, params.end],
    () => dataService.getSpotifyAnalysis(params),
    {
      enabled,
      keepPreviousData: true,
    },
  );

export const useSpotifySyncLogsQuery = (enabled: boolean) =>
  useQuery<SpotifySyncLogsResponse>(
    [QueryKeys.spotifySyncLogs],
    () => dataService.getSpotifySyncLogs(),
    {
      enabled,
      refetchInterval: enabled ? 60_000 : false,
    },
  );
