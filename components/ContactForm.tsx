"use client";
import Script from "next/script";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};
function provider() { return (window as Window & { turnstile?: TurnstileApi }).turnstile; }

function mountTurnstile(form: HTMLFormElement, status: HTMLElement, siteKey: string, signal: AbortSignal) {
  const container = document.createElement("div");
  container.dataset.replicaTurnstile = "1";
  container.style.width = "100%";
  status.before(container);
  let widget: string | undefined;
  let pending: { resolve: (token: string) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> } | undefined;
  function finish(error?: Error, token?: string) {
    if (!pending) return;
    const task = pending;
    pending = undefined;
    clearTimeout(task.timer);
    if (error || !token) task.reject(error ?? new Error("No security token"));
    else task.resolve(token);
  }
  function reset() {
    finish(new Error("Security check reset"));
    if (widget !== undefined) {
      try { provider()?.reset(widget); } catch { widget = undefined; container.replaceChildren(); }
    }
  }
  signal.addEventListener("abort", () => {
    finish(new Error("Security check cancelled"));
    if (widget !== undefined) {
      try { provider()?.remove(widget); } catch { /* page is unmounting */ }
    }
    container.remove();
  }, { once: true });
  return {
    reset,
    async token() {
      let api = provider();
      for (let attempt = 0; !api && attempt < 60 && !signal.aborted; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        api = provider();
      }
      if (!api || signal.aborted || !form.isConnected) throw new Error("Security check unavailable");
      if (widget === undefined) {
        widget = api.render(container, {
          sitekey: siteKey,
          action: "enquiry",
          execution: "execute",
          appearance: "interaction-only",
          "response-field": false,
          retry: "never",
          callback: (token: string) => finish(undefined, token),
          "error-callback": () => { finish(new Error("Security check failed")); return true; },
          "expired-callback": () => finish(new Error("Security check expired")),
          "timeout-callback": () => finish(new Error("Security check timed out")),
          "unsupported-callback": () => finish(new Error("Security check unsupported")),
        });
      }
      const widgetId = widget;
      const activeApi = api;
      return new Promise<string>((resolve, reject) => {
        pending = { resolve, reject, timer: setTimeout(() => finish(new Error("Security check timed out")), 90_000) };
        try { activeApi.execute(widgetId); } catch { finish(new Error("Security check unavailable")); }
      });
    },
  };
}


export function ContactForm() {
  const [status, setStatus] = useState<{ type: "idle" | "sending" | "success" | "error"; message: string }>({ type: "idle", message: "" });
  const formRef = useRef<HTMLFormElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const challenge = useRef<ReturnType<typeof mountTurnstile> | null>(null);
  const cachedRequest = useRef({ signature: "", uuid: "" });
  const sending = useRef(false);
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    const controller = new AbortController();
    if (key && formRef.current && statusRef.current) challenge.current = mountTurnstile(formRef.current, statusRef.current, key, controller.signal);
    return () => { controller.abort(); challenge.current = null; };
  }, [key]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form);
    const payload = { name: data.get("name"), email: data.get("email"), message: data.get("message"), website: data.get("website"), privacy: data.get("terms") };
    const signature = JSON.stringify(payload);
    if (cachedRequest.current.signature !== signature) cachedRequest.current = { signature, uuid: crypto.randomUUID() };
    sending.current = true;
    setStatus({ type: "sending", message: "Completing security check…" });
    try {
      if (!challenge.current) throw new Error("Security check unavailable. Please try again or call 07 847 1204.");
      const token = await challenge.current.token();
      setStatus({ type: "sending", message: "Sending your message…" });
      const response = await fetch("/api/contact/", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload, submissionId:cachedRequest.current.uuid, turnstileToken:token})});
      const result = await response.json() as {ok?:boolean;message?:string};
      if (!response.ok || !result.ok) throw new Error(result.message || "Unable to send your message.");
      form.reset();
      cachedRequest.current = { signature: "", uuid: "" };
      setStatus({type:"success",message:result.message || "Thanks — your message has been sent. We’ll be in touch soon."});
    } catch (error) {
      setStatus({type:"error",message:error instanceof Error ? error.message : "Unable to send your message. Please try again."});
    } finally {
      challenge.current?.reset();
      sending.current = false;
    }
  }
  return (
    <>
      {key && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />}
      <form ref={formRef} className="contact-form" aria-label="Mitchell Construction enquiry" data-clarity-mask="true" onSubmit={submit} noValidate>
        <label className="full">Name<input name="name" autoComplete="name" placeholder="Name" required maxLength={100} /></label>
        <label className="full">Email<input name="email" type="email" autoComplete="email" placeholder="Enter your email" required maxLength={254} /></label>
        <label className="full">Message<textarea name="message" placeholder="Type your message here..." rows={6} required maxLength={5000} /></label>
        <label className="contact-honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <div className="full"><label className="check"><input name="terms" type="checkbox" value="read" /> <span>I have read the Privacy Policy (optional)</span></label> <Link href="/privacy-policy">Read our Privacy Policy</Link><p>We use your details to respond to your enquiry.</p></div>
        <button className="button outline-blue" type="submit" disabled={status.type==="sending"}>{status.type==="sending"?"SENDING…":"SUBMIT"}</button>
        <p ref={statusRef} className={`form-status full ${status.type}`} role={status.type==="error"?"alert":"status"} aria-live="polite">{status.message}</p>
      </form>
    </>
  );
}
