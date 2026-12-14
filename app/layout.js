import "./globals.css";

export const metadata = {
  title: "Blitzumfrage",
  description: "Was sollen wir vertiefen? – Modul 346",
};

export default function RootLayout({ children }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
