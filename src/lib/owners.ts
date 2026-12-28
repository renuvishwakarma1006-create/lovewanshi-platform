import type { Vehicle } from '@/types';

/**
 * How many people owned a used vehicle. The database column `owners` was once filled in automatically, so it is not
 * proof of anything: only the answer the owner chose in the vehicle form (saved as specs.Owners) is shown.
 */
export const OWNER_CHOICES = ['1 owner', '2 owners', '3 owners', '4 or more owners'];

/** Text for the vehicle page, or null when nobody has stated it. */
export const ownersLabel = (v: Pick<Vehicle, 'condition' | 'specs'>) => (v.condition === 'new' ? 'First owner' : v.specs.Owners || null);
/** For the "First owner only" filter. */
export const firstOwner = (v: Pick<Vehicle, 'condition' | 'specs'>) => v.condition === 'new' || v.specs.Owners === OWNER_CHOICES[0];
