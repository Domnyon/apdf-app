"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileSignature, Image as ImageIcon, ReceiptText, Sparkles } from "lucide-react";

const tools = [
  {
    href: "/invoice-generator",
    label: "صانع الفواتير",
    Icon: ReceiptText,
    colors:
      "border-emerald-500/20 bg-emerald-500/10 text-emerald-300 group-hover:border-emerald-400/50 group-hover:bg-emerald-500/20 group-hover:text-emerald-200",
  },
  {
    href: "/editor",
    label: "التوقيع",
    Icon: FileSignature,
    colors:
      "border-violet-500/20 bg-violet-500/10 text-violet-300 group-hover:border-violet-400/50 group-hover:bg-violet-500/20 group-hover:text-violet-200",
  },
  {
    href: "/image-converter",
    label: "محرر الصور",
    Icon: ImageIcon,
    colors:
      "border-blue-500/20 bg-blue-500/10 text-blue-300 group-hover:border-blue-400/50 group-hover:bg-blue-500/20 group-hover:text-blue-200",
  },
];

export default function SiteToolLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="relative z-50 border-b border-slate-800 bg-slate-950/95 px-2 py-2 text-slate-100 backdrop-blur sm:px-3"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-6">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-1.5 rounded-lg px-1 py-1 text-white transition hover:text-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-500/20 bg-purple-500/10 text-purple-300 transition group-hover:border-purple-400/50 group-hover:bg-purple-500/20">
            <Sparkles aria-hidden="true" className="h-4 w-4" />
          </span>
          <span className="text-right text-[13px] font-black tracking-tight sm:text-sm">
            <span>
              apdf<span className="text-purple-300">.app</span>
            </span>
          </span>
        </Link>

        <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
          {tools.map(({ href, label, Icon, colors }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              title={label}
              className={`group flex h-11 min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 text-center transition duration-200 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:h-10 sm:min-w-0 sm:flex-row sm:gap-2 sm:px-2.5 ${
                pathname === href
                  ? "border-blue-500/60 bg-blue-500/10 text-white shadow-sm shadow-blue-950/30"
                  : "border-slate-800 bg-slate-900/80 text-slate-100 hover:border-slate-600"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors sm:h-8 sm:w-8 ${colors}`}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="max-w-[62px] whitespace-nowrap text-[9px] font-bold leading-none sm:max-w-none sm:text-xs">
                {label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
