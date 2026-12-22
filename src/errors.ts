import z from "zod";

/**
 * Turn anything thrown into a message meant for the end user.
 */
export function formatError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return z.prettifyError(error);
  }
  return error instanceof Error ? error.message : String(error);
}
