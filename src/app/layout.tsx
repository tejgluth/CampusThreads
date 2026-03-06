import type { Metadata } from "next";
import { Manrope, Yellowtail } from "next/font/google";
import "./globals.css";

import { CartDrawer } from "@/components/CartDrawer";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

const bodyFont = Manrope({
  variable: "--font-body",
  subsets: ["latin"],
});

const logoFont = Yellowtail({
  variable: "--font-logo",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: {
    default: "Campus Threads",
    template: "%s · Campus Threads",
  },
  description: "Campus Threads storefront (offline Shopify export).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${bodyFont.variable} ${logoFont.variable} antialiased`}>
        <SiteHeader />
        <CartDrawer />
        <main className="min-h-[70vh]">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
