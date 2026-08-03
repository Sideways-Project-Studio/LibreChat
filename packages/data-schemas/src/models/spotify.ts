import type { Model } from 'mongoose';
import type { ISpotifyListen } from '~/types';
import { applyTenantIsolation } from '~/models/plugins/tenantIsolation';
import spotifyListenSchema from '~/schema/spotify';

export function createSpotifyListenModel(
  mongoose: typeof import('mongoose'),
): Model<ISpotifyListen> {
  applyTenantIsolation(spotifyListenSchema);
  return (
    mongoose.models.SpotifyListen ||
    mongoose.model<ISpotifyListen>('SpotifyListen', spotifyListenSchema)
  );
}
