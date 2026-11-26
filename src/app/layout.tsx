import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/lib/api/hooks";

const jakarta = localFont({
  src: "../../public/fonts/PlusJakartaSans-variable.ttf",
  display: "swap",
  weight: "200 800",
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "Evento",
  description:
    "Bookings, stock, staff and accounts in one place. For Kaifan Group.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Evento", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: "#f8f7f6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN" className={jakarta.variable}>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
