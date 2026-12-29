import type { Manager } from '@/types';

/** Two managers can manage the same team: one leads, the other works with that one (managers.team_with). */
const leadOf = (m: Manager) => m.teamWith || m.id;
/** Everyone who manages the team of this manager, the manager included. */
export function teamManagers(managers: Manager[], id: string): Manager[] {
  const me = managers.find((m) => m.id === id);
  return me ? managers.filter((m) => leadOf(m) === leadOf(me)) : [];
}
/** Does a record with this manager on it belong to the team of manager `id`? */
export function inTeamOf(managers: Manager[], id: string): (managerId?: string) => boolean {
  const ids = new Set([id, ...teamManagers(managers, id).map((m) => m.id)]);
  return (managerId) => !!managerId && ids.has(managerId);
}
/** Teams instead of managers, for comparisons: a shared team counts once. */
export const teams = (managers: Manager[]): Manager[][] => managers.filter((m) => !m.teamWith || !managers.some((x) => x.id === m.teamWith)).map((m) => teamManagers(managers, m.id));
export { leadOf };
