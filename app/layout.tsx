import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "GMG ArcData's USAspending Award Explorer",
  description: "Regenerate award pages with subaward socio-economic insights."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
