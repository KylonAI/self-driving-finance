import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";
import { Toaster } from "@/components/ui/sonner";
import { KylonAutoRefresh } from "@/components/kylon-auto-refresh";
import { KylonWorkspaceProvider } from "@/components/providers/kylon-workspace-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VisualViewportVars } from "@/components/visual-viewport-vars";
import { appDefinition } from "@/lib/app-definition/definition";
import { getKylonWorkspaceContext } from "@/lib/kylon/bridge";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "Kylon Creator Portal",
  description: "Submit your payout details and your published post for a Kylon collaboration.",
  robots: { index: false, follow: false },
};

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const kylonProductUrl = trimTrailingSlash(
    process.env.NEXT_PUBLIC_KYLON_PRODUCT_APP_URL ?? "https://app.kylon.io",
  );
  const kylonBridgeUrl =
    process.env.NEXT_PUBLIC_KYLON_BRIDGE_URL ?? `${kylonProductUrl}/custom-app/v1/bridge.js`;
  const kylonAppId = process.env.NEXT_PUBLIC_KYLON_APP_ID ?? process.env.KYLON_APP_ID;

  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <VisualViewportVars />
        <QueryProvider>
          <KylonWorkspaceProvider value={getKylonWorkspaceContext(appDefinition.app.id)}>
            <TooltipProvider>
              <SiteShell>{children}</SiteShell>
              <Toaster />
            </TooltipProvider>
          </KylonWorkspaceProvider>
          <KylonAutoRefresh />
        </QueryProvider>
        <Script
          src={kylonBridgeUrl}
          strategy="afterInteractive"
          data-kylon-origin={kylonProductUrl}
          data-kylon-app-id={kylonAppId}
        />
      </body>
    </html>
  );
}
