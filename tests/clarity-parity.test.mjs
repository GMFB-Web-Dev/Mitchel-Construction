import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyticsAllowed } from "../lib/analytics-policy.ts";
const src=readFileSync(new URL("../components/Analytics.tsx",import.meta.url),"utf8");
const form=readFileSync(new URL("../components/ContactForm.tsx",import.meta.url),"utf8");
const policy=readFileSync(new URL("../app/privacy-policy/page.tsx",import.meta.url),"utf8");
test("verified provider IDs, mask and disclosures preserved",()=>{assert.match(src,/GT-MJKDSHJX/);assert.match(src,/10128lohtcl/);assert.match(src,/\{allowed && <>[\s\S]*mitchell-clarity-init/);assert.match(src,/ad_Storage:'denied',analytics_Storage:'granted'/);assert.match(form,/<form[^>]*data-clarity-mask="true"/);assert.match(policy,/Microsoft Clarity/);});
test("preview, unbranded and privacy signal block both providers even when explicitly allowed",()=>{const base={production:true,branded:true,checked:true,eligibleNZ:true,privacySignal:false,canRemember:true,preference:"allowed"};for(const change of [{production:false},{branded:false},{privacySignal:true},{checked:false},{preference:"denied"}])assert.equal(analyticsAllowed({...base,...change}),false);assert.equal(analyticsAllowed(base),true);});
