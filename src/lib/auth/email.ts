import nodemailer from 'nodemailer';

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  actionUrl?: string;
}

export interface EmailSendResult {
  sent: boolean;
  provider: 'resend' | 'brevo' | 'smtp' | 'smtp-webhook' | 'console-dev' | 'unconfigured';
  previewUrl?: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseFromHeader(rawFrom: string): { name: string; email: string } {
  const trimmed = rawFrom.trim();
  const match = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, '') || 'Emanuel.P',
      email: match[2].trim(),
    };
  }
  return { name: 'Emanuel.P', email: trimmed };
}

export function renderBrandedEmailHtml(params: {
  heading: string;
  greeting: string;
  message: string;
  ctaLabel: string;
  ctaUrl: string;
  note?: string;
}): string {
  const heading = escapeHtml(params.heading);
  const greeting = escapeHtml(params.greeting);
  const message = escapeHtml(params.message);
  const ctaLabel = escapeHtml(params.ctaLabel);
  const ctaUrl = escapeHtml(params.ctaUrl);
  const note = params.note ? escapeHtml(params.note) : '';

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:18px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;background:linear-gradient(135deg,#4f46e5,#6366f1);color:#ffffff;">
                <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Emanuel.P</div>
                <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;line-height:1.3;">${heading}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#111827;">${greeting}</p>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#374151;">${message}</p>
                <p style="margin:0 0 24px;">
                  <a href="${ctaUrl}" style="display:inline-block;padding:12px 24px;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:10px;">${ctaLabel}</a>
                </p>
                <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#6b7280;">Si el botón no funciona, copiá y pegá este enlace en tu navegador:</p>
                <p style="margin:0 0 18px;font-size:11px;word-break:break-all;color:#4f46e5;">${ctaUrl}</p>
                ${note ? `<p style="margin:0;padding-top:14px;border-top:1px solid #f3f4f6;font-size:12px;line-height:1.5;color:#6b7280;">${note}</p>` : ''}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/**
 * Abstraction for transactional emails (account verification, password reset).
 * Supports free providers out of the box in priority order:
 *   1. Resend API (RESEND_API_KEY)
 *   2. Brevo API (BREVO_API_KEY — 300/day free, works with verified Gmail)
 *   3. Standard SMTP via Nodemailer (SMTP_HOST + SMTP_USER + SMTP_PASS — Gmail App Password free!)
 *   4. Generic EMAIL_WEBHOOK_URL
 * Falls back to safe console preview in development only.
 */
export async function sendTransactionalEmail(payload: EmailPayload): Promise<EmailSendResult> {
  const defaultFrom =
    process.env.EMAIL_FROM?.trim() ||
    (process.env.SMTP_USER?.trim()
      ? `Emanuel.P <${process.env.SMTP_USER.trim()}>`
      : 'Emanuel.P <no-reply@emanuelp.edu.ar>');

  // 1) Resend API
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: defaultFrom,
          to: [payload.to],
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
        }),
      });
      if (res.ok) {
        return { sent: true, provider: 'resend' };
      }
      console.error('[email:resend] Delivery failed:', res.status, await res.text().catch(() => ''));
    } catch (err) {
      console.error('[email:resend] Error sending email:', err);
    }
  }

  // 2) Brevo API (free 300 emails/day without custom domain)
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  if (brevoApiKey) {
    try {
      const sender = parseFromHeader(defaultFrom);
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': brevoApiKey,
        },
        body: JSON.stringify({
          sender: { name: sender.name, email: sender.email },
          to: [{ email: payload.to }],
          subject: payload.subject,
          textContent: payload.text,
          htmlContent: payload.html,
        }),
      });
      if (res.ok) {
        return { sent: true, provider: 'brevo' };
      }
      console.error('[email:brevo] Delivery failed:', res.status, await res.text().catch(() => ''));
    } catch (err) {
      console.error('[email:brevo] Error sending email:', err);
    }
  }

  // 3) Standard SMTP via Nodemailer (works out of the box with Gmail SMTP App Password)
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env.SMTP_PORT || '465');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      await transporter.sendMail({
        from: defaultFrom,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      console.error('[email:smtp] Error sending email:', err);
    }
  }

  // 4) Generic webhook
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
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
        body: JSON.stringify({
          from: defaultFrom,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
        }),
      });
      if (res.ok) {
        return { sent: true, provider: 'smtp-webhook' };
      }
      console.error('[email:webhook] Delivery failed:', res.status);
    } catch (err) {
      console.error('[email:webhook] Error sending email:', err);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[email:dev] To=${payload.to} | Subject=${payload.subject}`);
    if (payload.actionUrl) {
      console.info(`[email:dev] ActionURL=${payload.actionUrl}`);
    }
    return { sent: false, provider: 'console-dev', previewUrl: payload.actionUrl };
  }

  console.warn(
    '[email] No email provider configured in production (set SMTP_HOST/SMTP_USER/SMTP_PASS, BREVO_API_KEY, or RESEND_API_KEY).'
  );
  return { sent: false, provider: 'unconfigured' };
}

export function getAppBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
