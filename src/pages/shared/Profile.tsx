import type { ReactNode } from 'react';
import { LiveAccount } from './LiveAccount';

/** "My profile" for every role. */
/** more: a card under the personal information. */
export function ProfilePage({ extra, details, more }: { extra?: ReactNode; details?: [string, ReactNode][]; more?: ReactNode }) {
  return <LiveAccount extra={extra} details={details} more={more} />;
}
