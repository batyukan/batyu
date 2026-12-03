import { SiteFooter } from "../components/site/SiteFooter";
import { SiteHeader } from "../components/site/SiteHeader";

export const metadata = { title: "WoW Forever Cards" };

export default function RootLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Inter:wght@400;600;700;800&display=swap"
        />
      </head>
      <body
        style={{ margin: 0, background: "#1a120d", color: "#f3ebe1", fontFamily: "Inter, system-ui, sans-serif" }}
      >
        <SiteHeader />
        {children}
        <SiteFooter />
        {modal}
      </body>
    </html>
  );
}
