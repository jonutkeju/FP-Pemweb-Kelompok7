import nodemailer from "nodemailer";

export class EmailConfigurationError extends Error {
  constructor() {
    super("Email delivery is not configured.");
    this.name = "EmailConfigurationError";
  }
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.MAIL_FROM;

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !password || !from) {
    throw new EmailConfigurationError();
  }

  return {
    auth: { user, pass: password },
    from,
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
  };
}

export function assertAdminOtpDeliveryConfigured(): void {
  getSmtpConfig();
}

export async function sendAdminOtpEmail(email: string, code: string): Promise<void> {
  const config = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    auth: config.auth,
    host: config.host,
    port: config.port,
    secure: config.secure,
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to: email,
      subject: "Kode verifikasi Admin Lunchmate",
      text: `Kode OTP Admin Anda: ${code}\nKode ini berlaku selama 1 menit dan hanya dapat digunakan sekali.`,
    });
  } finally {
    transporter.close();
  }
}
