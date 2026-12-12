import type { Metadata, Viewport } from "next";
// Fonts ship with the app (no download from Google at build time).
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { AuthGate } from "@/components/AuthGate";

export const viewport: Viewport = { themeColor: "#1b2a4a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  title: "JobTrak",
  description: "Track your job applications, see your odds, and check how well your resume fits each job.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthGate>{children}</AuthGate>
      </body>
    </html>
  );
}
