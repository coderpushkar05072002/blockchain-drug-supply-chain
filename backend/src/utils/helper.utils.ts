/*
 * Error Message
 * @param error - Error object
 * @returns Error message as string
 */
export const errorMessage = (error: any): string => {
  if (typeof error === 'string') {
    return error;
  }

  // Default Message
  let msg: string = 'Exception, Some error occured!';

  if (typeof error === 'object' && error !== null) {
    // Mongoose Error
    if (error?.errorResponse?.code === 11000) {
      return `409:${
        error.errorResponse.keyValue[
          Object.keys(error.errorResponse.keyValue)[0]
        ]
      } is already in use.`;
    }

    // Message
    msg =
      error?.message ??
      error?.data?.message ??
      error?.data?.error ??
      error?.error;

    // Check if error is of cast object id
    if (msg.includes('Cast to ObjectId')) {
      const regex = /value\s+"([^"]+)"[^]+path\s+"([^"]+)"/;
      const match = msg.match(regex);

      if (match) {
        const [, value, path] = match;
        return `400:The provided value [${value}] is not a valid ObjectId for the field [${path}].`;
      }
    }
  }
  return msg;
};

/**
 * Returns an array of non-null values from the input array.
 * @param values - The array to filter.
 * @param dtoFn - Optional DTO function to map the items to the desired type.
 * @returns An array of non-null values.
 */
export const getNotNull = <T, R = T>(
  items?: T[],
  dtoFn?: (item: T) => R,
): NonNullable<R>[] => {
  items = items ?? [];

  // Map the items to the DTO if provided
  const mapped = dtoFn ? items.map(dtoFn) : items;

  // Filter out null and undefined values
  return mapped.filter(
    (value) => value !== null && value !== undefined,
  ) as NonNullable<R>[];
};

/**
 * Set Index for each item in the array
 * @param data - The array of items to set the index for
 * @param filters - The filters to use to set the index
 * @returns The array of items with the index set
 */
export const setIndex = <T>(
  data: T[],
  filters: { page: number; limit: number },
) => {
  // Set Index for each item in the array
  return data.map((item: T, index: number) => {
    (item as any).index = (filters.page - 1) * filters.limit + index + 1;
    return item;
  });
};

/**
 * Utility to parse date string safely
 * @param dateStr - Date string
 * @param endOfDay - Whether to set the time to the end of the day
 * @returns Date object
 */
export const parseDate = (dateStr: string, endOfDay = false): Date => {
  const date = new Date(dateStr);

  // Set the time to the end of the day
  if (endOfDay) date.setHours(23, 59, 59, 999);

  return date;
};

/**
 * Get Date Range
 * @param from - From Date
 * @param to - To Date
 * @returns Date Range
 */
export const getDateRange = (from: string, to: string) => {
  const startDate = parseDate(from);
  const endDate = parseDate(to, true);

  return { from: startDate, to: endDate };
};

export const getEndDate = (startDate: Date, durationInDays: number): Date => {
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + durationInDays);
  return endDate;
};

/**
 * Check if a value is a valid enum value
 * @param enumObj - The enum object
 * @param value - The value to check
 * @returns True if the value is a valid enum value, false otherwise
 */
export const isEnumValue = <T extends Record<string, string | number>>(
  enumObj: T,
  value: unknown,
): value is T[keyof T] => Object.values(enumObj).includes(value as T[keyof T]);

/**
 * Parse Boolean
 * @param value - Value
 * @returns Parsed boolean
 */
export const parseBoolean = (value: string | boolean): boolean => {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  return false;
};

/**
 * Flatten nested objects to dot notation for MongoDB updates
 * This allows updating specific nested fields without replacing the entire object
 * @param obj - The object to flatten
 * @param parent - The parent key (used for recursion)
 * @param result - The result object (used for recursion)
 * @returns Flattened object with dot notation keys
 * @example
 * flattenObject({ features: { maxMembers: 5 } })
 * // Returns: { 'features.maxMembers': 5 }
 */
export const flattenObject = (
  obj: Record<string, any>,
  parent = '',
  result: Record<string, any> = {},
): Record<string, any> => {
  for (const key in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;

    const propName = parent ? `${parent}.${key}` : key;
    const value = obj[key];

    // Check if value is a plain object (not array, not null, not Date)
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !(value instanceof Date) &&
      Object.getPrototypeOf(value) === Object.prototype
    ) {
      // Recursively flatten nested objects
      flattenObject(value, propName, result);
    } else {
      // Set the value with dot notation
      result[propName] = value;
    }
  }

  return result;
};

/**
 * Returns a Date that is N hours in the future from now (UTC-safe)
 * @param hours - The number of hours to add to the current date
 * @returns The date that is N hours in the future from now
 */
export const hoursFromNow = (hours: number): Date => {
  if (!Number.isFinite(hours) || hours <= 0)
    throw new Error('Hours must be a positive number');

  return new Date(Date.now() + hours * 60 * 60 * 1000);
};
