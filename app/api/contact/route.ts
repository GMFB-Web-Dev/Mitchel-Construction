import { Resend } from "resend";
import { ContactEnquiryEmail } from "@/emails/contact-enquiry";
import { isTurnstileTestKey, verifyTurnstile } from "@/lib/turnstile";
import { exactRecipient, contactFailureRecord, type ContactStage, type ContactErrorClass } from "@/lib/contact-diagnostics";

export const runtime = "nodejs";
const HOST = "mitchellconstruction.co.nz";
const recipientAllowlist = ["office@mitchellconstruction.co.nz"];
const knownFormIds = ["mitchell-contact"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;
const buckets = new Map<string,{count:number;expiry:number}>();
const maxBody = 20_000;
const headers = {"Cache-Control":"no-store"};
const failMessage = "We couldn’t send your message. Please try again or call 07 847 1204.";
function reply(ok: boolean, message: string, status: number) {return Response.json({ok,message},{status,headers});}
async function readBounded(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json") || Number(request.headers.get("content-length")) > maxBody || !request.body) return null;
  const reader=request.body.getReader(); let text=""; let length=0; const decoder=new TextDecoder();
  try {
    for (;;) { const {done,value}=await reader.read(); if (done) break; length+=value.byteLength; if (length>maxBody){await reader.cancel();return null;} text+=decoder.decode(value,{stream:true});}
    text+=decoder.decode();
    const input=JSON.parse(text);
    return input && typeof input==="object" && !Array.isArray(input) ? input as Record<string,unknown> : null;
  } catch {return null;} finally {reader.releaseLock();}
}
function limited(email:string) {
  const now=Date.now();
  for (const [key,b] of buckets) if (b.expiry<=now) buckets.delete(key);
  if (buckets.size>=2048&&!buckets.has(email)) return true;
  const b=buckets.get(email)??{count:0,expiry:now+300000};
  if (b.count>=12) return true; b.count++;buckets.set(email,b);return false;
}
function textField(value:unknown,max:number){return typeof value==="string"&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)?value.trim():null;}

export async function POST(request: Request) {
  let requestId: unknown;
  function fail(stage:ContactStage,errorClass:ContactErrorClass,message:string,status:number,providerStatus?:unknown){
    console.warn(JSON.stringify(contactFailureRecord({stage,errorClass,status,requestId,formId:"mitchell-contact",knownFormIds,providerStatus})));
    return reply(false,message,status);
  }
  const host=request.headers.get("host")??new URL(request.url).host;
  const origin=request.headers.get("origin");
  if (origin&&origin!==`https://${host}`&&origin!==`http://${host}`) return fail("origin","origin_mismatch",failMessage,403);
  const input=await readBounded(request); requestId=input?.submissionId;
  if (!input||typeof requestId!=="string"||!UUID.test(requestId)||input.website) return fail("parse","bad_form",failMessage,400);
  const name=textField(input.name,100),email=textField(input.email,254),message=textField(input.message,5000);
  if (!name||!email||!EMAIL.test(email)||!message||name.length<2||message.length<10||(input.privacy!==null&&input.privacy!==undefined&&input.privacy!=="read")) return fail("parse","invalid_fields","Please enter your name, a valid email, and a message.",422);
  const mode=process.env.CONTACT_MODE,vercelEnv=process.env.VERCEL_ENV;
  const isLocal=!process.env.VERCEL&&!vercelEnv&&/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host);
  const fixture=mode==="fixture"&&(isLocal||vercelEnv==="preview");
  const live=mode==="resend-live"&&vercelEnv==="production"&&host.toLowerCase()===HOST&&origin===`https://${HOST}`;
  if (!fixture&&!live) return fail("configuration","mode_unavailable",failMessage,503);
  const key=process.env.RESEND_API_KEY,from=process.env.CONTACT_FROM_EMAIL,recipient=exactRecipient(process.env.CONTACT_TO_EMAIL,recipientAllowlist);
  const secret=process.env.TURNSTILE_SECRET_KEY,siteKey=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!secret||!siteKey||isTurnstileTestKey(secret)!==fixture||isTurnstileTestKey(siteKey)!==fixture) return fail("configuration","challenge_config",failMessage,503);
  if (live&&(!key||!from||!recipient)) return fail("configuration","mail_config",failMessage,503);
  if (limited(email.toLowerCase())) return fail("rate_limit","rate_limited","Please wait before trying again.",429);
  const token=typeof input.turnstileToken==="string"?input.turnstileToken:null;
  const check=await verifyTurnstile({secret,token,hostname:HOST,fixture});
  if (check==="unavailable") return fail("turnstile","challenge_unavailable","The security check is unavailable. Try again shortly.",503);
  if (check!=="valid") return fail("turnstile","challenge_invalid","Please complete the security check and try again.",422);
  if (fixture) return reply(true,"Simulated enquiry validated. No email was sent.",200);
  if (!live||!key||!from||!recipient) return fail("configuration","mail_config",failMessage,503);
  // Only the confirmed office address receives an enquiry; no automatic customer confirmation.
  const resend=new Resend(key);
  try {
    const subject=`Website enquiry from ${name.replace(/[\r\n]+/g," ")}`;
    const response=await resend.emails.send({from,to:[recipient],replyTo:email,subject,react:ContactEnquiryEmail({name,email,message}),text:`New Mitchell Construction website enquiry\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,tags:[{name:"type",value:"contact-enquiry"}]},{idempotencyKey:`mitchell-contact/${requestId}`,signal:AbortSignal.timeout(7500)});
    if (response.data?.id) return reply(true,"Thanks — your message has been sent. We’ll be in touch soon.",200);
    const status=response.error?.statusCode??0;
    return fail("delivery",status===429||status>=500?"provider_unavailable":"provider_rejected",failMessage,502,status);
  } catch {return fail("delivery","delivery_error",failMessage,502);}
}
