import "./globals.css";

export const metadata = { title: "CampusDrive", description: "Multi-tenant file vault for ABES clubs" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
