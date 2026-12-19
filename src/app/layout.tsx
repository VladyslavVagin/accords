import type { Metadata, Viewport } from "next";
import "@/ui/styles/global.css";

export const metadata: Metadata = {
  title: "Accords",
  description: "Guitar chords and lyrics",
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
  appleWebApp: { title: "Accords", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7ef" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1916" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
