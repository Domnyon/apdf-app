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
export type ProcessingKind = "local" | "adobe" | "mixed";

export interface ToolInfo {
  title: string;
  desc: string;
  href: string;
  icon: LucideIcon;
  color: string;
  category: ToolCategory;
  processing: ProcessingKind;
  /** Actual limits found in the tool code, shown before upload. */
  limits?: string;
}

export const CATEGORY_LABELS: Record<ToolCategory | "all", string> = {
  all: "الكل",
  edit: "تحرير وتنظيم PDF",
  convert: "تحويل",
  images: "صور",
  other: "أدوات أخرى",
};

export const PROCESSING_LABELS: Record<ProcessingKind, string> = {
  local: "معالجة محلية",
  adobe: "سحابي عبر Adobe",
  mixed: "سحابي عبر Adobe · CSV محلي",
};

export const PROCESSING_DETAILS: Record<ProcessingKind, string> = {
  local: "تتم المعالجة داخل متصفحك ولا يُرفع ملفك إلى خادم.",
  adobe:
    "يُرسل ملفك باتصال مشفر إلى Adobe PDF Services للمعالجة، ويخضع الاحتفاظ المؤقت لدى Adobe لسياساته.",
  mixed:
    "ملفات Excel تُرسل باتصال مشفر إلى Adobe PDF Services، أما ملفات CSV فتُعالج محليًا داخل متصفحك.",
};

export const TOOLS: ToolInfo[] = [
  {
    title: "محرر وورد (Word)",
    desc: "إنشاء وتحرير مستندات Word بالعربية مع حفظ مسودة محلي",
    href: "/word",
    icon: FileText,
    color: "from-indigo-500 to-purple-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "توقيع وختم PDF",
    desc: "للتوقيع والأختام وإضافة نصوص وأشكال فوق صفحات PDF",
    href: "/editor",
    icon: FileSignature,
    color: "from-blue-500 to-indigo-600",
    category: "edit",
    processing: "local",
    limits: "صور التوقيع والختم حتى 20 ميجابايت",
  },
  {
    title: "إضافة نص وتعبئة نماذج PDF",
    desc: "لإضافة نص فوق الصفحات وتعبئة مربعات النماذج مع الحفاظ على الصفحات الأصلية",
    href: "/pdfeditor",
    icon: FileSignature,
    color: "from-teal-500 to-cyan-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "دمج ملفات PDF",
    desc: "دمج عدة ملفات PDF في ملف واحد وترتيب الصفحات",
    href: "/merge",
    icon: Layers,
    color: "from-purple-500 to-pink-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "تقسيم واستخراج صفحات",
    desc: "حذف صفحات محددة من PDF واستخراج ما تحتاجه منها",
    href: "/split",
    icon: Scissors,
    color: "from-amber-500 to-orange-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "ضغط ملفات PDF",
    desc: "تصغير حجم المستند بتحويل صفحاته إلى صور JPEG",
    href: "/compress",
    icon: Minimize2,
    color: "from-rose-500 to-red-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "طباعة PDF والصور",
    desc: "معاينة الملفات وتجهيزها للطباعة عبر Wi-Fi",
    href: "/print-pdf",
    icon: Printer,
    color: "from-sky-500 to-indigo-600",
    category: "other",
    processing: "local",
  },
  {
    title: "تحويل شامل (صور / PDF)",
    desc: "تحويل PDF إلى صور والصور إلى PDF ومجلدات ZIP",
    href: "/convert",
    icon: ArrowLeftRight,
    color: "from-emerald-500 to-teal-600",
    category: "convert",
    processing: "local",
  },
  {
    title: "تدوير صفحات PDF",
    desc: "تعديل اتجاه الصفحات المقلوبة وحفظ الاتجاه الجديد",
    href: "/rotate",
    icon: RotateCw,
    color: "from-cyan-500 to-blue-600",
    category: "edit",
    processing: "local",
  },
  {
    title: "تحويل PDF إلى Word",
    desc: "تحويل PDF إلى ملف DOCX قابل للتعديل عبر Adobe PDF Services",
    href: "/pdf-to-word",
    icon: FileText,
    color: "from-violet-500 to-fuchsia-600",
    category: "convert",
    processing: "adobe",
  },
  {
    title: "منشئ رمز QR",
    desc: "توليد رمز QR وتخصيصه بالألوان والشعار وتنزيله PNG أو SVG",
    href: "/qr-generator",
    icon: QrCode,
    color: "from-blue-500 to-violet-600",
    category: "other",
    processing: "local",
  },
  {
    title: "صانع فواتير إلكترونية",
    desc: "إنشاء فواتير A4 مع الشعار والختم وحساب ضريبة القيمة المضافة وحفظ محلي",
    href: "/invoice-generator",
    icon: ReceiptText,
    color: "from-emerald-500 to-teal-600",
    category: "other",
    processing: "local",
  },
  {
    title: "محول صيغ الصور",
    desc: "تحويل صورة بين JPG وPNG وWebP مع التحكم بجودة الإخراج",
    href: "/image-converter",
    icon: ImageIcon,
    color: "from-sky-500 to-cyan-600",
    category: "images",
    processing: "local",
  },
  {
    title: "ضغط وتصغير الصور",
    desc: "ضغط مجموعة صور إلى الحجم المطلوب مع التحكم بالجودة والأبعاد",
    href: "/image-tools",
    icon: ImageDown,
    color: "from-fuchsia-500 to-violet-600",
    category: "images",
    processing: "local",
  },
  {
    title: "تحويل PowerPoint إلى PDF",
    desc: "تحويل PPT وPPTX مع تحديد الشرائح وجودة التصدير",
    href: "/ppt-to-pdf",
    icon: Presentation,
    color: "from-orange-500 to-rose-600",
    category: "convert",
    processing: "adobe",
    limits: "حتى 100 ميجابايت",
  },
  {
    title: "تحويل Excel إلى PDF",
    desc: "تحويل XLSX وXLS وCSV إلى PDF مع إعدادات الطباعة",
    href: "/excel-to-pdf",
    icon: FileSpreadsheet,
    color: "from-emerald-500 to-green-600",
    category: "convert",
    processing: "mixed",
    limits: "Excel حتى 100 ميجابايت · CSV حتى 20 ميجابايت و5000 صف",
  },
];

export function toolByHref(href: string): ToolInfo | undefined {
  return TOOLS.find((tool) => tool.href === href);
}
