/**
 * Email Alert API (administrators only)
 *
 * POST /api/alerts/email   body: { to: string | string[], subject, body }
 *
 * Sends an operational alert through lib/services/email-sender.ts. The caller picks the
 * recipients and the content, so this is restricted to administrators; otherwise any
 * signed-in user could use it as a mail relay. The body is sent as plain text.
 * Returns 503 when email delivery is not configured. Recipients and bodies are never
 * logged.
 * Requirements: 12.3
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api/route-guard';
import { sendEmail } from '@/lib/services/email-sender';
import { apiErrorResponse } from '@/lib/api/api-error-response';

const MAX_RECIPIENTS = 10;
const MAX_SUBJECT = 200;
const MAX_BODY = 100 * 1024;
const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/;

function validationError(message: string) {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let payload: any;
  try {
    payload = await request.json();
  } catch {
    return validationError('Invalid JSON body');
  }

  const { to, subject, body: emailBody } = payload ?? {};
  const recipients: unknown[] = Array.isArray(to) ? to : [to];
  if (
    recipients.length === 0 ||
    recipients.length > MAX_RECIPIENTS ||
    !recipients.every((r) => typeof r === 'string' && r.length <= 254 && EMAIL_RE.test(r))
  ) {
    return validationError(`to must be 1-${MAX_RECIPIENTS} valid email addresses`);
  }
  if (typeof subject !== 'string' || !subject.trim() || /[\r\n]/.test(subject) || subject.length > MAX_SUBJECT) {
    return validationError(`subject is required (single line, max ${MAX_SUBJECT} characters)`);
  }
  if (typeof emailBody !== 'string' || !emailBody.trim() || emailBody.length > MAX_BODY) {
    return validationError('body is required (max 100 KB)');
  }

  try {
    const result = await sendEmail({
      to: recipients as string[],
      subject,
      text: emailBody,
    });
    return NextResponse.json({ success: true, messageId: result.messageId });
  } catch (error) {
    // email-sender errors carry no recipient/body data.
    return apiErrorResponse(error, 'Failed to send email', 'alerts/email');
  }
}
