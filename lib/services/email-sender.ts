/**
 * Transactional email sender (server-side only).
 *
 * Sends through SendGrid (`@sendgrid/mail`) when SENDGRID_API_KEY and a
 * sender address (SENDGRID_FROM_EMAIL or SMTP_FROM_EMAIL) are configured.
 * Otherwise it throws NotConfiguredError so callers never report an email
 * as sent when nothing was sent.
 *
 * Do not log recipients or message bodies from here or from callers.
 */
import { NotConfiguredError, ApiError, ErrorCode } from '@/lib/utils/errors'

export interface EmailAttachment {
  filename: string
  /** Base64-encoded content */
  content: string
  type?: string
}

export interface OutgoingEmail {
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  subject: string
  text?: string
  html?: string
  attachments?: EmailAttachment[]
}

export interface EmailSendResult {
  provider: 'sendgrid'
  messageId: string | null
}

function fromAddress(): string | undefined {
  return process.env.SENDGRID_FROM_EMAIL || process.env.SMTP_FROM_EMAIL || undefined
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SENDGRID_API_KEY && fromAddress())
}

export async function sendEmail(email: OutgoingEmail): Promise<EmailSendResult> {
  if (typeof window !== 'undefined') {
    throw new ApiError(ErrorCode.INTERNAL_ERROR, 'sendEmail must only be called on the server')
  }
  const apiKey = process.env.SENDGRID_API_KEY
  const from = fromAddress()
  if (!apiKey || !from) {
    throw new NotConfiguredError(
      'Email delivery is not configured (set SENDGRID_API_KEY and SENDGRID_FROM_EMAIL)',
      { integration: 'sendgrid' }
    )
  }
  if (!email.text && !email.html) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Email must have a text or html body')
  }

  const { default: sgMail } = await import('@sendgrid/mail')
  sgMail.setApiKey(apiKey)
  try {
    const [response] = await sgMail.send({
      to: email.to,
      ...(email.cc?.length ? { cc: email.cc } : {}),
      ...(email.bcc?.length ? { bcc: email.bcc } : {}),
      from,
      subject: email.subject,
      ...(email.text ? { text: email.text } : {}),
      ...(email.html ? { html: email.html } : {}),
      ...(email.attachments?.length
        ? {
            attachments: email.attachments.map((a) => ({
              filename: a.filename,
              content: a.content,
              type: a.type,
              disposition: 'attachment',
            })),
          }
        : {}),
    } as any)
    const header = response?.headers?.['x-message-id']
    return { provider: 'sendgrid', messageId: typeof header === 'string' ? header : null }
  } catch (error: any) {
    // SendGrid errors can echo the request; only keep status/code.
    throw new ApiError(ErrorCode.EXTERNAL_SERVICE_ERROR, 'Email provider rejected the message', {
      provider: 'sendgrid',
      statusCode: error?.code ?? error?.response?.statusCode,
    })
  }
}
