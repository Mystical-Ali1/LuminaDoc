import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "LuminaDoc", description: "LuminaDoc" };
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#0F1420]">{children}</body>
    </html>
  );
}
