import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fennark Media — Asset Control",
  description: "A private media pipeline for Fennark teams. Upload once, publish everywhere.",
  applicationName: "Fennark Media",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}