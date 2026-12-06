import { query } from './schemeCatalog.js';
export const directoryPath = (saved, filters) => (saved ? '/bookmarks' : '') + '?' + query(filters);
export const tabFilters = (filters, saved) => ({
  ...filters,
  page: 1,
  sorting: saved ? 'savedAt desc' : 'name asc'
});
export const savedCount = data => Number.isInteger(data?.visibleTotal) && data.visibleTotal >= 0 ? data.visibleTotal : null;
export const currentSession = (token, session, signal) => !!token && token === session && !signal.aborted;
export function confirmation(data, wasSaved) {
  if (data?.success !== true || data.bookmarked !== !wasSaved) throw Error('Bookmark change not confirmed');
  return data.bookmarked ? 'Scheme saved.' : 'Bookmark removed.';
}
