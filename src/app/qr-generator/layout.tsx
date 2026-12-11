import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/qr-generator" },
  title: "إنشاء رمز QR مجاناً | apdf.app",
};

export default function QrGeneratorLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}