import {
  ArrowLeftRight,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  ImageDown,
  Layers,
  Minimize2,
  Presentation,
  Printer,
  QrCode,
  ReceiptText,
  RotateCw,
  Scissors,
  type LucideIcon,
} from "lucide-react";

export type ToolCategory = "edit" | "convert" | "images" | "other";

export interface ToolInfo {
  title: string;
  desc: string;
  href: string;
  icon: LucideIcon;
  color: string;
  category: ToolCategory;
  /** Actual limits found in the tool code, shown before upload. */
  limits?: string;
  /** Functionally related tool hrefs, most relevant first. */
  related: string[];
}

export const CATEGORY_LABELS: Record<ToolCategory | "all", string> = {
  all: "الكل",
  edit: "تحرير وتنظيم PDF",
  convert: "تحويل",
  images: "صور",
  other: "أدوات أخرى",
};

export const TOOLS: ToolInfo[] = [
  {
    title: "محرر وورد (Word)",
    desc: "إنشاء وتحرير مستندات Word بالعربية مع حفظ تلقائي للمسودة",
    href: "/word",
    related: ["/pdf-to-word", "/editor", "/pdfeditor", "/invoice-generator"],
    icon: FileText,
    color: "from-indigo-500 to-purple-600",
    category: "edit",
  },
  {
    title: "توقيع وختم PDF",
    desc: "للتوقيع والأختام وإضافة نصوص وأشكال فوق صفحات PDF",
    href: "/editor",
    related: ["/pdfeditor", "/word", "/merge", "/invoice-generator"],
    icon: FileSignature,
    color: "from-blue-500 to-indigo-600",
    category: "edit",
    limits: "صور التوقيع والختم حتى 20 ميجابايت",
  },
  {
    title: "إضافة نص وتعبئة نماذج PDF",
    desc: "لإضافة نص فوق الصفحات وتعبئة مربعات النماذج مع الحفاظ على الصفحات الأصلية",
    href: "/pdfeditor",
    related: ["/editor", "/word", "/merge", "/split"],
    icon: FileSignature,
    color: "from-teal-500 to-cyan-600",
    category: "edit",
  },
  {
    title: "دمج ملفات PDF",
    desc: "دمج عدة ملفات PDF في ملف واحد وترتيب الصفحات",
    href: "/merge",
    related: ["/split", "/compress", "/rotate", "/convert"],
    icon: Layers,
    color: "from-purple-500 to-pink-600",
    category: "edit",
  },
  {
    title: "تقسيم واستخراج صفحات",
    desc: "حذف صفحات محددة من PDF واستخراج ما تحتاجه منها",
    href: "/split",
    related: ["/merge", "/compress", "/rotate", "/convert"],
    icon: Scissors,
    color: "from-amber-500 to-orange-600",
    category: "edit",
  },
  {
    title: "ضغط ملفات PDF",
    desc: "تصغير حجم المستند بتحويل صفحاته إلى صور JPEG",
    href: "/compress",
    related: ["/merge", "/split", "/image-tools", "/convert"],
    icon: Minimize2,
    color: "from-rose-500 to-red-600",
    category: "edit",
  },
  {
    title: "طباعة PDF والصور",
    desc: "معاينة الملفات وتجهيزها للطباعة عبر Wi-Fi",
    href: "/print-pdf",
    related: ["/convert", "/merge", "/image-converter", "/rotate"],
    icon: Printer,
    color: "from-sky-500 to-indigo-600",
    category: "other",
  },
  {
    title: "تحويل شامل (صور / PDF)",
    desc: "تحويل PDF إلى صور والصور إلى PDF ومجلدات ZIP",
    href: "/convert",
    related: ["/image-converter", "/image-tools", "/pdf-to-word", "/merge"],
    icon: ArrowLeftRight,
    color: "from-emerald-500 to-teal-600",
    category: "convert",
  },
  {
    title: "تدوير صفحات PDF",
    desc: "تعديل اتجاه الصفحات المقلوبة وحفظ الاتجاه الجديد",
    href: "/rotate",
    related: ["/merge", "/split", "/compress", "/print-pdf"],
    icon: RotateCw,
    color: "from-cyan-500 to-blue-600",
    category: "edit",
  },
  {
    title: "تحويل PDF إلى Word",
    desc: "تحويل PDF إلى ملف DOCX قابل للتعديل مع الحفاظ على التنسيق",
    href: "/pdf-to-word",
    related: ["/word", "/convert", "/ppt-to-pdf", "/excel-to-pdf"],
    icon: FileText,
    color: "from-violet-500 to-fuchsia-600",
    category: "convert",
  },
  {
    title: "منشئ رمز QR",
    desc: "توليد رمز QR وتخصيصه بالألوان والشعار وتنزيله PNG أو SVG",
    href: "/qr-generator",
    related: ["/invoice-generator", "/image-converter", "/word", "/editor"],
    icon: QrCode,
    color: "from-blue-500 to-violet-600",
    category: "other",
  },
  {
    title: "صانع فواتير إلكترونية",
    desc: "إنشاء فواتير A4 مع الشعار والختم وحساب ضريبة القيمة المضافة",
    href: "/invoice-generator",
    related: ["/qr-generator", "/word", "/editor", "/excel-to-pdf"],
    icon: ReceiptText,
    color: "from-emerald-500 to-teal-600",
    category: "other",
  },
  {
    title: "محول صيغ الصور",
    desc: "تحويل صورة بين JPG وPNG وWebP مع التحكم بجودة الإخراج",
    href: "/image-converter",
    related: ["/image-tools", "/convert", "/compress", "/print-pdf"],
    icon: ImageIcon,
    color: "from-sky-500 to-cyan-600",
    category: "images",
  },
  {
    title: "ضغط وتصغير الصور",
    desc: "ضغط مجموعة صور إلى الحجم المطلوب مع التحكم بالجودة والأبعاد",
    href: "/image-tools",
    related: ["/image-converter", "/compress", "/convert", "/print-pdf"],
    icon: ImageDown,
    color: "from-fuchsia-500 to-violet-600",
    category: "images",
  },
  {
    title: "تحويل PowerPoint إلى PDF",
    desc: "تحويل PPT وPPTX مع تحديد الشرائح وجودة التصدير",
    href: "/ppt-to-pdf",
    related: ["/excel-to-pdf", "/pdf-to-word", "/convert", "/compress"],
    icon: Presentation,
    color: "from-orange-500 to-rose-600",
    category: "convert",
    limits: "حتى 100 ميجابايت",
  },
  {
    title: "تحويل Excel إلى PDF",
    desc: "تحويل XLSX وXLS وCSV إلى PDF مع إعدادات الطباعة",
    href: "/excel-to-pdf",
    related: ["/ppt-to-pdf", "/pdf-to-word", "/convert", "/invoice-generator"],
    icon: FileSpreadsheet,
    color: "from-emerald-500 to-green-600",
    category: "convert",
    limits: "Excel حتى 100 ميجابايت · CSV حتى 20 ميجابايت و5000 صف",
  },
];

export function toolByHref(href: string): ToolInfo | undefined {
  return TOOLS.find((tool) => tool.href === href);
}
