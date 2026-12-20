import type { Metadata } from "next";
import EditorTool from "./editor-tool";

export const metadata: Metadata = {
  alternates: { canonical: "/editor" },
  title: "توقيع وختم PDF أونلاين مجاناً | APDF",
  description:
    "أضف نصوصاً وتوقيعات وملاحظات إلى مستندات PDF، ثم نزّل نسخة معدلة جاهزة على جهازك.",
};

export default function EditorPage() {
  return <EditorTool />;
}
