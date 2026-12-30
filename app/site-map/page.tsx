import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/SiteShell";
import { canonical, PUBLISHED_PATHS } from "@/lib/site-policy";

const labels: Record<string,string> = {"/":"Home","/about-us":"About Us","/services":"Services","/project-management":"Project Management","/commercial-construction":"Commercial Construction","/moh-acc-kainga-ora":"MOH, ACC and Kāinga Ora","/education-projects":"Education Projects","/modular-building":"Modular Building","/projects":"Projects","/contact-us":"Contact Us","/site-map":"Site Map"};
export const metadata: Metadata = {title:"Site Map | Mitchell Construction", description:"Explore Mitchell Construction’s website pages.", alternates:{canonical:canonical("/site-map")}};
export default function SiteMapPage(){return <SiteShell><main className="section"><div className="container" style={{maxWidth:900,paddingTop:90,paddingBottom:70}}><h1>Site Map</h1><h2>Pages</h2><ul>{PUBLISHED_PATHS.map(path=><li key={path}><Link href={path}>{labels[path] ?? path}</Link></li>)}<li><Link href="/privacy-policy/">Privacy Policy</Link></li></ul></div></main></SiteShell>;}
