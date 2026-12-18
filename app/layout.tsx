import type { Metadata, Viewport } from "next";
import { Funnel_Display, Funnel_Sans, JetBrains_Mono } from "next/font/google";
import Rail from "@/components/Rail";
import "./globals.css";

const display = Funnel_Display({ subsets: ["latin"], variable: "--font-display" });
const sans = Funnel_Sans({ subsets: ["latin"], variable: "--font-sans" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Capsoryn",
  description: "Run, pause, fork and move AI agents without losing their work.",
};

export const viewport: Viewport = { themeColor: "#0a0a0c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${jetbrains.variable}`}>
      <body>
        <div className="shell">
          <Rail />
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
