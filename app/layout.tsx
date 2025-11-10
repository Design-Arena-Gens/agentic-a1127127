import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Site Prompt Builder",
  description:
    "Analyze any public website and generate a comprehensive all-in-one prompt describing every visible feature."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
