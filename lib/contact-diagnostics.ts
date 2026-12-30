// Only bounded, non-content diagnostics are emitted. Never pass raw provider
// errors, request headers, email addresses, form fields or CAPTCHA tokens here.
export type ContactStage = "origin" | "parse" | "configuration" | "turnstile" | "rate_limit" | "delivery";
export type ContactErrorClass = "origin_mismatch" | "bad_form" | "invalid_fields" | "mode_unavailable" |
  "challenge_config" | "mail_config" | "rate_limited" | "challenge_unavailable" | "challenge_invalid" |
  "provider_rejected" | "provider_unavailable" | "delivery_error";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function exactRecipient(raw: string | undefined, archived: readonly string[]) {
  // Do not trim or normalise: an invisible, non-ASCII or appended character
  // in a configured address must fail instead of changing the destination.
  return raw && /^[\x21-\x7e]+$/.test(raw) && archived.length === 1 && raw === archived[0] ? raw : null;
}

export function contactFailureRecord(input: {
  stage: ContactStage; errorClass: ContactErrorClass; status: number;
  requestId?: unknown; formId?: unknown; knownFormIds: readonly string[]; providerStatus?: unknown;
}) {
  const { stage, errorClass, status, requestId, formId, knownFormIds, providerStatus } = input;
  return {
    event: "contact_failure",
    stage,
    errorClass,
    status,
    ...(typeof requestId === "string" && uuid.test(requestId) ? { requestId } : {}),
    ...(typeof formId === "string" && knownFormIds.includes(formId) ? { formId } : {}),
    ...(typeof providerStatus === "number" && Number.isInteger(providerStatus) && providerStatus >= 100 && providerStatus <= 599 ? { providerStatus } : {}),
  };
}
