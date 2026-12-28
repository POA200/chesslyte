import { z } from "zod";

export function toFieldErrors(
  error: z.ZodError,
): Record<string, string[]> {
  const flattened = z.flattenError(error);
  return flattened.fieldErrors as Record<string, string[]>;
}
