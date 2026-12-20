import type { Metadata } from "next";
import OfficeToPdfTool from "@/components/OfficeToPdfTool";

export const metadata: Metadata = {
  title: "تحويل Excel إلى PDF أونلاين | APDF",
  description:
    "حوّل XLSX وXLS وCSV إلى PDF مع إعدادات الورق والاتجاه وملاءمة الأعمدة ومعاينة الصفحات قبل التنزيل.",
  alternates: { canonical: "/excel-to-pdf" },
};

export default function ExcelToPdfPage() {
  return (
    <OfficeToPdfTool
      config={{
        kind: "spreadsheet",
        title: "حوّل جداول Excel إلى PDF",
        shortTitle: "Excel",
        description:
          "اختر ورقة العمل والاتجاه وحجم الورق وخيارات الطباعة، ثم راجع معاينة الصفحات ونزّل ملف PDF بجودة ممتازة.",
        acceptedExtensions: ["xlsx", "xls", "csv"],
      }}
    />
  );
}