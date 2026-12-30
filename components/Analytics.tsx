"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { analyticsAllowed, type AnalyticsPreference } from "@/lib/analytics-policy";
const preferenceKey = "mitchell.analytics.v1";
const googleTag = "GT-MJKDSHJX";
const clarityProject = "10128lohtcl";

function browserPrivacySignal() {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  const w = window as Window & { doNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || w.doNotTrack === "1";
}
function readPreference(): { value: AnalyticsPreference; canRemember: boolean } {
  let sessionChoice: AnalyticsPreference = null;
  try { const raw = sessionStorage.getItem(preferenceKey); if (raw === "allowed" || raw === "denied") sessionChoice = raw; } catch { /* session storage may be unavailable */ }
  if (location.hash === "#analytics-off") return { value: "denied", canRemember: false };
  try {
    const raw = localStorage.getItem(preferenceKey);
    localStorage.setItem(preferenceKey + ".probe", "1");
    localStorage.removeItem(preferenceKey + ".probe");
    return { value: sessionChoice === "denied" ? "denied" : raw === "allowed" || raw === "denied" ? raw : sessionChoice, canRemember: true };
  } catch {
    return { value: sessionChoice, canRemember: false };
  }
}
function stopTracking() {
  const w = window as Window & { gtag?: (...args: unknown[]) => void; clarity?: (...args: unknown[]) => void };
  w.gtag?.("consent", "update", {analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
  w.clarity?.("consentv2", {ad_Storage:"denied",analytics_Storage:"denied"});
}

// Google tag verified on legacy branded pages; Clarity project verified in the GMFB account for the exact branded domain.
// Loading is gated on the site's hostname, production and privacy preference.
export function Analytics({ production, hostname }: { production: boolean; hostname: string }) {
  const [state, setState] = useState({ branded: false, checked: false, eligibleNZ: false, privacySignal: false, canRemember: false, preference: null as AnalyticsPreference });
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const browserSignal = browserPrivacySignal();
    const choice = readPreference();
    const branded = location.hostname === hostname && location.protocol === "https:";
    let settled = false;
    function initial(eligibleNZ: boolean, serverSignal: boolean) {
      if (controller.signal.aborted || settled) return;
      settled = true;
      const privacySignal = browserSignal || serverSignal;
      setState({ branded, checked: true, eligibleNZ, privacySignal, canRemember: choice.canRemember, preference: choice.value });
      if (production && branded && !privacySignal && !choice.value && !eligibleNZ) setOpen(true);
    }
    if (!production || !branded) {
      Promise.resolve().then(() => initial(false, browserSignal));
    } else {
      const timeout = setTimeout(() => initial(false, browserSignal), 4000);
      fetch("/api/analytics-preferences/", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Privacy region unavailable");
          const data: { eligibleNZ?: unknown; privacySignal?: unknown } = await response.json();
          clearTimeout(timeout);
          initial(data.eligibleNZ === true, data.privacySignal === true);
        })
        .catch(() => { clearTimeout(timeout); initial(false, browserSignal); });
      controller.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== preferenceKey) return;
      if (event.newValue !== "allowed") stopTracking();
      location.reload();
    };
    window.addEventListener("storage", sync);
    return () => { controller.abort(); window.removeEventListener("storage", sync); };
  }, [production, hostname]);

  const allowed = analyticsAllowed({ production, ...state });
  useEffect(() => {
    if (!allowed) return;
    const w = window as Window & { gtag?: (...args: unknown[]) => void };
    function track(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!link || !w.gtag) return;
      if (link.protocol === "tel:") w.gtag("event", "click", {event_category:"phone",event_label:"phone_link"});
      else if ((link.protocol === "https:" || link.protocol === "http:") && link.hostname !== hostname)
        w.gtag("event", "click", {event_category:"external links",event_label:link.origin});
    }
    document.addEventListener("click", track);
    return () => document.removeEventListener("click", track);
  }, [allowed, hostname]);
  function choose(preference: "allowed" | "denied") {
    if (state.privacySignal && preference === "allowed") return;
    if (production && state.branded) {
      let remembered = false;
      try { localStorage.setItem(preferenceKey, preference); remembered = localStorage.getItem(preferenceKey) === preference; } catch { /* try session fallback */ }
      try {
        if (remembered) sessionStorage.removeItem(preferenceKey);
        else { sessionStorage.setItem(preferenceKey, preference); remembered = sessionStorage.getItem(preferenceKey) === preference; }
      } catch { /* browser may deny storage */ }
      if (preference === "denied" && !remembered && allowed) location.hash = "analytics-off";
      if (preference === "allowed" && location.hash === "#analytics-off") history.replaceState(history.state, "", location.pathname + location.search);
    }
    setState((current) => ({ ...current, preference }));
    setOpen(false);
    // Unmounting script tags cannot stop existing tracker code. Deny first,
    // then reload when tracking was running so both SDKs actually stop.
    if (preference === "denied" && allowed) {
      stopTracking();
      location.reload();
    }
  }
  return (
    <>
      {state.checked && (
        <div className="analytics-preferences" style={{position:"fixed",right:12,bottom:12,zIndex:900,maxWidth:"calc(100vw - 24px)",fontFamily:"Arial,sans-serif",fontSize:13}}>
          {open && (
            <section id="analytics-preferences-panel" aria-label="Analytics preferences" style={{background:"#fff",color:"#182333",border:"1px solid #c7ced6",borderRadius:8,padding:14,width:300,maxWidth:"calc(100vw - 48px)",boxShadow:"0 3px 18px #0002",marginBottom:8}}>
              <p style={{fontWeight:700,margin:"0 0 6px"}}>Analytics preferences</p>
              <p style={{margin:"0 0 10px"}}>{!production || !state.branded ? "Analytics is disabled on this preview." : state.privacySignal ? "Your browser privacy signal keeps analytics off." : allowed ? "Analytics is on. Turning it off reloads this page." : "Analytics is off. Allow it only if you wish to help improve our website."}</p>
              <a href="/privacy-policy/" style={{color:"#304d6d",textDecoration:"underline"}}>Privacy policy</a>
              <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}>
                <button type="button" onClick={()=>choose("denied")} style={{padding:"8px 10px",border:"1px solid #43556a",borderRadius:5,background:"#fff",color:"#182333",cursor:"pointer"}}>Turn off analytics</button>
                {!state.privacySignal && <button type="button" onClick={()=>choose("allowed")} style={{padding:"8px 10px",border:"1px solid #43556a",borderRadius:5,background:"#fff",color:"#182333",cursor:"pointer"}}>Allow analytics</button>}
              </div>
            </section>
          )}
          <button type="button" aria-expanded={open} aria-controls="analytics-preferences-panel" onClick={()=>setOpen(!open)} style={{display:"block",marginLeft:"auto",border:"1px solid #43556a",background:"#fff",color:"#182333",padding:"7px 12px",borderRadius:5,cursor:"pointer"}}>Analytics preferences</button>
        </div>
      )}
      {allowed && <>
        <Script id="mitchell-google-init" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});gtag('set','ads_data_redaction',true);gtag('js',new Date());const page=location.origin+location.pathname;const ref=document.referrer?new URL(document.referrer).origin:'';gtag('set',{page_location:page,page_referrer:ref,allow_google_signals:false,allow_ad_personalization_signals:false});gtag('config','${googleTag}',{page_location:page,page_referrer:ref});`}
        </Script>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${googleTag}`} strategy="afterInteractive" />
        <Script id="mitchell-clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};c[a](\'consentv2\',{ad_Storage:\'denied\',analytics_Storage:\'granted\'});t=l.createElement(r);t.async=1;t.src=\'https://www.clarity.ms/tag/\'+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,\'clarity\',\'script\',\'${clarityProject}\');`}
        </Script>
      </>}
    </>
  );
}
