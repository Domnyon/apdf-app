import Link from "next/link";

/** Single shared footer for every page. */
export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-900 bg-slate-950/70 print:hidden" dir="rtl">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-[13px] text-slate-300 sm:flex-row">
        <p>© {new Date().getFullYear()} apdf.app - جميع الحقوق محفوظة.</p>
        <nav aria-label="روابط الموقع" className="flex flex-wrap items-center justify-center gap-4">
          <Link href="/privacy" className="transition-colors hover:text-purple-300">
            سياسة الخصوصية
          </Link>
          <Link href="/terms" className="transition-colors hover:text-purple-300">
            شروط الاستخدام
          </Link>
          <Link href="/about" className="transition-colors hover:text-purple-300">
            من نحن
          </Link>
          <Link href="/contact" className="transition-colors hover:text-purple-300">
            اتصل بنا
          </Link>
        </nav>
      </div>
    </footer>
  );
}
