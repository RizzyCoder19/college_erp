/**
 * Server-side runtime environment & secret validation (SEC-07).
 * Never import this module from client components ("use client").
 */

export interface EnvValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const SENSITIVE_PUBLIC_ENV_PATTERN = /(SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ROLE|ACCESS_KEY|SAS_TOKEN)/i;

/**
 * Redacts potential secret/token/credential substrings from logs or error messages.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED]")
    .replace(/(password|secret|token|service_role|api_key|apikey)\s*[:=]\s*(['"]?)[^\s,'";}]+\2/gi, "$1=[REDACTED]")
    .replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+(@)/gi, "$1[REDACTED]$2");
}

/**
 * Validates required server-side environment variables and blocks secret leakage
 * via NEXT_PUBLIC_* client-exposed environment variables.
 */
export function validateRuntimeEnvironment(
  env: Record<string, string | undefined> = process.env
): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isProduction = env.NODE_ENV === "production" || env.VERCEL === "1";

  // 1. Database configuration
  const dbUrl = env.DATABASE_URL?.trim();
  if (!dbUrl) {
    errors.push("DATABASE_URL is required.");
  } else if (isProduction && dbUrl.startsWith("file:") && env.ALLOW_SQLITE_PRODUCTION !== "true") {
    errors.push("Production environment must not use a local SQLite file DATABASE_URL without explicit ALLOW_SQLITE_PRODUCTION=true.");
  }

  // 2. Storage provider secrets in production
  const storageProvider = (env.STORAGE_PROVIDER ?? "LOCAL_PRIVATE").trim().toUpperCase();
  if (isProduction) {
    if (storageProvider === "SUPABASE") {
      if (!env.SUPABASE_URL?.trim()) errors.push("SUPABASE_URL is required when STORAGE_PROVIDER=SUPABASE.");
      if (!env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        errors.push("SUPABASE_SERVICE_ROLE_KEY is required when STORAGE_PROVIDER=SUPABASE.");
      }
      if (!env.SUPABASE_STORAGE_BUCKET?.trim()) {
        errors.push("SUPABASE_STORAGE_BUCKET is required when STORAGE_PROVIDER=SUPABASE.");
      }
    } else if (storageProvider === "S3") {
      if (!env.S3_BUCKET?.trim()) errors.push("S3_BUCKET is required when STORAGE_PROVIDER=S3.");
      if (!env.S3_ACCESS_KEY_ID?.trim()) errors.push("S3_ACCESS_KEY_ID is required when STORAGE_PROVIDER=S3.");
      if (!env.S3_SECRET_ACCESS_KEY?.trim()) {
        errors.push("S3_SECRET_ACCESS_KEY is required when STORAGE_PROVIDER=S3.");
      }
    } else if (storageProvider === "LOCAL_PRIVATE") {
      warnings.push("STORAGE_PROVIDER=LOCAL_PRIVATE is active in production; ensure persistent volume storage.");
    }
  }

  // 3. Ensure no secrets are placed in NEXT_PUBLIC_* variables (which Next.js inlines into client bundles)
  for (const [key, val] of Object.entries(env)) {
    if (key.startsWith("NEXT_PUBLIC_") && val && val.trim().length > 0 && SENSITIVE_PUBLIC_ENV_PATTERN.test(key)) {
      errors.push(`Client-exposed variable ${key} must never hold a secret or credential.`);
    }
  }

  // 4. Reject placeholder values in production
  if (
    isProduction &&
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() === "your-supabase-service-role-key"
  ) {
    errors.push("SUPABASE_SERVICE_ROLE_KEY contains an unconfigured placeholder value.");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Fails closed in production if required environment configuration is missing or unsafe.
 */
export function assertProductionEnvironment(
  env: Record<string, string | undefined> = process.env
): void {
  const isProduction = env.NODE_ENV === "production" || env.VERCEL === "1";
  if (!isProduction || env.NEXT_PHASE === "phase-production-build") return;

  const result = validateRuntimeEnvironment(env);
  if (!result.valid) {
    throw new Error(`Invalid production environment configuration: ${result.errors.join(" ")}`);
  }
}
