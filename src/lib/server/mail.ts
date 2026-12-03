import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { publisher } from "@/lib/legal";

let transport: Transporter | null = null;

/** True when the mailbox of the site is configured (SMTP_* in the environment). */
export const mailReady = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD);

/** Sends one message from the mailbox of the site (plain text, HTML alongside if given). Throws when it does not leave. */
export async function sendMail(message: { to: string; subject: string; text: string; html?: string }) {
  if (!mailReady()) throw new Error("mail_not_configured");
  const port = Number(process.env.SMTP_PORT ?? 465);
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  await transport.sendMail({
    from: `"${publisher.brand}" <${process.env.SMTP_USER}>`,
    replyTo: publisher.email,
    ...message,
  });
}
