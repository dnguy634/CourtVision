import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { UserMenu } from "./user-menu";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });

export const metadata: Metadata = {
  title: "CourtVision — NBA point predictions",
  description: "Predict any NBA player's next game, with honest 80% ranges.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${bricolage.variable}`}>
      <body className="font-sans antialiased">
        {/* Sign-in sits on every page, pinned to the top-right corner */}
        <div className="fixed right-4 top-4 z-50">
          <UserMenu />
        </div>
        {children}
      </body>
    </html>
  );
}
