/** Shared by the form and the action. Keep in sync with the reports_reason check in the DB. */
export const REPORT_REASONS = {
  phishing: "Phishing",
  malware: "Malware",
  spam: "Spam",
  other: "Other",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

export const DETAILS_MAX_LENGTH = 1000;
