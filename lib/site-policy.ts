export const SITE_ORIGIN = "https://mitchellconstruction.co.nz";
export const PUBLISHED_PATHS = ["/","/about-us","/services","/project-management","/commercial-construction","/moh-acc-kainga-ora","/education-projects","/modular-building","/projects","/contact-us","/site-map"];
export const isProduction = process.env.VERCEL_ENV === "production";
export function canonical(path: string) { return SITE_ORIGIN + (path === "/" ? "/" : path.replace(/\/+$/, "") + "/"); }
