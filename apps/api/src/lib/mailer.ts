// Outgoing email (D-37) with nodemailer, through the SMTP server configured in SMTP_HOST / SMTP_PORT / SMTP_USER /
// SMTP_PASSWORD / SMTP_SECURE / MAIL_FROM. In local development that can be the Mailpit container
// (docker-compose.yml), which only catches the emails. Credentials and codes are never logged.
import nodemailer from "nodemailer";
import { mailConfig, mailDeliveryConfigured } from "../config.js";
import { logger } from "./logger.js";
import { createMailReadiness } from "./mail-readiness.js";

const transport = nodemailer.createTransport({
  host: mailConfig.host,
  port: mailConfig.port,
  secure: mailConfig.secure,
  auth: mailConfig.user ? { user: mailConfig.user, pass: mailConfig.password } : undefined,
  // A mail server that does not answer must fail fast instead of hanging a request.
  connectionTimeout: 8_000,
  greetingTimeout: 8_000,
  socketTimeout: 15_000,
});

/**
 * Whether recovery emails can be delivered now: a cached, real check of the mail server (lib/mail-readiness.ts). Used by
 * /auth/options (so the screens say honestly when recovery is unavailable) and by POST /auth/forgot-password.
 */
export const mailReadiness = createMailReadiness({
  configured: () => mailDeliveryConfigured(),
  verify: () => transport.verify().then(() => undefined),
  onChange: (ready, reason) =>
    ready
      ? logger.info("mail service is ready for password-recovery emails")
      : logger.warn("mail service is not available: password-recovery emails cannot be delivered", { reason }),
});

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Builds the password-reset code email (exported for tests; contains the code, so it is never logged). */
export function passwordResetCodeEmail(name: string, code: string, minutes: number) {
  const subject = "Your Job Rotation Planner password reset code";
  const text =
    `Hello ${name},\n\n` +
    `We received a request to reset the password of your HICOM Engineering Job Rotation Planner account.\n\n` +
    `Your verification code is: ${code}\n\n` +
    `The code expires in ${minutes} minutes and can be used once.\n\n` +
    `Security notice: never share this code with anyone. HICOM Engineering staff will never ask you for it.\n` +
    `If you did not ask to reset your password, ignore this email; your password stays the same.\n`;
  const digits = code
    .split("")
    .map((d) => `<span style="display:inline-block;width:38px;margin:0 3px;padding:10px 0;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:26px;font-weight:700;color:#0f2742;text-align:center;font-family:Consolas,'Courier New',monospace;">${escapeHtml(d)}</span>`)
    .join("");
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr><td style="background:#0f2742;padding:18px 28px;color:#ffffff;font-size:16px;font-weight:700;letter-spacing:.04em;">HICOM ENGINEERING &middot; Job Rotation Planner</td></tr>
        <tr><td style="padding:28px;">
          <p style="margin:0 0 12px;font-size:15px;">Hello ${escapeHtml(name)},</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.5;">We received a request to reset the password of your account. Enter this verification code on the password reset screen:</p>
          <div style="text-align:center;margin:0 0 20px;" aria-label="Verification code ${escapeHtml(code)}">${digits}</div>
          <p style="margin:0 0 20px;font-size:14px;text-align:center;color:#475569;">The code expires in <strong>${minutes} minutes</strong> and can be used <strong>once</strong>.</p>
          <div style="margin:0 0 16px;padding:12px 14px;border-left:4px solid #b45309;background:#fef3c7;color:#78350f;font-size:13px;line-height:1.5;">
            <strong>Security notice:</strong> never share this code with anyone. HICOM Engineering staff will never ask you for it.
          </div>
          <p style="margin:0;font-size:13px;color:#64748b;line-height:1.5;">If you did not ask to reset your password, you can ignore this email; your password stays the same.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { subject, text, html };
}

/** Sends the six-digit password-reset code. */
export async function sendPasswordResetCode(to: string, name: string, code: string, minutes: number) {
  const { subject, text, html } = passwordResetCodeEmail(name, code, minutes);
  try {
    await transport.sendMail({ from: mailConfig.from, to, subject, text, html });
  } catch (e) {
    mailReadiness.noteSend(e); // a connection or login failure makes the screens say recovery is unavailable
    throw e;
  }
  mailReadiness.noteSend();
}
