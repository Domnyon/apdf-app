"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudUpload, MonitorSmartphone } from "lucide-react";
import {
  PROCESSING_DETAILS,
  PROCESSING_LABELS,
  toolByHref,
} from "./tool-catalog";

/**
 * Prominent processing disclosure shown above every tool, before any upload:
 * local (in-browser) vs cloud (Adobe), plus the tool's actual limits.
 */
export default function ProcessingNotice() {
  const pathname = usePathname();
  const tool = pathname ? toolByHref(pathname) : undefined;
  if (!tool) return null;

  const isLocal = tool.processing === "local";
  const Icon = isLocal ? MonitorSmartphone : CloudUpload;

  return (
    <div className="border-b border-slate-800 bg-slate-950 print:hidden" dir="rtl">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-center">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-black ${
            isLocal
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-300"
          }`}
        >
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
          {PROCESSING_LABELS[tool.processing]}
        </span>
        <span className="text-[13px] leading-6 text-slate-200">
          {PROCESSING_DETAILS[tool.processing]}
          {tool.limits ? (
            <span className="font-bold text-slate-100"> الحد: {tool.limits}.</span>
          ) : null}{" "}
          <Link
            href="/privacy"
            className="font-bold text-purple-300 underline decoration-purple-500/50 underline-offset-4 hover:text-purple-200"
          >
            سياسة الخصوصية
          </Link>
        </span>
      </div>
    </div>
  );
}
