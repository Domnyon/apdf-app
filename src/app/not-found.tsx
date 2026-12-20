import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileSearch } from "lucide-react";

export const metadata: Metadata = {
  title: "الصفحة غير موجودة | APDF",
};

const POPULAR_TOOLS = [
  { href: "/merge", label: "دمج ملفات PDF" },
  { href: "/compress", label: "ضغط ملفات PDF" },
  { href: "/pdf-to-word", label: "تحويل PDF إلى Word" },
  { href: "/editor", label: "توقيع وختم PDF" },
];

export default function NotFound() {
  return (
    <main
      className="flex min-h-[calc(100vh-73px)] flex-col items-center justify-center bg-[#070b12] px-4 py-16 text-center text-slate-100"
      dir="rtl"
    >
      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-purple-500/20 bg-purple-500/10 text-purple-400">
        <FileSearch aria-hidden="true" className="h-8 w-8" />
      </span>
      <p className="text-sm font-black tracking-widest text-purple-400">404</p>
      <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">
        هذه الصفحة غير موجودة
      </h1>
      <p className="mt-3 max-w-md text-sm leading-7 text-slate-300">
        ربما تغيّر رابط الصفحة أو حُذفت. يمكنك العودة إلى الرئيسية أو تجربة
        إحدى الأدوات الأكثر استخدامًا.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-purple-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-purple-600/20 transition hover:bg-purple-500"
      >
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
        العودة إلى الرئيسية
      </Link>
      <nav aria-label="أدوات شائعة" className="mt-8 flex flex-wrap justify-center gap-2">
        {POPULAR_TOOLS.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-[13px] font-bold text-slate-200 transition hover:border-purple-500/50 hover:text-purple-300"
          >
            {tool.label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
