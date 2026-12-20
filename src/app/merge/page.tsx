import type { Metadata } from "next";
import MergeTool from "./merge-tool";

export const metadata: Metadata = {
  alternates: { canonical: "/merge" },
  title: "دمج ملفات PDF أونلاين مجاناً وترتيب الصفحات | APDF",
  description:
    "ادمج عدة ملفات PDF في ملف واحد منظم بسرعة، مع ترتيب الصفحات بسهولة وتنزيل النتيجة جاهزة.",
};

export default function MergePage() {
  return <MergeTool />;
}
