import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Autocaption",
  description: "Монгол хэлний автомат хадмал үүсгэгч",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="mn">
      <body className="h-screen overflow-hidden">{children}</body>
    </html>
  );
}
