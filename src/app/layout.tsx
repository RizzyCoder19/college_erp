import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RPIHM CampusOS | R. P. Institute of Hospitality & Management, Vasai",
  description: "Academic & Administrative ERP for R. P. Institute of Hospitality & Management, Vasai (Affiliated to University of Mumbai).",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen bg-[#F4F6F9] text-slate-900 antialiased selection:bg-blue-100 selection:text-[#1657D9]">
        {children}
      </body>
    </html>
  );
}
