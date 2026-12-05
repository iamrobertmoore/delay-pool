import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Delay Pool: cover on your train",
  description: "Cover on your train for pennies. If it runs late, you are paid before you leave the platform, with no claim form. Devnet demonstration.",
};

export const viewport: Viewport = { themeColor: "#0a0a09", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
