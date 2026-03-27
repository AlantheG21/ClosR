// =============================================================================
// timeUtils
// Pure helper functions for formatting time values in the feed.
// SRP — this file only handles time formatting, nothing else.
// =============================================================================

// Returns a human-readable string for how much time remains until expiresAt.
// Examples: "Expires in 2d 3h", "Expires in 4h", "Expires in 45m"
export function getTimeRemaining(expiresAt: string): string {
  const diff = new Date(expiresAt).getTime() - Date.now();

  if (diff <= 0) return 'Expired';

  const minutes = Math.floor(diff / (1000 * 60));
  const hours   = Math.floor(diff / (1000 * 60 * 60));
  const days    = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 60)             return `Expires in ${minutes}m`;
  if (hours   < 24)             return `Expires in ${hours}h`;

  const remainingHours = hours % 24;
  if (remainingHours === 0)     return `Expires in ${days}d`;
  return `Expires in ${days}d ${remainingHours}h`;
}

// Returns a human-readable string for how long ago createdAt was.
// Examples: "just now", "5m ago", "2h ago", "3d ago"
export function getTimeAgo(createdAt: string): string {
  const diff = Date.now() - new Date(createdAt).getTime();

  const minutes = Math.floor(diff / (1000 * 60));
  const hours   = Math.floor(diff / (1000 * 60 * 60));
  const days    = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (minutes < 1)  return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours   < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
