import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { log } from "./logger";

/**
 * Transactional email (SRS 7.2, FR-ENQ-007, FR-TD-006). Optional: without EMAIL_SERVER (an
 * SMTP connection URL such as smtps://user:pass@smtp.example.com:465) and EMAIL_FROM,
 * messages are skipped. Sending happens after the record is saved; a failure is logged
 * and never undoes the save (BR-010). Addresses and message bodies are never logged.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  /** Short label for logs, e.g. "enquiry-notification". */
  template: string;
};

let transport: Transporter | undefined;

function config() {
  const server = process.env.EMAIL_SERVER?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  return server && from ? { server, from } : null;
}

export function isEmailConfigured(): boolean {
  return config() !== null;
}

export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const settings = config();
  if (!settings) return false;
  try {
    transport ??= nodemailer.createTransport(settings.server);
    await transport.sendMail({
      from: settings.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.replyTo && { replyTo: message.replyTo }),
    });
    return true;
  } catch (error) {
    log.error("email.send_failed", { template: message.template, error });
    return false;
  }
}
