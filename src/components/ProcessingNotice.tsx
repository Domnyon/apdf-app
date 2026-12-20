"use client";

import { usePathname } from "next/navigation";
import { toolByHref } from "./tool-catalog";

/**
 * Shows the tool's actual size limits above the tool, when it has any.
 */
export default function ProcessingNotice() {
  const pathname = usePathname();
  const tool = pathname ? toolByHref(pathname) : undefined;
  if (!tool?.limits) return null;

  return (
    <div className="border-b border-slate-800 bg-slate-950 print:hidden" dir="rtl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-center">
        <span className="text-[13px] font-bold leading-6 text-slate-100">
          الحد الأقصى: {tool.limits}
        </span>
      </div>
    </div>
  );
}
