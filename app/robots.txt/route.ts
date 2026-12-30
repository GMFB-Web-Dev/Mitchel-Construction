import {SITE_ORIGIN,isProduction} from "@/lib/site-policy";
export function GET(request:Request){
const branded=isProduction&&request.headers.get("host")?.toLowerCase()===new URL(SITE_ORIGIN).hostname;
return new Response(branded?`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`:"User-agent: *\nDisallow: /\n",{headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
}
