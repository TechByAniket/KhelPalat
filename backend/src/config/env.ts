import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().min(1).default("7d"),
  FRONTEND_ORIGIN: z
    .string()
    .min(1)
    .default("https://khelpalat.vercel.app,http://localhost:5173"),
  SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  SUPABASE_BUCKET_NAME: z.string().min(1).default("spl-players-photos"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().or(z.literal("")),
  SUPABASE_ANON_KEY: z.string().optional().or(z.literal("")),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

function extractSupabaseProjectRef(): string | null {
  const jwt = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  if (jwt) {
    const parts = jwt.split(".");
    if (parts.length >= 2) {
      try {
        const decoded = JSON.parse(
          Buffer.from(parts[1], "base64url").toString("utf8")
        ) as { ref?: string };
        if (decoded?.ref) return decoded.ref;
      } catch {
        // ignore malformed JWT
      }
    }
  }

  const dbMatch = env.DATABASE_URL.match(/postgres\.([a-z0-9]+):/i);
  if (dbMatch?.[1]) {
    return dbMatch[1];
  }

  return null;
}

export function resolveSupabaseStorageConfig(): {
  url: string | null;
  bucket: string;
  serviceRoleKey: string | null;
} {
  const configuredUrl = env.SUPABASE_URL?.trim().replace(/\/$/, "") || null;
  const derivedRef = configuredUrl ? null : extractSupabaseProjectRef();
  const url = configuredUrl ?? (derivedRef ? `https://${derivedRef}.supabase.co` : null);
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

  return {
    url,
    bucket: env.SUPABASE_BUCKET_NAME.trim() || "spl-players-photos",
    serviceRoleKey,
  };
}

const DEFAULT_ALLOWED_ORIGINS = [
  "https://khelpalat.vercel.app",
  "http://localhost:5173",
];

export function getAllowedOrigins(): string[] {
  const configured = env.FRONTEND_ORIGIN.split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]));
}

const DEV_ALLOWED_ORIGIN_PATTERNS = [
  /^https?:\/\/localhost(:\d+)?$/i,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/i,
  /^https:\/\/[a-z0-9-]+\.ngrok-free\.dev$/i,
  /^https:\/\/[a-z0-9-]+\.ngrok-free\.app$/i,
  /^https:\/\/[a-z0-9-]+\.ngrok\.io$/i,
];

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, "");
  if (getAllowedOrigins().includes(normalized)) {
    return true;
  }
  if (env.NODE_ENV === "development") {
    return DEV_ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(normalized));
  }
  return false;
}

export function corsOriginDelegate(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
): void {
  if (isOriginAllowed(origin)) {
    callback(null, true);
    return;
  }
  callback(new Error(`Origin ${origin} not allowed by CORS`));
}
