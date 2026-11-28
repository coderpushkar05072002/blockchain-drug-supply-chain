import { IPagination, ISanitizedPagination } from '@/types/api.type';

// Default limit
const DEFAULT_LIMIT = 20;

/**
 * Sanitize Search Query
 * @param query - Search query
 * @returns Sanitized search query
 */
export function sanitizeSearchQuery(
  query: string | undefined,
): string | undefined {
  if (!query) return;

  return query
    ?.trim()
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sanitize Pagination
 * @param filters - Filters
 * @returns Sanitized pagination
 */
export function sanitizePagination(
  filters?: Record<string, any>,
): ISanitizedPagination {
  // Data
  const data: ISanitizedPagination = {
    limit: DEFAULT_LIMIT,
    page: 1,
    sort: 'desc',
    skip: 0,
    sortOn: 'createdAt',
    applyDateRangeOn: 'createdAt',
  };

  // If no filters, return default limit and page
  if (!filters) return data;

  const {
    limit = DEFAULT_LIMIT,
    page = 1,
    sort = 'desc',
    sortOn = 'createdAt',
    applyDateRangeOn = 'createdAt',
  } = filters;

  // Sanitize limit and page
  data.limit = Math.max(1, parseInt(limit) ?? 20);
  data.page = Math.max(1, parseInt(page) || 1);
  data.sort = sort;
  data.skip = (page - 1) * limit;
  data.sortOn = sortOn;
  data.applyDateRangeOn = applyDateRangeOn;

  return data;
}

/**
 * Get Pagination
 * @param filters - Filters
 * @param total - Total
 * @returns Pagination
 */
export const getPagination = (
  filters: Record<string, any>,
  total: number,
): IPagination => {
  const totalPages = Math.ceil(total / filters.limit);

  return {
    total,
    page: filters.page,
    limit: filters.limit,
    hasNextPage: filters.page < totalPages,
    hasPreviousPage: filters.page > 1,
  };
};
