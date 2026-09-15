import type { Metadata, Viewport } from "next";
import { DM_Sans, Instrument_Serif } from "next/font/google";
import { AppShell } from "../components/layout/AppShell";
import { ThemeProvider } from "../components/layout/ThemeProvider";
import { PwaProvider } from "../components/PwaProvider";
import { OWNER_APP_DESCRIPTION, OWNER_APP_NAME, OWNER_APP_SHORT_NAME } from "../lib/brand";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-instrument",
  display: "swap",
});

export const metadata: Metadata = {
  title: OWNER_APP_NAME,
  description: OWNER_APP_DESCRIPTION,
  applicationName: OWNER_APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: OWNER_APP_SHORT_NAME,
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#F4F6F9",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme-mode="light" className={`${dmSans.variable} ${instrumentSerif.variable}`}>
      <body>
        <PwaProvider />
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
