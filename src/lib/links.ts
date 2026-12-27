/** Notification links may open only pages of the dashboard (same rule as private.dashboard_link_ok in the database). Anything else is ignored. */
const DASHBOARD = /^\/app\/(owner|manager|employee|bank|customer)(\/[A-Za-z0-9_-]+)*(\?[A-Za-z0-9_-]+=[A-Za-z0-9_-]+(&[A-Za-z0-9_-]+=[A-Za-z0-9_-]+)*)?$/;
export const dashboardLink = (link?: string | null): string | undefined => (link && link.length <= 200 && DASHBOARD.test(link) ? link : undefined);
