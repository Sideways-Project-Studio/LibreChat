import type { Model } from 'mongoose';
import type { ISpotifyVibe } from '~/types';
import { applyTenantIsolation } from '~/models/plugins/tenantIsolation';
import spotifyVibeSchema from '~/schema/spotifyVibe';

export function createSpotifyVibeModel(mongoose: typeof import('mongoose')): Model<ISpotifyVibe> {
  applyTenantIsolation(spotifyVibeSchema);
  return (
    mongoose.models.SpotifyVibe || mongoose.model<ISpotifyVibe>('SpotifyVibe', spotifyVibeSchema)
  );
}
