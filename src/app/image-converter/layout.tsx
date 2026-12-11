import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/image-converter" },
  title: "تحويل الصور أونلاين | apdf.app",
};

export default function ImageConverterLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}