import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { PUBLIC_URL } from "@/lib/config";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import AssistantWidget from "@/components/AssistantWidget";
import { getUser } from "@/lib/auth";
import Footer from "@/components/Footer";
import SwRegister from "@/components/SwRegister";
import "../globals.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "common" });
  return {
    metadataBase: new URL(PUBLIC_URL),
    title: { default: `${t("appName")} – ${t("tagline")}`, template: `%s · ${t("appName")}` },
    description: t("description"),
    applicationName: t("appName"),
    appleWebApp: { capable: true, title: t("appName"), statusBarStyle: "default" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    openGraph: { siteName: t("appName"), images: ["/icons/og.png"], locale: locale === "en" ? "en_US" : "zh_TW" },
    alternates: { languages: { "zh-TW": "/zh-TW", en: "/en" } },
  };
}

export const viewport: Viewport = { themeColor: "#0f766e", width: "device-width", initialScale: 1 };

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale}>
      <body className="flex min-h-screen flex-col bg-stone-50 text-stone-900 antialiased">
        <NextIntlClientProvider>
          <Header />
          <div className="flex-1">{children}</div>
          <Footer />
          <BottomNav />
          <AssistantWidget loggedIn={!!(await getUser())} />
          <SwRegister />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
