import type { Metadata } from "next";
import { Karla, Shrikhand } from "next/font/google";
import "./globals.css";

const display = Shrikhand({ weight: "400", subsets: ["latin"], variable: "--display" });
const body = Karla({ subsets: ["latin"], variable: "--body" });

export const metadata: Metadata = {
  title: "Pass the Salt",
  description: "You would like the salt. Twelve relatives are between you and it.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
