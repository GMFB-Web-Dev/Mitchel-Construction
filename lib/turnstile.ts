// Only server routes import this module. Never pass a secret to client code.
export const TURNSTILE_ACTION = "enquiry";
const testKey = /^[123]x0+(?:AA|BB|AB|FF)$/;
export function isTurnstileTestKey(value: string) { return testKey.test(value); }
export type Verification = "valid" | "invalid" | "unavailable";

export async function verifyTurnstile({
  secret, token, hostname, fixture = false, fetcher = fetch,
}: {
  secret: string;
  token: FormDataEntryValue | null;
  hostname: string;
  fixture?: boolean;
  fetcher?: typeof fetch;
}): Promise<Verification> {
  // Dummy test keys are never accepted on a live path.
  if (!secret || isTurnstileTestKey(secret) !== fixture) return "unavailable";
  if (typeof token !== "string" || !token || token.length > 2048) return "invalid";
  try {
    const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(6500),
      cache: "no-store",
    });
    if (!response.ok) return "unavailable";
    const result: { success?: unknown; hostname?: unknown; action?: unknown } = await response.json();
    if (result.success !== true) return "invalid";
    // Cloudflare's documented dummy response has example.com and no action.
    // The route enables this only for non-sending synthetic fixtures.
    return fixture
      ? result.hostname === "example.com" && result.action === undefined ? "valid" : "invalid"
      : result.hostname === hostname && result.action === TURNSTILE_ACTION ? "valid" : "invalid";
  } catch {
    return "unavailable";
  }
}
