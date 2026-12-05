import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChefAgent — Home Chef AI Operations",
  description: "Agentic AI assistant for WhatsApp & Instagram home-chef orders",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full bg-slate-100 text-slate-900 font-sans">{children}</body>
    </html>
  );
}
