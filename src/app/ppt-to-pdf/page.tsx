import type { Metadata } from "next";
import OfficeToPdfTool from "@/components/OfficeToPdfTool";

export const metadata: Metadata = {
  title: "تحويل PowerPoint إلى PDF أونلاين | APDF",
  description:
    "حوّل عروض PPT وPPTX إلى PDF مع اختيار الشرائح وجودة التصدير وعدد الشرائح في الصفحة. تُعالج الملفات عبر Adobe PDF Services برفع مشفر ومؤقت.",
  alternates: { canonical: "/ppt-to-pdf" },
};

export default function PowerPointToPdfPage() {
  return (
    <OfficeToPdfTool
      config={{
        kind: "presentation",
        title: "حوّل عرض PowerPoint إلى PDF",
        shortTitle: "PowerPoint",
        description:
          "اختر شرائح العرض وجودة الطباعة، وعاين صفحات PDF قبل التنزيل. تُحافظ خدمة Adobe على تخطيط العرض والخطوط والتنسيقات المدعومة.",
        acceptedExtensions: ["pptx", "ppt"],
      }}
    />
  );
}