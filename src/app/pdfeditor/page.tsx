"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  FileText,
  LoaderCircle,
  RotateCcw,
  Type,
  UploadCloud,
} from "lucide-react";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  rgb,
} from "pdf-lib";
import ArabicReshaper from "arabic-reshaper";
import type {
  PDFDocumentProxy,
  PDFPageProxy,
  PageViewport,
  RenderTask,
} from "pdfjs-dist";

const MAX_PAGE_WIDTH = 840;
const ARABIC_TEXT = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u;
const PDF_FIELD_FONT_SIZE = 12;

type PdfEditorPage = {
  number: number;
  page: PDFPageProxy;
  viewport: PageViewport;
};

type FreeTextItem = {
  id: string;
  pageNumber: number;
  left: number;
  top: number;
  value: string;
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "حدث خطأ أثناء معالجة ملف PDF.";
}

export default function PdfEditorPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const renderTasksRef = useRef<RenderTask[]>([]);
  const pagesRef = useRef<PdfEditorPage[]>([]);
  const pdfDocumentRef = useRef<PDFDocumentProxy | null>(null);
  const uploadIdRef = useRef(0);
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PdfEditorPage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isAddTextMode, setIsAddTextMode] = useState(false);
  const [freeTextItems, setFreeTextItems] = useState<FreeTextItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(
    () => () => {
      uploadIdRef.current += 1;
      void pdfDocumentRef.current?.destroy();
    },
    [],
  );

  useEffect(() => {
    const notoFont = new FontFace(
      "Noto Sans Arabic",
      'url("/NotoSansArabic.ttf")',
    );
    void notoFont.load().then((loadedFont) => {
      document.fonts.add(loadedFont);
    }).catch(() => {
      // The PDF export embeds the font independently; the preview uses a fallback only if unavailable.
    });
  }, []);

  useEffect(() => {
    renderTasksRef.current.forEach((task) => task.cancel());
    const renderTasks: RenderTask[] = [];

    pagesRef.current.forEach((pageInfo, index) => {
      const canvas = canvasRefs.current[index];
      if (!canvas) return;

      const deviceScale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.ceil(pageInfo.viewport.width * deviceScale);
      canvas.height = Math.ceil(pageInfo.viewport.height * deviceScale);
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      const context = canvas.getContext("2d");
      if (!context) {
        setErrorMessage("تعذر إنشاء مساحة معاينة صفحات PDF.");
        return;
      }

      const task = pageInfo.page.render({
        canvasContext: context,
        viewport: pageInfo.viewport,
        transform: [deviceScale, 0, 0, deviceScale, 0, 0],
      });
      renderTasks.push(task);
      void task.promise.catch((error: unknown) => {
        if (
          error instanceof Error &&
          error.name === "RenderingCancelledException"
        ) {
          return;
        }
        setErrorMessage(getErrorMessage(error));
      });
    });

    renderTasksRef.current = renderTasks;
    return () => renderTasks.forEach((task) => task.cancel());
  }, [pages.length]);

  const addFreeText = (
    pageNumber: number,
    pageInfo: PdfEditorPage,
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    if (!isAddTextMode) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const left = Math.max(
      0,
      Math.min(
        pageInfo.viewport.width - 220,
        ((event.clientX - bounds.left) / bounds.width) * pageInfo.viewport.width,
      ),
    );
    const top = Math.max(
      0,
      Math.min(
        pageInfo.viewport.height - 28,
        ((event.clientY - bounds.top) / bounds.height) * pageInfo.viewport.height,
      ),
    );
    const item: FreeTextItem = {
      id: `${pageNumber}-${Date.now()}-${freeTextItems.length}`,
      pageNumber,
      left,
      top,
      value: "",
    };
    setFreeTextItems((current) => [...current, item]);
  };

  const updateFreeText = (itemId: string, value: string) => {
    setFreeTextItems((current) =>
      current.map((item) =>
        item.id === itemId ? { ...item, value } : item,
      ),
    );
  };

  const loadPdf = async (selectedFile: File) => {
    const currentUploadId = ++uploadIdRef.current;
    setFile(selectedFile);
    pagesRef.current = [];
    setPages([]);
    setErrorMessage(null);
    setStatusMessage(null);
    setIsLoading(true);
    setIsAddTextMode(false);
    setFreeTextItems([]);

    try {
      await pdfDocumentRef.current?.destroy();
      pdfDocumentRef.current = null;

      const sourceBytes = await selectedFile.arrayBuffer();
      if (
        new TextDecoder().decode(sourceBytes.slice(0, 5)) !== "%PDF-"
      ) {
        throw new Error("الملف المحدد ليس ملف PDF صالحاً.");
      }

      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();

      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(sourceBytes),
      });
      const pdf = await loadingTask.promise;

      if (currentUploadId !== uploadIdRef.current) {
        await pdf.destroy();
        return;
      }

      pdfDocumentRef.current = pdf;
      const loadedPages: PdfEditorPage[] = [];

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1, MAX_PAGE_WIDTH / baseViewport.width);
        const viewport = page.getViewport({ scale });

        if (currentUploadId !== uploadIdRef.current) return;

        loadedPages.push({ number: pageNumber, page, viewport });
        const nextPages = [...loadedPages];
        pagesRef.current = nextPages;
        setPages(nextPages);
      }
    } catch (error) {
      if (currentUploadId === uploadIdRef.current) {
        pagesRef.current = [];
        setPages([]);
        setErrorMessage(getErrorMessage(error));
      }
    } finally {
      if (currentUploadId === uploadIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";
    if (!selectedFile) return;

    if (
      selectedFile.type !== "application/pdf" &&
      !selectedFile.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMessage("يرجى اختيار ملف PDF صالح.");
      return;
    }

    void loadPdf(selectedFile);
  };

  const downloadFilledPdf = async () => {
    if (!file || pages.length === 0) return;

    setIsExporting(true);
    setErrorMessage(null);

    try {
      const pdfBytes = await file.arrayBuffer();
      const outputPdf = await PDFDocument.load(pdfBytes);
      outputPdf.registerFontkit(fontkit);

      if (outputPdf.getPageCount() !== pages.length) {
        throw new Error("تغير عدد صفحات الملف أثناء المعالجة.");
      }

      const fontResponse = await fetch("/NotoSansArabic.ttf");
      if (!fontResponse.ok) {
        throw new Error("تعذر تحميل خط النصوص العربية المضمن.");
      }
      const arabicFontBytes = await fontResponse.arrayBuffer();
      const arabicFont = await outputPdf.embedFont(arabicFontBytes, {
        subset: true,
      });
      const outputPages = outputPdf.getPages();

      for (const pageInfo of pages) {
        const outputPage = outputPages[pageInfo.number - 1];
        const pageTextItems = freeTextItems.filter(
          (item) => item.pageNumber === pageInfo.number,
        );

        for (const item of pageTextItems) {
          const lines = item.value.split(/\r?\n/);
          for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
            const text = lines[lineIndex].trim();
            if (!text) continue;

            const hasArabic = ARABIC_TEXT.test(text);
            const displayText = hasArabic
              ? ArabicReshaper.convertArabic(text)
              : text;
            const textWidth = arabicFont.widthOfTextAtSize(
              displayText,
              PDF_FIELD_FONT_SIZE,
            );
            const scaleX = outputPage.getWidth() / pageInfo.viewport.width;
            const scaleY = outputPage.getHeight() / pageInfo.viewport.height;
            const x = hasArabic
              ? item.left * scaleX + 220 * scaleX - textWidth
              : item.left * scaleX;
            const y =
              outputPage.getHeight() -
              (item.top + 12 + lineIndex * 16) * scaleY;

            outputPage.drawText(displayText, {
              x: Math.max(0, x),
              y: Math.max(0, y),
              size: PDF_FIELD_FONT_SIZE,
              font: arabicFont,
              color: rgb(0, 0, 0),
            });
          }
        }
      }

      const savedPdf = await outputPdf.save();
      if (outputPdf.getPageCount() !== pages.length) {
        throw new Error("تعذر الحفاظ على عدد صفحات الملف الأصلي.");
      }

      const downloadUrl = URL.createObjectURL(
        new Blob([new Uint8Array(savedPdf).buffer], {
          type: "application/pdf",
        }),
      );
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${file.name.replace(/\.pdf$/i, "")}_filled.pdf`;
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(downloadUrl);
      }, 1000);
      setStatusMessage("تم تنزيل الملف مع الحفاظ على صفحاته الأصلية.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  const reset = async () => {
    uploadIdRef.current += 1;
    await pdfDocumentRef.current?.destroy();
    pdfDocumentRef.current = null;
    setFile(null);
    pagesRef.current = [];
    setPages([]);
    setFreeTextItems([]);
    setIsLoading(false);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  return (
    <main
      className="min-h-screen bg-[#070b12] px-4 py-8 text-slate-100 sm:py-12"
      dir="rtl"
    >
      <section className="mx-auto w-full max-w-5xl">
        <header className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-bold text-blue-200">
            <FileText aria-hidden="true" className="h-4 w-4" />
            إضافة نص فوق PDF
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            تعديل PDF
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-400">
            ارفع ملف PDF وافتحه للمعاينة، ثم فعّل إضافة النص وانقر فوق المكان المطلوب.
          </p>
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || isExporting}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
            ) : (
              <UploadCloud aria-hidden="true" className="h-5 w-5" />
            )}
            {file ? "اختيار ملف آخر" : "اختر ملف PDF"}
          </button>

          {pages.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setIsAddTextMode((enabled) => !enabled)}
                className={`min-h-11 rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  isAddTextMode
                    ? "border-blue-500/50 bg-blue-500/20 text-blue-100"
                    : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                }`}
                aria-pressed={isAddTextMode}
              >
                <span className="inline-flex items-center gap-2">
                  <Type aria-hidden="true" className="h-4 w-4" />
                  إضافة نص
                </span>
              </button>
              <button
                type="button"
                onClick={() => void downloadFilledPdf()}
                disabled={isExporting || isLoading}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3 text-sm font-bold text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isExporting ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="h-5 w-5 animate-spin"
                  />
                ) : (
                  <Download aria-hidden="true" className="h-5 w-5" />
                )}
                تحميل الملف النهائي
              </button>
              <button
                type="button"
                onClick={() => void reset()}
                disabled={isExporting}
                aria-label="إزالة الملف"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-slate-300 transition hover:bg-slate-800 disabled:opacity-60"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                إعادة ضبط
              </button>
            </>
          )}
        </div>

        {file && (
          <p className="mb-4 text-center text-xs text-slate-400">
            {file.name}
            {pages.length > 0 && ` · ${pages.length} صفحات`}
          </p>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200"
          >
            {errorMessage}
          </p>
        )}
        {statusMessage && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-center text-sm text-emerald-200"
          >
            {statusMessage}
          </p>
        )}

        {!file && !isLoading && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-52 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-6 text-center transition hover:border-blue-500/60 hover:bg-slate-900"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-300">
              <UploadCloud aria-hidden="true" className="h-7 w-7" />
            </span>
            <span className="text-sm font-bold text-slate-200">
              اضغط لاختيار ملف PDF
            </span>
            <span className="text-xs text-slate-500">
              تُجرى المعالجة محلياً في متصفحك
            </span>
          </button>
        )}

        {isLoading && pages.length === 0 && (
          <div
            role="status"
            className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-400"
          >
            <LoaderCircle
              aria-hidden="true"
              className="h-5 w-5 animate-spin text-blue-400"
            />
            جارٍ قراءة صفحات المستند...
          </div>
        )}

        <div className="space-y-8">
          {pages.map((pageInfo, index) => (
            <section
              key={pageInfo.number}
              aria-label={`الصفحة ${pageInfo.number}`}
              className="mx-auto w-full max-w-[840px] overflow-hidden rounded-xl border border-slate-700 bg-slate-800 p-2 shadow-2xl"
            >
              <div
                className="relative mx-auto overflow-hidden bg-white"
                style={{
                  aspectRatio: `${pageInfo.viewport.width} / ${pageInfo.viewport.height}`,
                  cursor: isAddTextMode ? "text" : "default",
                }}
                onClick={(event) => addFreeText(pageInfo.number, pageInfo, event)}
              >
                <canvas
                  ref={(element) => {
                    canvasRefs.current[index] = element;
                  }}
                  className="pointer-events-none"
                  aria-label={`معاينة الصفحة ${pageInfo.number}`}
                />
                {freeTextItems
                  .filter((item) => item.pageNumber === pageInfo.number)
                  .map((item) => (
                    <textarea
                      key={item.id}
                      value={item.value}
                      dir="rtl"
                      lang="ar"
                      autoFocus
                      rows={1}
                      aria-label={`نص حر في الصفحة ${pageInfo.number}`}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) =>
                        updateFreeText(item.id, event.target.value)
                      }
                      className="absolute z-20 resize-none border-0 bg-transparent p-0 text-black shadow-none outline-none ring-0"
                      style={{
                        left: `${(item.left / pageInfo.viewport.width) * 100}%`,
                        top: `${(item.top / pageInfo.viewport.height) * 100}%`,
                        width: "220px",
                        minHeight: "24px",
                        fontSize: `${PDF_FIELD_FONT_SIZE}px`,
                        lineHeight: "16px",
                        fontFamily:
                          '"Noto Sans Arabic", Arial, Tahoma, sans-serif',
                        direction: "rtl",
                        textAlign: "right",
                        border: "none",
                        boxShadow: "none",
                      }}
                    />
                  ))}
              </div>
              <div className="flex justify-between px-1 pt-2 text-[11px] text-slate-400">
                <span>صفحة {pageInfo.number}</span>
                <span>{isAddTextMode ? "النقر يضيف نصاً حراً" : "اكتمل عرض الصفحة"}</span>
              </div>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
