import { useQuery } from '@tanstack/react-query';
import { dataService, QueryKeys } from 'librechat-data-provider';
import type { SpotifyListensResponse, SpotifyStatusResponse } from 'librechat-data-provider';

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
