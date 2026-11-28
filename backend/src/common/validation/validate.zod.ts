import { z, ZodError } from 'zod';
import { errorMessage, parseBoolean } from '@/utils/helper.utils';
import {
  DATE_REGEX,
  ONLY_DIGIT_REGEX,
  TIME_REGEX,
} from '@/common/validation/regex';
import { ValidatorType } from '@/common/decorators/validator.decorator';

// Union Message
export const unionMessage = (
  literals: string[] | Record<string, any>,
  key?: string,
) => {
  const values = Array.isArray(literals) ? literals : Object.values(literals);
  return `${key ? key + ' must' : 'Must'} be one of the following: ${Array.from(new Set(values)).join(', ')}`;
};

// Enum Validation
export const validEnumSchema = <T extends Record<string, string>>(
  enumObj: T,
  key?: string,
) => {
  return z.enum(enumObj, {
    error: unionMessage(Object.values(enumObj), key),
  });
};

// Enum Union Validation
export const validEnumUnionSchema = <
  T extends Record<string, string>,
  L extends readonly string[],
>(
  enumObj: T,
  literals: L,
  key?: string,
) => {
  return z.union([z.enum(enumObj), z.enum(literals)], {
    error: unionMessage([...Object.values(enumObj), ...literals], key),
  });
};

/**
 * Multiple Enum Input Comma Separated Validation
 * @param enumObj - The enum object
 * @returns A Zod schema that validates a comma separated list of valid enum values
 * @returns An array of the valid enum values
 */
export const multipleEnumInputCommaSeparatedSchema = <
  T extends Record<string, string>,
>(
  enumObj: T,
) => {
  // Get all enum values
  const enumValues = Object.values(enumObj);

  // Get all values from a comma separated string
  const getValues = (value: string) =>
    value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);

  return z
    .string()
    .refine(
      (value) => {
        return getValues(value).every((v) => enumValues.includes(v));
      },
      {
        error:
          'Invalid input, must be a comma separated list of valid values: ' +
          enumValues.join(', '),
      },
    )
    .transform((value) => getValues(value).map((v) => v as T[keyof T]));
};

// Boolean Validation
export const validBooleanSchema = () => {
  return z
    .union([z.string(), z.boolean()], {
      error: 'Must be a boolean value, like true or false',
    })
    .optional()
    .transform((p) => (p ? parseBoolean(p) : p === false ? false : undefined));
};

// Date Schema (YYYY-MM-DD)
export const validDateSchema = (endOfDay = false) =>
  z
    .string()
    .regex(DATE_REGEX, 'Invalid Date Format, Eg. YYYY-MM-DD')
    .refine(
      (d) => new Date(d).toString() !== 'Invalid Date',
      'Not a valid Date, Please provide a valid Date',
    )
    .transform((d) => {
      const date = new Date(d);
      if (endOfDay) date.setHours(23, 59, 59, 999);
      return date;
    });

// Full Date Schema (YYYY-MM-DD HH:MM:SS)
export const validFullDateSchema = () => {
  return validStringSchema({ min: 11 })
    .refine(
      (d) => new Date(d).toString() !== 'Invalid Date',
      'Not a valid Date, Please provide a valid Date',
    )
    .transform((d) => new Date(d));
};

// Time Schema (HH:MM)
export const validTimeSchema = () =>
  z.string().regex(TIME_REGEX, 'Invalid Time Format, Eg. HH:MM');

// String
export const validStringSchema = (params?: {
  min?: number;
  max?: number;
  length?: number;
  regex?: RegExp;
  onlyDigits?: boolean;
}) => {
  const { min, max, length, regex, onlyDigits } = params || {};

  // Schema
  let s = z.string('Input must be a valid string').trim();

  // Validate
  if (min) s = s.min(min, `Input must be minimum ${min} characters`);
  if (max) s = s.max(max, `Input can't be more than ${max} characters`);
  if (length)
    s = s.length(length, `Input must be exactly ${length} characters`);
  if (regex) s = s.regex(regex, `Input must match the regex ${regex}`);
  if (onlyDigits)
    s = s.regex(ONLY_DIGIT_REGEX, 'Input must contain only digits');

  return s;
};

