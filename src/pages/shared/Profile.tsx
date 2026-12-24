import type { ReactNode } from 'react';
import { LiveAccount } from './LiveAccount';

/** "My profile" for every role. */
export function ProfilePage({ extra, details }: { extra?: ReactNode; details?: [string, ReactNode][] }) {
  return <LiveAccount extra={extra} details={details} />;
}
