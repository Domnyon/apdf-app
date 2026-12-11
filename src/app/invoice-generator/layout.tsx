import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/invoice-generator" },
  title: "إنشاء فاتورة PDF | apdf.app",
};

export default function InvoiceGeneratorLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}