// Email Validation
export const validEmailSchema = () => {
  return z
    .email('Please provide a valid email address')
    .trim()
    .transform((value) => (value ? value.toLowerCase() : undefined));
};

// Valid Number
export const validNumberSchema = (params?: {
  min?: number;
  max?: number;
  isInt?: boolean;
}) => {
  const { min, max, isInt } = params || {};

  // Schema
  let n = z.number('Input must be a valid number');

  // Validate
  if (min) n = n.min(min, `Input must be minimum ${min}`);
  if (max) n = n.max(max, `Input can't be more than ${max}`);
  if (isInt) n = n.refine(Number.isInteger, 'Input must be an integer');

  return n;
};

// URL Schema
export const validUrlSchema = () => {
  const validUrl = ['https://', 'http://'];

  return validStringSchema()
    .refine(
      (value) => {
        // Add protocol temporarily for validation
        const url = validUrl.some((v) => value.startsWith(v))
          ? value
          : `http://${value}`;

        try {
          const parsed = new URL(url);

          // Must have valid hostname with dot (.)
          return (
            parsed.hostname.includes('.') &&
            !parsed.hostname.startsWith('.') &&
            !parsed.hostname.endsWith('.')
          );
        } catch {
          return false;
        }
      },
      {
        error: 'Please provide a valid URL',
      },
    )
    .transform((value) => {
      // Normalize → ensure protocol
      if (!validUrl.some((v) => value.startsWith(v))) {
        return `http://${value}`;
      }
      return value;
    });
};

// Valid Media
export const validMediaSchema = () => {
  return z
    .string()
    .min(64, { error: 'Please provide a valid media token [key]' });
};

// Parse Update Schema
export const parseUpdateSchema = <T extends object>(schema: z.ZodType<T>) => {
  return schema.refine((d) => Object.keys(d).length > 0, {
    error: 'At least one field is required',
  });
};

// Exactly One of Phone or Email
export const PHONE_EMAIL_ERROR_PATH = ['phone', 'or', 'email'];

export const validateExactlyOneOfPhoneOrEmail = <
  T extends { phone?: string; email?: string },
>(
  data: T,
) => {
  const hasPhone = !!data.phone;
  const hasEmail = !!data.email;

  if (!hasPhone && !hasEmail) {
    return false;
  }

  if (hasPhone && hasEmail) {
    return false;
  }

  return true;
};

// Email Validation
export const emailValidationSchema = z.object({
  email: z.email('Please provide a valid email address').trim().toLowerCase(),
});

// Phone Validation
export const phoneValidationSchema = z.object({
  phone: validStringSchema({ length: 10 }).regex(
    ONLY_DIGIT_REGEX,
    'Phone number must contain only digits',
  ),
});

// Password Validation
export const passwordValidationSchema = z.object({
  password: validStringSchema({ min: 8, max: 99 })
    .refine((val) => /[a-z]/.test(val), {
      error: 'Password must include a lowercase letter.',
    })
    .refine((val) => /[A-Z]/.test(val), {
      error: 'Password must include an uppercase letter.',
    })
    .refine((val) => /[0-9]/.test(val), {
      error: 'Password must include a number.',
    })
    .refine((val) => /[^A-Za-z0-9]/.test(val), {
      error: 'Password must include a special character.',
    })
    .refine((val) => !/\s/.test(val), {
      error: 'Password must not contain any spaces.',
    }),
});

// OTP Validation
export const otpValidationSchema = z.object({
  otp: validStringSchema({ min: 4, max: 10 }),
});

// Valid Media Key Schema
export const validMediaKeySchema = z.object({
  url: validUrlSchema(),
  token: validMediaSchema(),
});

// Prettify Error
export const prettifyError = (error: Error, type: ValidatorType): string[] => {
  if (error instanceof ZodError) {
    const rawErrors = z.prettifyError(error).split('\n');
    const errors: string[] = [];

    // Loop through raw errors and create error messages
    // Each pair of errors is a single error message
    for (let i = 0; i < rawErrors.length; i += 2) {
      const msg = `${rawErrors[i].trim()} ${rawErrors[i + 1].trim()}`;
      errors.push(`${msg} in [${type}]`);
    }

    return errors;
  }

  // Default Error
  return [errorMessage(error)];
};

export type ValidMediaKeyType = z.infer<typeof validMediaKeySchema>;
