import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { cookies, headers } from "next/headers";
import Footer from "@/components/Footer";
import TopBar from "@/components/TopBar";
import { LangProvider, type Lang } from "@/lib/i18n";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Capsoryn",
  description: "Run, pause, fork and move AI agents without losing their work.",
};

export const viewport: Viewport = { themeColor: "#0b0a09", colorScheme: "dark" };

/** The language picked earlier, or else the one the browser asks for first. */
async function language(): Promise<Lang> {
  const picked = (await cookies()).get("capsoryn_lang")?.value;
  if (picked === "zh" || picked === "en") return picked;
  return /^zh\b/i.test((await headers()).get("accept-language") ?? "") ? "zh" : "en";
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await language();
  return (
    <html lang={lang === "zh" ? "zh-CN" : "en"} className={`${sans.variable} ${jetbrains.variable}`}>
      <body>
        <LangProvider initial={lang}>
          <TopBar />
          <main>{children}</main>
          <Footer />
        </LangProvider>
      </body>
    </html>
  );
}
