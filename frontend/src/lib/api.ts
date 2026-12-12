export class ApiError extends Error {
  readonly status: number;

  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers,
  });

  let body: unknown = null;
  if (response.status !== 204) {
    const rawText = await response.text();
    if (rawText) {
      try {
        body = JSON.parse(rawText) as unknown;
      } catch {
        throw new ApiError(
          "Server API tidak merespons dengan benar. Pastikan backend (npm run api:dev) sudah berjalan.",
          response.status || 502,
        );
      }
    }
  }

  if (!response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
        ? body.message
        : response.status >= 500 && body === null
          ? "Server API tidak merespons. Pastikan backend (npm run api:dev) sudah berjalan."
          : "Permintaan gagal. Silakan coba kembali.";
    throw new ApiError(message, response.status);
  }

  return body as T;
}
