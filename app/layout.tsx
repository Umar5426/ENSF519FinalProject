import type { Metadata } from "next";
import { StoreProvider } from "@/components/store-provider";
import { Header, Footer } from "@/components/chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Northline Supply Co. — Good gear. Great outdoors.",
    template: "%s | Northline Supply Co.",
  },
  description:
    "Thoughtfully chosen outdoor gear for the trails, the weekends, and the long way home. Explore Northline Supply Co., based in Calgary, Alberta.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <StoreProvider>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </StoreProvider>
      </body>
    </html>
  );
}
