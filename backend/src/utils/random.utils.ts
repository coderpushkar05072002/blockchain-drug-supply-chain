import { randomBytes } from 'crypto';

/**
 * Generate a secure random numeric string of any length.
 * @param size Number of digits to generate (no limit, but large sizes may be slow).
 * @returns Random numeric string.
 */
export const randomNumber = (size: number = 6): string => {
  if (!Number.isInteger(size) || size <= 0) {
    throw new Error('Size must be a positive integer.');
  }

  const digits = [];
  const batchSize = 1024; // generate 1024 random bytes per batch for efficiency

  while (digits.length < size) {
    const bytes = randomBytes(batchSize);
    for (let i = 0; i < bytes.length && digits.length < size; i++) {
      // Convert each byte (0-255) into a digit (0-9)
      // bytes[i] % 10 gives a fair distribution
      digits.push((bytes[i] % 10).toString());
    }
  }

  return digits.join('');
};

/**
 * Generate a secure random alphanumeric string of any length.
 * @param length Number of characters to generate (no hard limit).
 * @returns Random alphanumeric string.
 */
export const randomString = (length: number = 32): string => {
  if (!Number.isInteger(length) || length <= 0)
    throw new Error('Length must be a positive integer.');

  const byteLength = Math.ceil(length / 2);
  return randomBytes(byteLength).toString('hex').slice(0, length);
};
