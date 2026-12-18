export type ResendConfig = { kind: "resend"; from: string; apiKey: string };
export type SmtpConfig = { kind: "smtp"; from: string; host: string; port: number; user: string; pass: string };
export type MailConfig = ResendConfig | SmtpConfig;

export type MailMessage = { to: string; subject: string; text: string };

export type MailResult = { sent: boolean; reason: "sent" | "not_configured" | "provider_rejected" };

export function readMailConfig(env: Record<string, string | undefined>): MailConfig | null {
  const from = env.MAIL_FROM?.trim() ?? "";
  if (!from) return null;
  const resend = env.RESEND_API_KEY?.trim() ?? "";
  if (resend) return { kind: "resend", from, apiKey: resend };
  const host = env.SMTP_HOST?.trim() ?? "";
  const user = env.SMTP_USER?.trim() ?? "";
  const pass = env.SMTP_PASS?.trim() ?? "";
  const port = Number(env.SMTP_PORT || "587");
  if (host && user && pass && Number.isInteger(port) && port > 0) {
    return { kind: "smtp", from, host, port, user, pass };
  }
  return null;
}

export function mailIsConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return readMailConfig(env) !== null;
}

/**
 * Envía solo si MAIL_FROM y un transporte (Resend o SMTP) están definidos.
 * No registra la clave ni la contraseña.
 */
export async function deliverNoticeEmail(
  message: MailMessage,
  env: Record<string, string | undefined> = process.env,
  deps?: {
    fetchImpl?: typeof fetch;
    sendSmtp?: (config: SmtpConfig, message: MailMessage) => Promise<void>;
  },
): Promise<MailResult> {
  const config = readMailConfig(env);
  if (!config) return { sent: false, reason: "not_configured" };
  try {
    if (config.kind === "resend") {
      const fetchImpl = deps?.fetchImpl ?? fetch;
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      });
      if (!response.ok) return { sent: false, reason: "provider_rejected" };
      return { sent: true, reason: "sent" };
    }
    if (deps?.sendSmtp) {
      await deps.sendSmtp(config, message);
      return { sent: true, reason: "sent" };
    }
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
    });
    await transport.sendMail({
      from: config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
    return { sent: true, reason: "sent" };
  } catch {
    return { sent: false, reason: "provider_rejected" };
  }
}
