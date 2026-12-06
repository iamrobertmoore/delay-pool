import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Delay Pool: cover on your train",
  description: "Cover on your train for pennies. If it runs late, you are paid before you leave the platform, with no claim form. Devnet demonstration.",
};

export const viewport: Viewport = { themeColor: "#ffd200", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        {children}
        {/* Rubber-stamp ink: roughens the stamp's edge and fill. Referenced by .stamp in globals.css. */}
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
          <filter id="ink" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.3" xChannelSelector="R" yChannelSelector="G" result="rough" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.9" result="speckle" />
            <feComposite in="rough" in2="speckle" operator="in" />
          </filter>
        </svg>
      </body>
    </html>
  );
}
