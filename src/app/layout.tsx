import type { Metadata, Viewport } from "next";
import "@fontsource-variable/nunito-sans";
import "@fontsource-variable/lora";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Rabbyt Hole", template: "%s · Rabbyt Hole" },
  description: "Campaign operations for Rabbyt Hole: campaigns, rewards, reporting and team access.",
  applicationName: "Rabbyt Hole",
  // An internal tool: keep it out of search indexes.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#c8d5f6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
