import type { Metadata } from "next";
import { Chakra_Petch, IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const chakraPetch = Chakra_Petch({
  variable: "--font-chakra-petch",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DeMentha Camp | Burning Man",
  description: "Reserve your spot at DeMentha camp for Burning Man. Join our minty oasis in Black Rock City.",
  keywords: ["Burning Man", "DeMentha", "camp", "Black Rock City", "reservation"],
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    title: "DeMentha Camp | Burning Man",
    description: "Reserve your spot at DeMentha camp for Burning Man.",
    type: "website",
    images: [
      {
        url: "/logo.png",
        width: 1200,
        height: 630,
        alt: "DeMentha Camp Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "DeMentha Camp | Burning Man",
    description: "Reserve your spot at DeMentha camp for Burning Man.",
    images: ["/logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="font-sans antialiased min-h-screen bg-gradient-to-b from-[#111611] via-[#141a13] to-[#0d110d] text-[#edf0e8]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
