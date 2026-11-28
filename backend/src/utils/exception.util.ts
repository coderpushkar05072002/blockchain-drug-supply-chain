/**
 * Assert that a value is never
 * @param value - The value to assert
 * @returns The value
 */
export function assertNever(value: never, message: string): never {
  throw new Error(`${message}: ${value as string}`);
}
