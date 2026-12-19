import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(16).optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
});

export const env = schema.parse(process.env);

/**
 * The address people use, when it is fixed (a domain with https, set in Docker or the cloud). Left empty on a computer
 * or a local network: the app then answers on whatever address it is opened with (localhost, 192.168.x.x, a PC name).
 */
export const fixedUrl = env.BETTER_AUTH_URL?.replace(/\/+$/, "") || null;
