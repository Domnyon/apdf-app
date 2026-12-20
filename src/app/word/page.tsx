import type { Metadata } from "next";
import WordEditor from "./word-editor";

export const metadata: Metadata = {
  alternates: { canonical: "/word" },
  title: "محرر وورد مجاني أونلاين | APDF",
  description:
    "اكتب وحرر مستنداتك محلياً في المتصفح مع دعم كامل للعربية وRTL، واستورد أو صدّر ملفات Word وPDF مع الحفاظ على خصوصيتك.",
};

export default function WordPage() {
  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100" dir="rtl">
      <WordEditor />
    </div>
  );
}
