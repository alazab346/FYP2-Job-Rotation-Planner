// Outgoing email (D-37) with nodemailer. In development the SMTP server is the
// Mailpit container (docker-compose.yml), which only catches the emails.
import nodemailer from "nodemailer";
import { config, mailConfig } from "../config.js";

const transport = nodemailer.createTransport({
  host: mailConfig.host,
  port: mailConfig.port,
  secure: mailConfig.secure,
  auth: mailConfig.user ? { user: mailConfig.user, pass: mailConfig.password } : undefined,
});

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sends the one-time reset link. The token travels in the URL fragment (#), which browsers never send to servers. */
export async function sendPasswordResetEmail(to: string, name: string, token: string) {
  const link = `${config.webOrigin}/reset-password#token=${token}`;
  const minutes = mailConfig.resetLinkMinutes;
  await transport.sendMail({
    from: mailConfig.from,
    to,
    subject: "Reset your Job Rotation Planner password",
    text:
      `Hello ${name},\n\n` +
      `Someone asked to reset the password of your Job Rotation Planner account.\n` +
      `Open this link within ${minutes} minutes to choose a new password (it works once):\n\n${link}\n\n` +
      `If you did not ask for this, ignore this email; your password stays the same.\n`,
    html:
      `<p>Hello ${escapeHtml(name)},</p>` +
      `<p>Someone asked to reset the password of your Job Rotation Planner account.</p>` +
      `<p><a href="${link}">Choose a new password</a> (works once, within ${minutes} minutes).</p>` +
      `<p>If you did not ask for this, ignore this email; your password stays the same.</p>`,
  });
}
