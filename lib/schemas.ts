import { z } from "zod";
import { isReservedCode } from "@/lib/short-code";

export const MAX_URL_LENGTH = 2048;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * A destination link. Accepts "example.com/page" by assuming https.
 * Only http(s) to a real domain: no javascript:, data:, IPs or localhost.
 */
export const destinationUrl = z
  .string()
  .trim()
  .min(1, "Paste a link to shorten.")
  .max(MAX_URL_LENGTH, `Links can be at most ${MAX_URL_LENGTH} characters.`)
  .transform((value) => (HAS_SCHEME.test(value) ? value : `https://${value}`))
  .pipe(
    z.url({
      protocol: /^https?$/,
      hostname: z.regexes.domain,
      error: "Enter a full web address, like https://example.com/page.",
    }),
  );

/** Custom alias: lowercase letters, digits and inner hyphens, 3–32 chars. Empty means "pick one for me". */
export const ALIAS_MAX_LENGTH = 32;
export const customAlias = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/,
    "Use 3–32 lowercase letters, numbers or hyphens (not at the start or end).",
  )
  .refine((alias) => !isReservedCode(alias), "That name is reserved. Try another.");

export const EXPIRY_OPTIONS = {
  never: { label: "Never expires", hours: null },
  "1d": { label: "Expires in 1 day", hours: 24 },
  "7d": { label: "Expires in 7 days", hours: 24 * 7 },
  "30d": { label: "Expires in 30 days", hours: 24 * 30 },
} as const;
export type ExpiryOption = keyof typeof EXPIRY_OPTIONS;

export const createLinkSchema = z.object({
  url: destinationUrl,
  alias: z
    .string()
    .optional()
    .transform((value) => value?.trim() || undefined)
    .pipe(customAlias.optional()),
  expiresIn: z
    .enum(Object.keys(EXPIRY_OPTIONS) as [ExpiryOption, ...ExpiryOption[]])
    .catch("never"),
});

export type CreateLinkInput = z.input<typeof createLinkSchema>;
