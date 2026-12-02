export const metadata = { title: "WoW Forever Cards" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#1a120d", color: "#f3ebe1", fontFamily: "system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
