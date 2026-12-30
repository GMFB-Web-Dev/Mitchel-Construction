import { eligibleCountry } from "@/lib/analytics-policy";
import { SITE_ORIGIN } from "@/lib/site-policy";

export function GET(request: Request) {
  // Do not store or return the IP, location, or raw headers.
  const branded = request.headers.get("host")?.toLowerCase() === new URL(SITE_ORIGIN).hostname;
  const privacySignal = request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1";
  const eligibleNZ = process.env.VERCEL_ENV === "production" && branded &&
    eligibleCountry(request.headers.get("x-vercel-ip-country"), request.headers.get("cf-ipcountry"));
  return Response.json({ eligibleNZ, privacySignal }, { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
