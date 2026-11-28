import type { Metadata, Viewport } from "next";
import "./globals.css";
import { APP_AUTHOR, APP_CREDIT, APP_INSTITUTION, APP_NAME } from "@/lib/constants";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} · ${APP_INSTITUTION}`,
    template: `%s · ${APP_NAME}`,
  },
  description: `${APP_NAME} — ${APP_INSTITUTION}. ${APP_CREDIT}.`,
  applicationName: APP_NAME,
  authors: [{ name: APP_AUTHOR }],
  creator: APP_AUTHOR,
  publisher: APP_INSTITUTION,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#14213d",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body className="app-bg antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
