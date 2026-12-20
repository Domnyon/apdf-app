"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Globe2, Lock, Search, Zap } from "lucide-react";
import {
  CATEGORY_LABELS,
  PROCESSING_LABELS,
  TOOLS,
  type ToolCategory,
} from "@/components/tool-catalog";

type CategoryFilter = ToolCategory | "all";

const CATEGORIES: CategoryFilter[] = ["all", "edit", "convert", "images", "other"];

export default function HomeTool() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const visibleTools = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (category !== "all" && tool.category !== category) return false;
      if (!normalized) return true;
      return `${tool.title} ${tool.desc}`.toLowerCase().includes(normalized);
    });
  }, [query, category]);

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[#070b12] font-sans text-slate-100" dir="rtl">
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-10 px-3 py-8">
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-xs font-bold text-purple-400">
            <Zap className="h-3.5 w-3.5" /> منصة أدوات PDF السريعة
          </div>
          <h1 className="text-2xl font-black leading-tight text-white sm:text-4xl">
            الحل الشامل لمعالجة وتحرير ملفات <span className="text-purple-400">PDF</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            مجموعة أدوات PDF الشاملة لتعديل ودمج وضغط وتحويل وطباعة ملفات PDF
            والصور أونلاين مجاناً وبكل سهولة.
          </p>
        </div>

        <section aria-labelledby="tools-heading" className="space-y-4">
          <h2 id="tools-heading" className="text-lg font-black text-white">
            أدوات PDF والصور
          </h2>

          <div className="space-y-3">
            <label className="relative block">
              <span className="sr-only">ابحث عن أداة</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ابحث عن أداة… مثال: دمج، ضغط، فاتورة"
                className="w-full rounded-2xl border border-slate-800 bg-slate-950/80 py-3 pl-4 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-purple-500 focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="تصنيفات الأدوات">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                  className={`rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition ${
                    category === item
                      ? "border-purple-500 bg-purple-600 text-white"
                      : "border-slate-800 bg-slate-950/70 text-slate-200 hover:border-purple-500/50"
                  }`}
                >
                  {CATEGORY_LABELS[item]}
                </button>
              ))}
            </div>
          </div>

          {visibleTools.length === 0 ? (
            <p className="rounded-2xl border border-slate-800 bg-slate-950/70 p-6 text-center text-sm text-slate-300">
              لا توجد أداة مطابقة لبحثك. جرّب كلمة أخرى أو اختر «الكل».
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visibleTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950/70 p-4 shadow-lg transition-all duration-200 hover:border-purple-500/50 hover:bg-slate-900/90 active:scale-95"
                  >
                    <div>
                      <div
                        className={`mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${tool.color} text-white shadow-md transition-transform group-hover:scale-105`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="text-sm font-bold text-white transition-colors group-hover:text-purple-300">
                        {tool.title}
                      </h3>
                      <p className="mt-1 text-[13px] leading-6 text-slate-300">
                        {tool.desc}
                      </p>
                    </div>
                    <span
                      className={`mt-3 inline-block w-fit rounded-md border px-1.5 py-0.5 text-[11px] font-black ${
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
          )}
        </section>

        <section aria-labelledby="features-heading" className="space-y-4 pt-2">
          <h2 id="features-heading" className="text-lg font-black text-white">
            لماذا APDF؟
          </h2>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <div className="space-y-2 rounded-2xl border border-slate-900 bg-slate-950/50 p-4">
              <div className="w-fit rounded-xl border border-purple-500/20 bg-purple-500/10 p-2 text-purple-400">
                <Lock className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-white">خصوصية واضحة لكل أداة</h3>
              <p className="text-[13px] leading-6 text-slate-300">
                أغلب الأدوات تعالج ملفاتك محليًا داخل متصفحك، وبعض أدوات التحويل
                ترسل الملف إلى Adobe PDF Services. نوضّح طريقة المعالجة على بطاقة
                كل أداة وفي أعلى صفحتها قبل الرفع.
              </p>
            </div>
            <div className="space-y-2 rounded-2xl border border-slate-900 bg-slate-950/50 p-4">
              <div className="w-fit rounded-xl border border-purple-500/20 bg-purple-500/10 p-2 text-purple-400">
                <Zap className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-white">معالجة سريعة</h3>
              <p className="text-[13px] leading-6 text-slate-300">
                الأدوات المحلية تعمل مباشرة على جهازك، وأدوات Adobe تعتمد سرعتها
                على حجم الملف واتصالك بالإنترنت.
              </p>
            </div>
            <div className="space-y-2 rounded-2xl border border-slate-900 bg-slate-950/50 p-4">
              <div className="w-fit rounded-xl border border-purple-500/20 bg-purple-500/10 p-2 text-purple-400">
                <Globe2 className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-bold text-white">مجاني بدون تسجيل</h3>
              <p className="text-[13px] leading-6 text-slate-300">
                استخدم الأدوات عبر الهواتف الذكية وأجهزة الحاسوب بدون حساب أو
                اشتراك.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
