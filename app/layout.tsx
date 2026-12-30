import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Analytics } from "@/components/Analytics";
import { isProduction } from "@/lib/site-policy";

export const metadata: Metadata = {
  title: "Mitchell Construction | Waikato Commercial Builders",
  description:
    "Waikato commercial construction experts delivering education, modular, MOH/ACC and specialist building projects safely, on time and within budget since 1987.",
  metadataBase: new URL("https://mitchellconstruction.co.nz"),
  robots:{index:isProduction,follow:isProduction},
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}<Analytics production={isProduction} hostname="mitchellconstruction.co.nz" /></body>
    </html>
  );
}
