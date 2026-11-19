/**
 * "Report a problem" (docs/API.md "Reports"). What the reporter writes is sent as plain text to the
 * Limy team — the app says so before sending. Diary content is never attached automatically.
 */
import { z } from 'zod';

export const reportTargetTypeSchema = z.enum(['APP', 'PARTNER']);
export type ReportTargetType = z.infer<typeof reportTargetTypeSchema>;

export const reportReasonSchema = z.enum(['BUG', 'ACCOUNT', 'SAFETY', 'PRIVACY', 'OTHER']);
export type ReportReason = z.infer<typeof reportReasonSchema>;

export const reportStatusSchema = z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED']);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const REPORT_DETAILS_MAX = 2000;

export const createReportRequestSchema = z.strictObject({
  /** PARTNER reports concern the reporter's current partner; the server fills in who that is. */
  targetType: reportTargetTypeSchema,
  reason: reportReasonSchema,
  details: z.string().trim().min(1, 'Please tell us a little about it').max(REPORT_DETAILS_MAX),
});
export type CreateReportRequest = z.input<typeof createReportRequestSchema>;

export const createReportResponseSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type CreateReportResponse = z.infer<typeof createReportResponseSchema>;
