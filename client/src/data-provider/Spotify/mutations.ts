import { useMutation, useQueryClient } from '@tanstack/react-query';
import { dataService, MutationKeys, QueryKeys } from 'librechat-data-provider';
import type {
  SpotifyConnectResponse,
  SpotifyImportRequest,
  SpotifyImportResponse,
} from 'librechat-data-provider';

export const useSpotifyConnectMutation = () =>
  useMutation<SpotifyConnectResponse, Error>([MutationKeys.spotifyConnect], () =>
    dataService.connectSpotify(),
  );

export const useSpotifyDisconnectMutation = () => {
  const queryClient = useQueryClient();

  return useMutation<{ connected: false }, Error>(
    [MutationKeys.spotifyDisconnect],
    () => dataService.disconnectSpotify(),
    {
      onSuccess: () => {
        queryClient.invalidateQueries([QueryKeys.spotifyStatus]);
        queryClient.removeQueries([QueryKeys.spotifyListens]);
        queryClient.removeQueries([QueryKeys.spotifyAnalysis]);
      },
    },
  );
};

export const useSpotifyImportMutation = () => {
  const queryClient = useQueryClient();

  return useMutation<SpotifyImportResponse, Error, SpotifyImportRequest>(
    [MutationKeys.spotifyImport],
    (payload) => dataService.importSpotifyListens(payload),
    {
      onSuccess: () => {
        queryClient.invalidateQueries([QueryKeys.spotifyListens]);
        queryClient.invalidateQueries([QueryKeys.spotifyAnalysis]);
        queryClient.invalidateQueries([QueryKeys.spotifySyncLogs]);
      },
    },
  );
};
