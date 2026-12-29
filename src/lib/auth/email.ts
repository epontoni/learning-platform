export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  actionUrl?: string;
}

export interface EmailSendResult {
  sent: boolean;
  provider: 'smtp-webhook' | 'console-dev' | 'unconfigured';
  previewUrl?: string;
}

/**
 * Abstraction for transactional emails (account verification, password reset).
 * Uses SMTP_WEBHOOK_URL if configured; otherwise logs safely in development.
 * Never fabricates credentials or claims delivery when unconfigured in prod.
 */
export async function sendTransactionalEmail(payload: EmailPayload): Promise<EmailSendResult> {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL;
  const from = process.env.EMAIL_FROM || 'Emanuel.P <no-reply@emanuelp.edu.ar>';

  if (webhookUrl) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.EMAIL_WEBHOOK_TOKEN
            ? { Authorization: `Bearer ${process.env.EMAIL_WEBHOOK_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ from, to: payload.to, subject: payload.subject, text: payload.text, html: payload.html }),
      });
      if (res.ok) {
        return { sent: true, provider: 'smtp-webhook' };
      }
      console.error('[email] Webhook delivery failed:', res.status);
    } catch (err) {
      console.error('[email] Error sending email via webhook:', err);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[email:dev] To=${payload.to} | Subject=${payload.subject}`);
    if (payload.actionUrl) {
      console.info(`[email:dev] ActionURL=${payload.actionUrl}`);
    }
    return { sent: false, provider: 'console-dev', previewUrl: payload.actionUrl };
  }

  return { sent: false, provider: 'unconfigured' };
}

export function getAppBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
