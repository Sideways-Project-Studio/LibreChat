import React from 'react';
import { render, screen } from '@testing-library/react';
import type { SpotifyListen, SpotifyVibeMetrics } from 'librechat-data-provider';
import ListeningAnalysisChart from '../ListeningAnalysisChart';

jest.mock('~/hooks', () => ({
  useLocalize: () => (key: string, values?: { count?: number }) =>
    values?.count == null ? key : `${key}:${values.count}`,
}));

function createListen(
  id: string,
  playedAt: string,
  metrics: SpotifyVibeMetrics | undefined,
): SpotifyListen {
  return {
    _id: id,
    spotifyTrackId: 'repeated-track',
    trackName: `Track ${id}`,
    artists: [{ id: 'artist', name: 'Artist' }],
    album: { id: 'album', name: 'Album' },
    durationMs: 180_000,
    explicit: false,
    playedAt,
    vibe: metrics
      ? {
          metrics,
          summary: {
            label: 'happy',
            positivity: metrics.valence,
            intensity: metrics.energy,
          },
        }
      : undefined,
  };
}

const firstMetrics = {
  acousticness: 0.1,
  danceability: 0.7,
  energy: 0.5,
  instrumentalness: 0,
  key: 2,
  liveness: 0.1,
  loudness: -7,
  mode: 1,
  speechiness: 0.05,
  tempo: 120,
  valence: 0.8,
};

describe('ListeningAnalysisChart', () => {
  test('summarizes and plots repeated listens independently', () => {
    render(
      <ListeningAnalysisChart
        listens={[
          createListen('one', '2026-08-03T08:00:00.000Z', firstMetrics),
          createListen('two', '2026-08-03T10:00:00.000Z', {
            ...firstMetrics,
            energy: 0.7,
            tempo: 140,
          }),
        ]}
        start="2026-08-03T00:00:00.000Z"
        end="2026-08-04T00:00:00.000Z"
        limited={false}
      />,
    );

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('130')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'com_spotify_analysis_chart_label' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(6);
  });

  test('reports missing metrics without treating them as zero', () => {
    render(
      <ListeningAnalysisChart
        listens={[createListen('missing', '2026-08-03T08:00:00.000Z', undefined)]}
        start="2026-08-03T00:00:00.000Z"
        end="2026-08-04T00:00:00.000Z"
        limited={false}
      />,
    );

    expect(screen.getByText('com_spotify_analysis_no_metrics')).toBeInTheDocument();
    expect(screen.getByText('com_spotify_analysis_missing_metrics:1')).toBeInTheDocument();
    expect(screen.getAllByText('com_spotify_analysis_unavailable')).toHaveLength(3);
  });
});
