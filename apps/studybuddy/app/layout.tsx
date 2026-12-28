import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./redesign-tokens.css";
import "./workspace.css";
export const metadata: Metadata = {
  title: "Study Buddy - BBA and MBA AI Study App",
  description:
    "AI classroom, personal tutor and memory revision for BBA and MBA students, built from real course material.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{url:"/favicon.svg",type:"image/svg+xml"},{url:"/icons/icon-192.png",sizes:"192x192",type:"image/png"}], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Study Buddy", statusBarStyle: "default" },
  openGraph: {
    title: "Study Buddy",
    description: "Your BBA and MBA classmate, tutor and memory in one app.",
    type: "website",
  },
};
const themeScript = `(function(){try{var t=localStorage.getItem("study-buddy-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t;d.style.background=t==="dark"?"#212121":"#ffffff";}catch(e){}})();`;
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
