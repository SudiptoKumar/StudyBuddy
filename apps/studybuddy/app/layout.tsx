import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./redesign-tokens.css";
import "./workspace.css";
export const metadata: Metadata = {
  title: "Study Buddy - BBA and MBA AI Study App",
  description:
    "AI classroom, personal tutor and memory revision for BBA and MBA students, built from real course material.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "Study Buddy",
    description: "Your BBA and MBA classmate, tutor and memory in one app.",
    type: "website",
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
