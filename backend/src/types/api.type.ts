// ===================== API Responses ===================== //

// Base Interface
export interface IBase extends Document {
  index?: number;
  createdAt: Date;
  updatedAt: Date;

  // Throw Error on not 'null' in DTO
  throw?: boolean;
}

// Base DTO
export interface IBaseDTO {
  id: string;
  index?: number;
  createdAt: Date;
  updatedAt: Date;
}

// Sort
export enum SortEnum {
  ASC = 'asc',
  DESC = 'desc',
}

// Pagination
export interface IPagination {
  total: number;
  page: number;
  limit: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

// Sanitized Pagination
export interface ISanitizedPagination {
  limit: number;
  page: number;
  sort: 'asc' | 'desc';
  skip: number;
  sortOn: string;
  applyDateRangeOn: string;
}

// Api Paginated Response
export interface ApiPaginatedResponse<T = any> {
  items: T[];
  pagination?: IPagination;
}

// API Response
export interface ApiResponse {
  success?: boolean;
  statusCode?: number;
  message?: string;
}

// API Success Response
export interface ApiSuccessResponse extends ApiResponse {
  success?: true;
  data: { [key: string]: any };
}

// API Error Response
export interface ApiErrorResponse extends ApiResponse {
  success?: false;
  errors?: any;
}
