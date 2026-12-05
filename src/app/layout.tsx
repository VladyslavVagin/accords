import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Accords",
  description: "Guitar chords and lyrics",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
