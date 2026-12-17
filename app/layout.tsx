import type { Metadata } from "next";
import { Bricolage_Grotesque, JetBrains_Mono, Public_Sans } from "next/font/google";
import Rail from "@/components/Rail";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Capsoryn",
  description: "Run, pause, fork and move AI agents without losing their work.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bricolage.variable} ${publicSans.variable} ${jetbrains.variable}`}>
      <body>
        <div className="shell">
          <Rail />
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
