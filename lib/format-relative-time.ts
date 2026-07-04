/**
 * Conversation-list timestamp formatter.
 *
 *   - <60s         → "Just now"
 *   - <60m         → `${n}m`
 *   - <24h         → `${n}h`
 *   - yesterday    → "Yesterday"  (calendar-day check, not 24h-48h window)
 *   - older        → "May 28"
 *
 * Used by the chats list to keep timestamps short and at-a-glance readable.
 */
export function formatRelativeTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;

  // Calendar-day check — "Yesterday" means the previous calendar date, not just
  // 24h–48h ago (a 3 am message shouldn't read "Yesterday" 24 hours later).
  const dStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const nStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayDiff = Math.round((nStart.getTime() - dStart.getTime()) / 86_400_000);
  if (dayDiff === 1) return 'Yesterday';

  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
