import type { Metadata, Viewport } from "next";
import { Archivo, Fraunces, Mrs_Saint_Delafield } from "next/font/google";
import { IconSprite } from "@/components/icons";
import "./globals.css";

const sans = Archivo({ variable: "--font-archivo", subsets: ["latin"], display: "swap" });
const display = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], display: "swap" });
const script = Mrs_Saint_Delafield({ variable: "--font-delafield", weight: "400", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  // Endereço publicado: necessário para a imagem do link aparecer no direct.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  // Prévia não vai para o Google.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b0a09" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${display.variable} ${script.variable}`}>
      <body>
        <IconSprite />
        {children}
      </body>
    </html>
  );
}
