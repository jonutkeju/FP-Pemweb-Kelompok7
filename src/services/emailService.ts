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
  assertEmailDeliveryConfigured();
}

export function assertEmailDeliveryConfigured(): void {
  getSmtpConfig();
}

export function assertTransactionalEmailConfigured(): void {
  getSmtpConfig();
  getFrontendUrl();
}

function getFrontendUrl(): string {
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) {
    throw new EmailConfigurationError();
  }

  let url: URL;
  try {
    url = new URL(frontendUrl);
  } catch {
    throw new EmailConfigurationError();
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new EmailConfigurationError();
  }

  return url.origin;
}

export async function sendPasswordActionEmail(
  email: string,
  token: string,
  purpose: "INITIAL_SETUP" | "PASSWORD_RESET",
  tenantId?: string,
): Promise<void> {
  const frontendUrl = getFrontendUrl();
  const link = new URL("/password/setup", frontendUrl);
  link.searchParams.set("token", token);
  const isInitialSetup = purpose === "INITIAL_SETUP";
  await sendMailSafe(
    email,
    isInitialSetup ? "Aktivasi akun Tenant Lunchmate" : "Reset password Lunchmate",
    [
      isInitialSetup ? "Akun Tenant Anda telah disetujui." : "Admin meminta reset password akun Anda.",
      "",
      ...(tenantId ? [`Tenant ID untuk login: ${tenantId}`, ""] : []),
      `Atur password melalui tautan ini: ${link.toString()}`,
      "Tautan berlaku selama 30 menit dan hanya dapat digunakan sekali.",
      "Jika Anda tidak meminta tindakan ini, abaikan email ini.",
    ].join("\n"),
    true,
  );
}

export async function sendTenantApplicationResultEmail(
  email: string,
  reason: string,
): Promise<void> {
  await sendMailSafe(
    email,
    "Pengajuan Tenant ditolak - Lunchmate",
    `Pengajuan Tenant Anda ditolak.\nAlasan: ${reason}`,
    true,
  );
}

async function sendMailSafe(to: string, subject: string, text: string, strict: boolean): Promise<void> {
  let config: ReturnType<typeof getSmtpConfig>;
  try {
    config = getSmtpConfig();
  } catch (error) {
    if (strict) {
      throw error;
    }
    console.warn(`[email] SMTP not configured; skipped sending "${subject}".`);
    return;
  }

  const transporter = nodemailer.createTransport({
    auth: config.auth,
    host: config.host,
    port: config.port,
    secure: config.secure,
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to,
      subject,
      text,
    });
  } catch (error) {
    if (strict) {
      throw error;
    }
    console.error(`[email] Failed to send "${subject}": ${error instanceof Error ? error.name : "UnknownError"}`);
  } finally {
    transporter.close();
  }
}

export async function sendAdminOtpEmail(email: string, code: string): Promise<void> {
  await sendMailSafe(
    email,
    "Kode verifikasi Admin Lunchmate",
    `Kode OTP Admin Anda: ${code}\nKode ini berlaku selama 1 menit dan hanya dapat digunakan sekali.`,
    true,
  );
}

export interface OrderReceiptEmailPayload {
  customerEmail: string;
  customerName: string;
  tenantName: string;
  queueId: string;
  totalPrice: number;
  items: Array<{
    menuName: string;
    quantity: number;
    unitPrice: number;
    notes: string | null;
    selectedAddons: Array<{
      groupName: string;
      optionName: string;
      extraPrice: number;
    }>;
  }>;
}

export async function sendOrderReceiptEmail(payload: OrderReceiptEmailPayload): Promise<void> {
  const formatRupiah = (amount: number) => `Rp ${amount.toLocaleString("id-ID")}`;

  const itemLines = payload.items.map((item, index) => {
    const addonTotal = item.selectedAddons.reduce((sum, addon) => sum + addon.extraPrice, 0);
    const subtotal = (item.unitPrice + addonTotal) * item.quantity;
    const addonsText =
      item.selectedAddons.length > 0
        ? `\n   Add-on: ${item.selectedAddons.map((a) => `${a.groupName}: ${a.optionName} (+${formatRupiah(a.extraPrice)})`).join(", ")}`
        : "";
    const notesText = item.notes ? `\n   Catatan: ${item.notes}` : "";
    return `${index + 1}. ${item.menuName} x${item.quantity} (${formatRupiah(item.unitPrice)}/item) = ${formatRupiah(subtotal)}${addonsText}${notesText}`;
  });

  const body = [
    `Halo ${payload.customerName},`,
    "",
    `Pesanan Anda di ${payload.tenantName} sedang diproses!`,
    `Nomor Antrean (Queue ID): ${payload.queueId}`,
    "",
    "Rincian Pesanan:",
    ...itemLines,
    "",
    `Total Pembayaran: ${formatRupiah(payload.totalPrice)}`,
    "",
    "Pantau layar display kantin untuk mengambil pesanan saat status berubah menjadi Ready.",
    "Terima kasih telah menggunakan Lunchmate.",
  ].join("\n");

  await sendMailSafe(
    payload.customerEmail,
    `Struk Pesanan ${payload.queueId} - ${payload.tenantName} (Lunchmate)`,
    body,
    false,
  );
}

export interface OrderCancellationEmailPayload {
  customerEmail: string;
  customerName: string;
  tenantName: string;
  orderId: string;
  queueId: string;
  reason: string;
  totalPrice: number;
}

export async function sendOrderCancellationEmail(payload: OrderCancellationEmailPayload): Promise<void> {
  const body = [
    `Halo ${payload.customerName},`,
    "",
    `Mohon maaf, pesanan Anda di ${payload.tenantName} (ID: ${payload.orderId}, Antrean: ${payload.queueId}) telah dibatalkan oleh tenant.`,
    `Alasan Pembatalan: ${payload.reason}`,
    `Nominal Transaksi: Rp ${payload.totalPrice.toLocaleString("id-ID")}`,
    "",
    "Silakan hubungi pihak tenant atau admin kantin untuk tindak lanjut lebih lanjut.",
    "Terima kasih, Lunchmate.",
  ].join("\n");

  await sendMailSafe(
    payload.customerEmail,
    `Pesanan Dibatalkan - ${payload.tenantName} (Lunchmate)`,
    body,
    false,
  );
}