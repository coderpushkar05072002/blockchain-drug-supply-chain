import { Injectable, Logger } from '@nestjs/common';
import {
  getPagination,
  sanitizePagination,
  sanitizeSearchQuery,
} from '@/utils/sanitization.util';
import { EncryptionUtil } from '@/utils/encryption.util';
import { errorMessage, getNotNull, setIndex } from '@/utils/helper.utils';
import { formatBytes } from '@/utils/formatter.utils';

// Find with Pagination Args Type
// interface FindWithPaginationArgs<M, ReturnType = M> {
//   filters?: Partial<PaginationFilterType> & {
//     sortOn?: string;
//     applyDateRangeOn?: string;
//   };
//   pipeline?: PipelineStage[];
//   dtoFn?: (item: M) => ReturnType;
//   log?: boolean;
// }

@Injectable()
export abstract class BaseService {
  protected readonly logger: Logger;
  protected readonly DEFAULT_LIMIT = 20;
  protected readonly encryption = new EncryptionUtil();

  constructor() {
    this.logger = new Logger(this.constructor.name);
  }

  // Inject DBModels
  // @Inject(DB) protected readonly m: DBModels;

  // Set Search Fields
  protected setSearchFields(): string[] {
    return [];
  }

  // Get Search Query
  private getSearchQuery(q: string) {
    return this.setSearchFields().map((field) => ({
      [field]: {
        $regex: q,
        $options: 'i',
      },
    }));
  }

  /**
   * Find with Pagination
   * Two Ways:
   * Overload 1: Return only the pagination data
   * Overload 2: Return the pagination data and the raw data
   
  // Overload 1
  async findWithPagination<M, ReturnType = M>(
    model: Model<M>,
    args: FindWithPaginationArgs<M, ReturnType>,
  ): Promise<ApiPaginatedResponse<NonNullable<ReturnType>>>;

  // Overload 2
  async findWithPagination<M, ReturnType = M>(
    model: Model<M>,
    args: FindWithPaginationArgs<M, ReturnType> & { rawData: number },
  ): Promise<ApiPaginatedResponse<NonNullable<ReturnType>> & { rawData: M[] }>;

  // Implementation (Find with Pagination)
  async findWithPagination<M, ReturnType = M>(
    model: Model<M>,
    {
      filters,
      pipeline = [],
      dtoFn,
      log = false,
      rawData,
    }: FindWithPaginationArgs<M, ReturnType> & { rawData?: number },
  ): Promise<
    ApiPaginatedResponse<NonNullable<ReturnType>> & { rawData?: M[] }
  > {
    const sanitizedFilters = this.sanitizePagination(filters);
    const aggPipeline: PipelineStage[] = [...pipeline];

    // Search Query (If any)
    if (filters?.q) {
      const searchQuery = this.getSearchQuery(filters.q);

      if (searchQuery.length > 0)
        aggPipeline.push({
          $match: {
            $or: searchQuery,
          },
        });
    }

    // Apply date range (if provided)
    if (filters?.startDate || filters?.endDate) {
      const dateFilter: Record<string, Date> = {};

      if (filters.startDate) dateFilter.$gte = filters.startDate;
      if (filters.endDate) dateFilter.$lte = filters.endDate;

      // Apply Date Range Filter
      aggPipeline.push({
        $match: {
          [sanitizedFilters.applyDateRangeOn]: dateFilter,
        },
      });
    }

    // Facet
    aggPipeline.push({
      $facet: {
        metadata: [{ $count: 'total' }],
        data: [
          // Sort by creation date
          {
            $sort: {
              [sanitizedFilters.sortOn]:
                sanitizedFilters.sort === -1 || sanitizedFilters.sort === 'desc'
                  ? -1
                  : 1,
            },
          },
          // Apply pagination
          { $skip: sanitizedFilters.skip },
          { $limit: sanitizedFilters.limit },
        ],
      },
    });

    // Execute the aggregation pipeline
    const result = await model.aggregate(aggPipeline);

    const total = result[0].metadata[0]?.total || 0;
    const data = (result[0].data || []) as M[];

    // Log Data for Debugging
    if (log) {
      this.logger.debug('Data: ', data);
      this.logger.debug('Pipeline: ', aggPipeline);
      this.logger.debug('Filters: ', filters);
    }

    const response = {
      items: this.setIndex<NonNullable<ReturnType>>(
        this.getNotNull(data, dtoFn),
        sanitizedFilters,
      ),
      pagination: this.getPagination(sanitizedFilters, total),
    };

    // Return Raw Data if requested
    if (rawData !== undefined && rawData > 0)
      return {
        ...response,
        rawData: data.slice(0, rawData),
      };

    return response;
  }

  // ========== End of Find with Pagination ========== //

  // Update One
  async updateOne<M>(
    model: Model<M>,
    query: QueryFilter<M>,
    data: UpdateQuery<M>,
    options?: QueryOptions | null,
  ): Promise<M | null> {
    return model.findOneAndUpdate(
      query,
      { $set: data, $inc: { __v: 1 } },
      { new: true, ...(options ?? {}) },
    );
  }

  */

  // Set Index
  protected setIndex<T>(
    items: any[],
    filters: { page: number; limit: number } = {
      page: 1,
      limit: this.DEFAULT_LIMIT,
    },
  ): T[] {
    const data = this.getNotNull<T>(items);
    return setIndex(data, filters);
  }

  /**
   * Utility references exposed through the base service.
   *
   * These methods are aliases to shared helper utilities. They are referenced
   * here so subclasses can use them directly (via `this.*`) without repeatedly
   * importing the same helpers in every service.
   *
   * Purpose:
   * - Reduce repetitive imports across services
   * - Provide a consistent utility access layer
   * - Keep commonly used helpers centralized in the base class
   */
  protected errorMessage = errorMessage;
  protected getNotNull = getNotNull;
  protected getPagination = getPagination;
  protected sanitizeQuery = sanitizeSearchQuery;
  protected sanitizePagination = sanitizePagination;
  protected randomNumber = this.encryption.randomNumber;
  protected randomString = this.encryption.randomString;
  protected formatBytes = formatBytes;

  // Generate Hash
  protected generateHash(data: string) {
    return this.encryption.createHash(data);
  }

  // Get Current Month Date (Number of Days)
  protected getCurrentMonthDays(): number {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  }

  /**
   * Parse Date with flexible start/end handling
   * @param dateInput - Date input (Date, string, number)
   * @param roundTo - Type of date (start, end)
   * @description
   * - If roundTo is start, set the time to 00:00:00
   * - If roundTo is end, set the time to 23:59:59
   * @returns Parsed date (Date)
   */
  protected parseDate(
    dateInput: Date | string | number,
    roundTo?: 'start' | 'end',
  ): Date {
    const date = new Date(dateInput);

    // Set time to start or end of day
    if (roundTo === 'start') date.setHours(0, 0, 0, 0);
    if (roundTo === 'end') date.setHours(23, 59, 59, 999);

    return date;
  }
}
