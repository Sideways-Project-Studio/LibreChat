import type { Model } from 'mongoose';
import type { ISpotifySyncLog } from '~/types';
import { applyTenantIsolation } from '~/models/plugins/tenantIsolation';
import spotifySyncSchema from '~/schema/spotifySync';

export function createSpotifySyncModel(
  mongoose: typeof import('mongoose'),
): Model<ISpotifySyncLog> {
  applyTenantIsolation(spotifySyncSchema);
  return (
    mongoose.models.SpotifySyncLog ||
    mongoose.model<ISpotifySyncLog>('SpotifySyncLog', spotifySyncSchema)
  );
}
