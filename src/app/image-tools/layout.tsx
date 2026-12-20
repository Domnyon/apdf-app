import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/image-tools" },
  title: "ضاغط الصور الذكي - تصغير حجم الصور مجاناً | APDF",
  description:
    "اضغط صورة واحدة أو مجموعة صور إلى الحجم المطلوب، وتحكم بالجودة والأبعاد بسهولة.",
};

export default function ImageToolsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
