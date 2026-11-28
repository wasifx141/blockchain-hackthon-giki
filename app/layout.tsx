import type { Metadata } from "next";
import { Anton, Geist, Geist_Mono } from "next/font/google";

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

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "AvaCore",
  description:
    "Deploy pre-tested smart contracts on Avalanche Fuji with your own wallet.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

/**
 * Prevents flash of wrong theme. Dark is default; `ac-theme=light` adds `.light`
 * and removes `.dark` so both semantic tokens and Tailwind `dark:` utilities work.
 */
const themeInitScript = `(function(){try{var t=localStorage.getItem('ac-theme');var d=document.documentElement;if(t==='light'){d.classList.add('light');d.classList.remove('dark')}else{d.classList.add('dark');d.classList.remove('light')}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${anton.variable} dark h-full antialiased`}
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
