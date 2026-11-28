import { getNotNull, setIndex } from '@/utils/helper.utils';
import { getPagination } from '@/utils/sanitization.util';
import { ApiPaginatedResponse } from '@/types/api.type';

export function pageArgs(page: number, limit: number) {
  return {
    skip: (page - 1) * limit,
    take: limit,
  };
}

export function toPage<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): ApiPaginatedResponse<T> {
  return {
    items: setIndex(getNotNull(items), { page, limit }),
    pagination: getPagination({ page, limit }, total),
  };
}
