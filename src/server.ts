import "dotenv/config";
import app from "./app.js";
import { assertRuntimeConfig } from "./utils/session.js";

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port.");
}

assertRuntimeConfig();
app.listen(port, host, () => {
  console.info(`[api] Lunchmate API listening on port ${port}`);
});
