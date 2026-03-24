import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BursarMate Cloud - Financial Management for Nigerian Schools",
  description: "A comprehensive financial management system for Nigerian private schools, handling student payments, bookshop sales, staff salaries, expenses, asset tracking, reporting, and audit trails.",
  keywords: ["BursarMate", "School Finance", "Nigeria", "Bursar", "Fee Management"],
  authors: [{ name: "BursarMate Team" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} font-sans antialiased bg-background text-foreground min-h-screen`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
