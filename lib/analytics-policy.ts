export type AnalyticsPreference = "allowed" | "denied" | null;
export function analyticsAllowed(input: {
  production: boolean;
  branded: boolean;
  checked: boolean;
  eligibleNZ: boolean;
  privacySignal: boolean;
  canRemember: boolean;
  preference: AnalyticsPreference;
}) {
  if (!input.production || !input.branded || !input.checked || input.privacySignal) return false;
  if (input.preference === "denied") return false;
  if (input.preference === "allowed") return true;
  return input.eligibleNZ && input.canRemember;
}

export function eligibleCountry(country: string | null, cloudflareCountry: string | null) {
  // Vercel's country is the positive signal. A contradictory proxy country
  // can only make us more conservative, never enable analytics.
  return country === "NZ" && (!cloudflareCountry || cloudflareCountry === "NZ");
}
