import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "ChainPilot",
  description:
    "Deploy pre-tested smart contracts on Avalanche Fuji with your own wallet.",
};

/**
 * Prevents flash of wrong theme. Dark is default; `cp-theme=light` adds `.light`
 * and removes `.dark` so both semantic tokens and Tailwind `dark:` utilities work.
 */
const themeInitScript = `(function(){try{var t=localStorage.getItem('cp-theme');var d=document.documentElement;if(t==='light'){d.classList.add('light');d.classList.remove('dark')}else{d.classList.add('dark');d.classList.remove('light')}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} dark h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <Providers>
          {children}
          <Toaster position="bottom-right" />
        </Providers>
      </body>
    </html>
  );
}
