import type { Metadata } from "next";
import PdfToWordTool from "./pdf-to-word-tool";

export const metadata: Metadata = {
  alternates: { canonical: "/pdf-to-word" },
  title: "تحويل PDF إلى Word عربي قابل للتعديل بدقة | APDF",
  description:
    "حوّل مستندات PDF إلى ملفات DOCX قابلة للتعديل مع الحفاظ على النصوص العربية والتنسيقات قدر الإمكان.",
};

export default function PdfToWordPage() {
  return <PdfToWordTool />;
}
