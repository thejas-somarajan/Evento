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
  title: "Golden Leaf",
  description: "Bookings, stock, staff and accounts in one place.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: {
      url: "/golden-leaf-favicon.png",
      type: "image/png",
      sizes: "48x48",
    },
    apple: { url: "/golden-leaf-apple-paper.png", sizes: "180x180" },
  },
  appleWebApp: {
    capable: true,
    title: "Golden Leaf",
    statusBarStyle: "default",
  },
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
