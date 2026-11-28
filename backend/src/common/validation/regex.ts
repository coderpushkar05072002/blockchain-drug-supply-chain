/**
 * Username RegEx
 *
 * @description
 * - Must be at least 4 characters long
 * - Must be at most 20 characters long
 * - Must not start with a dot or an underscore
 * - Must not end with a dot or an underscore
 * - Must only contain letters, numbers, dots, and underscores
 */
export const USERNAME_REGEX = /^(?![._])[a-z0-9._]{4,20}(?<![._])$/;

/**
 * Email RegEx
 *
 * @description
 * - Must contain only letters, numbers, dots, and underscores
 */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Time RegEx
 *
 * @description
 * - Must be in the format HH:MM
 * - Must be a valid time
 */
export const TIME_REGEX = /^(?:[01]?\d|2[0-3]):[0-5]?\d$/;

/**
 * Date RegEx
 *
 * @description
 * - Must be in the format YYYY-MM-DD
 * - Must be a valid date
 */
export const DATE_REGEX = /\d{4}-\d{2}-\d{2}/;

/**
 * Only Digit RegEx
 *
 * @description
 * - Must contain only digits
 */
export const ONLY_DIGIT_REGEX = /^\d+$/;

/**
 * Folder RegEx
 *
 * @description
 * - Must contain only letters, numbers, underscores
 * - no leading slash
 * - no trailing slash
 * - no empty segments
 * - no //
 */
export const FOLDER_REGEX = /^(?:[A-Za-z0-9_]+)(?:\/[A-Za-z0-9_]+)*$/;

/**
 * Hex 64 RegEx
 *
 * @description
 * - Must be 64 characters long
 * - Must contain only letters and numbers
 */
export const HEX_64_REGEX = /^[a-fA-F0-9]{64}$/;

/**
 *
 * Format: PREFIX-SEQUENCE-RANDOM (e.g. TKT-0001-A7F4)
 * @description
 * - Must be in the format PREFIX-SEQUENCE-RANDOM (e.g. TKT-0001-A7F4)
 * - Must be a valid sequence ID
 * - Must be a valid prefix
 * - Must be a valid sequence
 * - Must be a valid random
 * - Must be a valid alphanumeric
 */
export const SEQUENCE_ID_REGEX = /^[A-Za-z]{3}-\d{4,}-[A-Za-z0-9]{4}$/;
