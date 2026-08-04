import React from 'react';
import { render, screen } from '@testing-library/react';
import SpotifyView from '../SpotifyView';

const mockStatusQuery = jest.fn();
const mockListensQuery = jest.fn();
const mockAnalysisQuery = jest.fn();
const mockSyncLogsQuery = jest.fn();
const mockMutation = {
  isLoading: false,
  mutateAsync: jest.fn(),
};

jest.mock('@librechat/client', () => ({
  useMediaQuery: () => false,
  useToastContext: () => ({ showToast: jest.fn() }),
}));

jest.mock('~/components/Chat/Menus/OpenSidebar', () => ({
  __esModule: true,
  default: () => <div data-testid="open-sidebar" />,
}));

jest.mock('~/hooks', () => ({
  useLocalize: () => (key: string) => key,
}));

jest.mock('~/data-provider', () => ({
  useSpotifyStatusQuery: () => mockStatusQuery(),
  useSpotifyListensQuery: () => mockListensQuery(),
  useSpotifyAnalysisQuery: () => mockAnalysisQuery(),
  useSpotifySyncLogsQuery: () => mockSyncLogsQuery(),
  useSpotifyConnectMutation: () => mockMutation,
  useSpotifyDisconnectMutation: () => mockMutation,
  useSpotifyImportMutation: () => mockMutation,
}));

describe('SpotifyView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListensQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { listens: [], hours: 24 },
    });
    mockAnalysisQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        listens: [],
        start: '2026-08-03T00:00:00.000Z',
        end: '2026-08-04T00:00:00.000Z',
        limited: false,
      },
    });
    mockSyncLogsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { logs: [] },
    });
  });

  test('shows setup guidance when Spotify is not configured', () => {
    mockStatusQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { configured: false, connected: false },
      refetch: jest.fn(),
    });

    render(<SpotifyView />);

    expect(screen.getByText('com_spotify_not_configured')).toBeInTheDocument();
    expect(screen.queryByText('com_spotify_connect')).not.toBeInTheDocument();
  });

  test('shows the connect action for a disconnected user', () => {
    mockStatusQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { configured: true, connected: false },
      refetch: jest.fn(),
    });

    render(<SpotifyView />);

    expect(screen.getByRole('button', { name: 'com_spotify_connect' })).toBeInTheDocument();
  });

  test('shows import controls and an empty state for a connected user', () => {
    mockStatusQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { configured: true, connected: true },
      refetch: jest.fn(),
    });

    render(<SpotifyView />);

    expect(screen.getByLabelText('com_spotify_hours_label')).toHaveValue(24);
    expect(screen.getByLabelText('com_spotify_analysis_date')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'com_spotify_import' })).toBeInTheDocument();
    expect(screen.getByText('com_spotify_analysis_empty')).toBeInTheDocument();
    expect(screen.getByText('com_spotify_empty')).toBeInTheDocument();
  });

  test('shows when a sync ran and how many songs were added', () => {
    mockStatusQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { configured: true, connected: true },
      refetch: jest.fn(),
    });
    mockSyncLogsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        logs: [
          {
            _id: 'sync-1',
            source: 'scheduled',
            status: 'success',
            imported: 3,
            existing: 47,
            fetched: 50,
            syncedAt: '2026-08-03T12:15:00.000Z',
          },
        ],
      },
    });

    render(<SpotifyView />);

    expect(screen.getByText('com_spotify_sync_added')).toBeInTheDocument();
    expect(screen.getByText('com_spotify_sync_automatic')).toBeInTheDocument();
  });
});
