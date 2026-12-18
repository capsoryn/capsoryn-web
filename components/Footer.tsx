"use client";
import { useLang } from "@/lib/i18n";

/** Where else to find the project, out of the way of the work. */
export default function Footer() {
  const { t } = useLang();
  return (
    <footer className="foot">
      <a href="https://github.com/capsoryn" aria-label={t("Capsoryn on GitHub")}>GitHub</a>
      <a href="https://x.com/capsoryn" aria-label={t("Capsoryn on X")}>X</a>
    </footer>
  );
}
