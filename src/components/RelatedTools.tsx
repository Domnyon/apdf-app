"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PROCESSING_LABELS, TOOLS, toolByHref } from "./tool-catalog";

/** Related tools (same category first) shown at the bottom of tool pages. */
export default function RelatedTools() {
  const pathname = usePathname();
  const current = pathname ? toolByHref(pathname) : undefined;
  if (!current) return null;

  const related = [
    ...TOOLS.filter(
      (tool) => tool.href !== current.href && tool.category === current.category,
    ),
    ...TOOLS.filter(
      (tool) => tool.href !== current.href && tool.category !== current.category,
    ),
  ].slice(0, 4);

  return (
    <section
      aria-labelledby="related-tools-heading"
      className="border-t border-slate-900 bg-[#070b12] print:hidden"
      dir="rtl"
    >
      <div className="mx-auto max-w-6xl px-4 py-8">
        <h2
          id="related-tools-heading"
          className="mb-4 text-base font-black text-white sm:text-lg"
        >
          أدوات ذات صلة
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {related.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group rounded-2xl border border-slate-800 bg-slate-950/70 p-4 transition hover:border-purple-500/50 hover:bg-slate-900/90"
              >
                <span
                  className={`mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${tool.color} text-white shadow-md`}
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="block text-sm font-bold text-white group-hover:text-purple-300">
                  {tool.title}
                </span>
                <span className="mt-1 block text-[13px] leading-6 text-slate-300">
                  {tool.desc}
                </span>
                <span
                  className={`mt-2 inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-black ${
                    tool.processing === "local"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {PROCESSING_LABELS[tool.processing]}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
