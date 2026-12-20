"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  BookOpen,
  Brush,
  Files,
  Download,
  Highlighter,
  FileText,
  Image,
  Link2,
  LoaderCircle,
  List,
  PenLine,
  Printer,
  Redo2,
  Search,
  Stamp,
  Undo2,
  RotateCcw,
  Type,
  UploadCloud,
  Bold,
  X,
} from "lucide-react";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  StandardFonts,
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
  isBold: boolean;
  fontSize: number;
  fontFamily: "Noto Sans Arabic" | "Helvetica";
  color: string;
  opacity: number;
  direction: "rtl" | "ltr";
  align: "right" | "center" | "left";
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "حدث خطأ أثناء معالجة ملف PDF.";
}

function ToolbarButton({
  label,
  icon,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-10 min-w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 text-[9px] font-bold transition ${
        active
          ? "border-blue-500/60 bg-blue-500/20 text-blue-100"
          : "border-transparent text-slate-300 hover:border-slate-700 hover:bg-slate-800"
      } disabled:cursor-not-allowed disabled:opacity-35`}
    >
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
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
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [undoItems, setUndoItems] = useState<FreeTextItem[][]>([]);
  const [redoItems, setRedoItems] = useState<FreeTextItem[][]>([]);
  const [textFont, setTextFont] = useState<"Noto Sans Arabic" | "Helvetica">(
    "Noto Sans Arabic",
  );
  const [textColor, setTextColor] = useState("#111827");
  const [textOpacity, setTextOpacity] = useState(100);
  const [textSize, setTextSize] = useState(PDF_FIELD_FONT_SIZE);
  const [textDirection, setTextDirection] = useState<"rtl" | "ltr">("rtl");
  const [textAlign, setTextAlign] = useState<"right" | "center" | "left">("right");
  const [showTextInputModal, setShowTextInputModal] = useState(false);
  const [rawText, setRawText] = useState("");
  const [isBoldText, setIsBoldText] = useState(true);
  const [editingTextItemId, setEditingTextItemId] = useState<string | null>(null);
  const [pendingTextPosition, setPendingTextPosition] = useState<{
    pageNumber: number;
    left: number;
    top: number;
  } | null>(null);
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
    if (!selectedTextId) return;
    const selected = freeTextItems.find((item) => item.id === selectedTextId);
    if (!selected) return;
    setTextFont(selected.fontFamily);
    setTextColor(selected.color);
    setTextOpacity(selected.opacity);
    setTextSize(selected.fontSize);
    setTextDirection(selected.direction);
    setTextAlign(selected.align);
  }, [selectedTextId, freeTextItems]);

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
    setEditingTextItemId(null);
    setRawText("");
    setPendingTextPosition({ pageNumber, left, top });
    setShowTextInputModal(true);
  };

  const beginTextPlacement = () => {
    if (isAddTextMode) {
      setIsAddTextMode(false);
      setPendingTextPosition(null);
      setShowTextInputModal(false);
      setEditingTextItemId(null);
      setRawText("");
      return;
    }

    setEditingTextItemId(null);
    setRawText("");
    setIsBoldText(true);
    setSelectedTextId(null);
    setPendingTextPosition(null);
    setShowTextInputModal(false);
    setIsAddTextMode(true);
  };

  const beginTextEdit = (item: FreeTextItem) => {
    setEditingTextItemId(item.id);
    setRawText(item.value);
    setTextFont(item.fontFamily);
    setTextColor(item.color);
    setTextOpacity(item.opacity);
    setTextSize(item.fontSize);
    setTextDirection(item.direction);
    setTextAlign(item.align);
    setIsBoldText(item.isBold);
    setPendingTextPosition(null);
    setShowTextInputModal(true);
  };

  const handleConfirmTextInsert = () => {
    if (!rawText.trim()) return;

    if (editingTextItemId) {
      setUndoItems((history) => [...history, freeTextItems]);
      setRedoItems([]);
      setFreeTextItems((current) =>
        current.map((item) =>
          item.id === editingTextItemId
            ? {
                ...item,
                value: rawText,
                isBold: isBoldText,
                fontFamily: textFont,
                color: textColor,
                opacity: textOpacity,
                fontSize: textSize,
                direction: textDirection,
                align: textAlign,
              }
            : item,
        ),
      );
      setSelectedTextId(editingTextItemId);
    } else if (pendingTextPosition) {
      const item: FreeTextItem = {
        id: `${pendingTextPosition.pageNumber}-${Date.now()}-${freeTextItems.length}`,
        pageNumber: pendingTextPosition.pageNumber,
        left: pendingTextPosition.left,
        top: pendingTextPosition.top,
        value: rawText,
        isBold: isBoldText,
        fontSize: textSize,
        fontFamily: textFont,
        color: textColor,
        opacity: textOpacity,
        direction: textDirection,
        align: textAlign,
      };
      setUndoItems((history) => [...history, freeTextItems]);
      setRedoItems([]);
      setFreeTextItems((current) => [...current, item]);
      setSelectedTextId(item.id);
    }

    setRawText("");
    setPendingTextPosition(null);
    setShowTextInputModal(false);
    setEditingTextItemId(null);
    setIsAddTextMode(false);
  };

  const closeTextModal = () => {
    setShowTextInputModal(false);
    setEditingTextItemId(null);
    setRawText("");
    setPendingTextPosition(null);
  };

  const updateFreeText = (itemId: string, value: string) => {
    setFreeTextItems((current) => {
      setUndoItems((history) => [...history, current]);
      setRedoItems([]);
      return current.map((item) =>
        item.id === itemId ? { ...item, value } : item,
      );
    });
  };

  const updateSelectedText = (
    updates: Partial<FreeTextItem>,
  ) => {
    if (!selectedTextId) return;
    setUndoItems((history) => [...history, freeTextItems]);
    setRedoItems([]);
    setFreeTextItems((current) =>
      current.map((item) =>
        item.id === selectedTextId ? { ...item, ...updates } : item,
      ),
    );
  };

  const moveSelectedText = (
    deltaX: number,
    deltaY: number,
  ) => {
    if (!selectedTextId) return;
    setFreeTextItems((current) =>
      current.map((item) => {
        if (item.id !== selectedTextId) return item;
        const page = pages.find((candidate) => candidate.number === item.pageNumber);
        if (!page) return item;
        const maxLeft = Math.max(0, page.viewport.width - 220);
        const maxTop = Math.max(0, page.viewport.height - 28);
        return {
          ...item,
          left: Math.max(0, Math.min(maxLeft, item.left + deltaX)),
          top: Math.max(0, Math.min(maxTop, item.top + deltaY)),
        };
      }),
    );
  };

  const undo = () => {
    setUndoItems((history) => {
      if (history.length === 0) return history;
      const previous = history[history.length - 1];
      setRedoItems((next) => [freeTextItems, ...next]);
      setFreeTextItems(previous);
      return history.slice(0, -1);
    });
  };

  const redo = () => {
    setRedoItems((history) => {
      if (history.length === 0) return history;
      const next = history[0];
      setUndoItems((previous) => [...previous, freeTextItems]);
      setFreeTextItems(next);
      return history.slice(1);
    });
  };

  const loadPdf = async (selectedFile: File) => {
    const currentUploadId = ++uploadIdRef.current;
    setFile(selectedFile);
    pagesRef.current = [];
    setPages([]);
    setErrorMessage(null);
    setStatusMessage(null);
    setIsLoading(true);
    setFreeTextItems([]);
    setSelectedTextId(null);
    setIsAddTextMode(false);
    setShowTextInputModal(false);
    setEditingTextItemId(null);
    setPendingTextPosition(null);
    setRawText("");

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
      const helveticaFont = await outputPdf.embedFont(StandardFonts.Helvetica);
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

            const hasArabic =
              item.direction === "rtl" &&
              (item.fontFamily === "Noto Sans Arabic" ||
                ARABIC_TEXT.test(text));
            const displayText = hasArabic
              ? ArabicReshaper.convertArabic(text)
              : text;
            const exportFont =
              item.fontFamily === "Noto Sans Arabic"
                ? arabicFont
                : helveticaFont;
            const textWidth = exportFont.widthOfTextAtSize(
              displayText,
              item.fontSize,
            );
            const scaleX = outputPage.getWidth() / pageInfo.viewport.width;
            const scaleY = outputPage.getHeight() / pageInfo.viewport.height;
            const previewAnchorX = item.left * scaleX;
            const previewWidth = 220 * scaleX;
            const x =
              item.align === "center"
                ? previewAnchorX + (previewWidth - textWidth) / 2
                : item.align === "right"
                  ? previewAnchorX + previewWidth - textWidth
                  : previewAnchorX;
            const y =
              outputPage.getHeight() -
              (item.top + item.fontSize + lineIndex * (item.fontSize + 4)) *
                scaleY;

            outputPage.drawText(displayText, {
              x: Math.max(0, x),
              y: Math.max(0, y),
              size: item.fontSize,
              font: exportFont,
              color: rgb(
                parseInt(item.color.slice(1, 3), 16) / 255,
                parseInt(item.color.slice(3, 5), 16) / 255,
                parseInt(item.color.slice(5, 7), 16) / 255,
              ),
              opacity: item.opacity / 100,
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
    setSelectedTextId(null);
    setIsAddTextMode(false);
    setShowTextInputModal(false);
    setEditingTextItemId(null);
    setPendingTextPosition(null);
    setRawText("");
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
            إضافة نص وتعبئة نماذج PDF
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-300">
            لإضافة نص فوق الصفحات وتعبئة مربعات النماذج: ارفع ملف PDF وافتحه
            للمعاينة، ثم فعّل إضافة النص وانقر فوق المكان المطلوب.
          </p>
        </header>

        <div className="mb-6 flex flex-col items-stretch gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleFileChange}
          />
          {pages.length > 0 && (
            <>
              <div className="flex min-h-14 w-full items-center justify-between gap-2 overflow-x-auto rounded-xl border border-slate-700 bg-slate-950/90 p-2">
                <div className="flex shrink-0 items-center gap-1">
                  <ToolbarButton label="إضافة صفحات" icon={<Files className="h-4 w-4" />} onClick={() => fileInputRef.current?.click()} />
                  <ToolbarButton label="تراجع" icon={<Undo2 className="h-4 w-4" />} onClick={undo} disabled={undoItems.length === 0} />
                  <ToolbarButton label="إعادة" icon={<Redo2 className="h-4 w-4" />} onClick={redo} disabled={redoItems.length === 0} />
                  <ToolbarButton label="إضافة نص" icon={<Type className="h-4 w-4" />} active={isAddTextMode} onClick={beginTextPlacement} />
                  <ToolbarButton label="وقّع" icon={<PenLine className="h-4 w-4" />} disabled />
                  <ToolbarButton label="رسم" icon={<Brush className="h-4 w-4" />} disabled />
                  <ToolbarButton label="خط" icon={<PenLine className="h-4 w-4" />} disabled />
                  <ToolbarButton label="تمييز النص" icon={<Highlighter className="h-4 w-4" />} disabled />
                  <ToolbarButton label="صورة" icon={<Image className="h-4 w-4" />} disabled />
                  <ToolbarButton label="ختم" icon={<Stamp className="h-4 w-4" />} disabled />
                  <ToolbarButton label="رابط" icon={<Link2 className="h-4 w-4" />} disabled />
                  <ToolbarButton label="ملاحظة" icon={<BookOpen className="h-4 w-4" />} disabled />
                </div>
                <div className="flex shrink-0 items-center gap-1 border-r border-slate-700 pr-2">
                  <ToolbarButton label="إدارة الصفحات" icon={<List className="h-4 w-4" />} disabled />
                  <ToolbarButton label="طباعة" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()} />
                  <ToolbarButton label="بحث" icon={<Search className="h-4 w-4" />} onClick={() => {
                    const query = window.prompt("ابحث في الصفحة");
                    if (query) {
                      const browserWindow = window as Window & {
                        find?: (text: string, caseSensitive?: boolean) => boolean;
                      };
                      browserWindow.find?.(query, false);
                    }
                  }} />
                </div>
              </div>

              {isAddTextMode && (
                <div className="flex min-h-12 w-full items-center gap-2 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 px-2 py-2">
                  <select
                    aria-label="خط النص"
                    value={textFont}
                    onChange={(event) => {
                      const font = event.target.value as "Noto Sans Arabic" | "Helvetica";
                      setTextFont(font);
                      updateSelectedText({ fontFamily: font });
                    }}
                    className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    <option value="Noto Sans Arabic">Noto Sans Arabic</option>
                    <option value="Helvetica">Helvetica</option>
                  </select>
                  <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-2 text-xs text-slate-300">
                    اللون
                    <input aria-label="لون النص" type="color" value={textColor} onChange={(event) => {
                      setTextColor(event.target.value);
                      updateSelectedText({ color: event.target.value });
                    }} className="h-6 w-7 border-0 bg-transparent p-0" />
                  </label>
                  <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-2 text-xs text-slate-300">
                    <input aria-label="شفافية النص" type="range" min="10" max="100" value={textOpacity} onChange={(event) => {
                      const opacity = Number(event.target.value);
                      setTextOpacity(opacity);
                      updateSelectedText({ opacity });
                    }} className="w-20" />
                    {textOpacity}%
                  </label>
                  <select
                    aria-label="حجم الخط"
                    value={textSize}
                    onChange={(event) => {
                      const size = Number(event.target.value);
                      setTextSize(size);
                      updateSelectedText({ fontSize: size });
                    }}
                    className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-slate-100"
                  >
                    {[12, 14, 16, 18, 20].map((size) => <option key={size} value={size}>{size}px</option>)}
                  </select>
                  <div className="flex h-9 overflow-hidden rounded-lg border border-slate-700" dir="ltr" aria-label="اتجاه النص">
                    <button type="button" aria-label="اتجاه RTL" onClick={() => {
                      setTextDirection("rtl");
                      updateSelectedText({ direction: "rtl" });
                    }} className={`px-3 text-xs ${textDirection === "rtl" ? "bg-blue-600 text-white" : "bg-slate-950 text-slate-300"}`}>RTL</button>
                    <button type="button" aria-label="اتجاه LTR" onClick={() => {
                      setTextDirection("ltr");
                      updateSelectedText({ direction: "ltr" });
                    }} className={`px-3 text-xs ${textDirection === "ltr" ? "bg-blue-600 text-white" : "bg-slate-950 text-slate-300"}`}>LTR</button>
                  </div>
                  <div className="flex h-9 overflow-hidden rounded-lg border border-slate-700" dir="rtl" aria-label="محاذاة النص">
                    {([
                      ["right", "يمين"],
                      ["center", "وسط"],
                      ["left", "يسار"],
                    ] as const).map(([align, label]) => (
                      <button
                        key={align}
                        type="button"
                        aria-label={`محاذاة إلى ${label}`}
                        onClick={() => {
                          setTextAlign(align);
                          updateSelectedText({ align });
                        }}
                        className={`px-2.5 text-xs ${textAlign === align ? "bg-violet-600 text-white" : "bg-slate-950 text-slate-300"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="mr-auto flex items-center gap-1">
                    <ToolbarButton label="إحضار للأمام" icon={<ArrowUpToLine className="h-4 w-4" />} disabled />
                    <ToolbarButton label="إرسال للخلف" icon={<ArrowDownToLine className="h-4 w-4" />} disabled />
                  </div>
                </div>
              )}

              {isAddTextMode && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/40 bg-blue-950/40 p-3 text-sm">
                  <span className="font-bold text-blue-100">
                    المس أو انقر على المكان المطلوب في المستند لوضع النص
                  </span>
                  <button
                    type="button"
                    onClick={beginTextPlacement}
                    className="rounded-lg p-1.5 text-blue-200 hover:bg-blue-900/60"
                    aria-label="إلغاء وضع النص"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {showTextInputModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                  <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                        <Type className="h-4 w-4 text-blue-400" />
                        {editingTextItemId ? "تعديل النص" : "إضافة نص جديد"}
                      </span>
                      <button
                        type="button"
                        onClick={closeTextModal}
                        className="text-slate-400 hover:text-white"
                        aria-label="إغلاق"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <input
                      type="text"
                      autoFocus
                      placeholder="اكتب النص هنا..."
                      value={rawText}
                      dir={textDirection}
                      onChange={(event) => setRawText(event.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-right text-sm text-white focus:border-blue-500 focus:outline-none"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-400">اللون:</span>
                        <div className="mt-1 flex items-center gap-2">
                          {[
                            { color: "#111827", label: "أسود" },
                            { color: "#1e40af", label: "أزرق" },
                            { color: "#b91c1c", label: "أحمر" },
                            { color: "#ffffff", label: "أبيض" },
                          ].map((option) => (
                            <button
                              key={option.color}
                              type="button"
                              onClick={() => setTextColor(option.color)}
                              style={{ backgroundColor: option.color }}
                              className={`h-7 w-7 rounded-full border-2 transition ${
                                textColor.toLowerCase() === option.color
                                  ? "scale-110 border-blue-400 shadow-md"
                                  : "border-slate-600"
                              }`}
                              title={option.label}
                            />
                          ))}
                          <input
                            type="color"
                            value={textColor}
                            onChange={(event) => setTextColor(event.target.value)}
                            className="h-7 w-7 cursor-pointer border-0 bg-transparent"
                            title="لون مخصص"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col items-center space-y-1">
                        <span className="text-[11px] font-bold text-slate-400">السمك:</span>
                        <button
                          type="button"
                          onClick={() => setIsBoldText((bold) => !bold)}
                          className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            isBoldText
                              ? "border-blue-500 bg-blue-600 text-white"
                              : "border-slate-700 bg-slate-950 text-slate-400"
                          }`}
                        >
                          <Bold className="h-3.5 w-3.5" /> سميك
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConfirmTextInsert}
                      disabled={!rawText.trim()}
                      className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
                    >
                      {editingTextItemId ? "حفظ التعديلات" : "إدراج النص على المستند"}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-2">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-200">
                  <UploadCloud className="h-4 w-4" /> اختيار ملف آخر
                </button>
                <button type="button" onClick={() => void downloadFilledPdf()} disabled={isExporting} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-200">
                  {isExporting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} تحميل الملف النهائي
                </button>
                <button type="button" onClick={() => void reset()} disabled={isExporting} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-300">
                  <RotateCcw className="h-4 w-4" /> إعادة ضبط
                </button>
              </div>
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
              أضف النص وعبّئ النماذج ثم نزّل نسختك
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
                      dir={item.direction}
                      lang="ar"
                      autoFocus
                      rows={1}
                      aria-label={`نص حر في الصفحة ${pageInfo.number}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedTextId(item.id);
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        beginTextEdit(item);
                      }}
                      onFocus={() => setSelectedTextId(item.id)}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        setSelectedTextId(item.id);
                        setUndoItems((history) => [...history, freeTextItems]);
                        event.currentTarget.setPointerCapture(event.pointerId);
                        event.currentTarget.dataset.dragging = "true";
                      }}
                      onPointerMove={(event) => {
                        if (event.currentTarget.dataset.dragging !== "true") return;
                        const pageBounds =
                          event.currentTarget.parentElement?.getBoundingClientRect();
                        if (!pageBounds) return;
                        const left =
                          ((event.clientX - pageBounds.left) / pageBounds.width) *
                          pageInfo.viewport.width;
                        const top =
                          ((event.clientY - pageBounds.top) / pageBounds.height) *
                          pageInfo.viewport.height;
                        setFreeTextItems((current) =>
                          current.map((candidate) =>
                            candidate.id === item.id
                              ? {
                                  ...candidate,
                                  left: Math.max(
                                    0,
                                    Math.min(
                                      pageInfo.viewport.width - 220,
                                      left,
                                    ),
                                  ),
                                  top: Math.max(
                                    0,
                                    Math.min(
                                      pageInfo.viewport.height - 28,
                                      top,
                                    ),
                                  ),
                                }
                              : candidate,
                          ),
                        );
                      }}
                      onPointerUp={(event) => {
                        event.currentTarget.dataset.dragging = "false";
                        event.currentTarget.releasePointerCapture(event.pointerId);
                      }}
                      onKeyDown={(event) => {
                        const distance = event.shiftKey ? 10 : 1;
                        if (event.key === "ArrowLeft") {
                          event.preventDefault();
                          moveSelectedText(-distance, 0);
                        } else if (event.key === "ArrowRight") {
                          event.preventDefault();
                          moveSelectedText(distance, 0);
                        } else if (event.key === "ArrowUp") {
                          event.preventDefault();
                          moveSelectedText(0, -distance);
                        } else if (event.key === "ArrowDown") {
                          event.preventDefault();
                          moveSelectedText(0, distance);
                        }
                      }}
                      onChange={(event) =>
                        updateFreeText(item.id, event.target.value)
                      }
                      className={`absolute z-20 cursor-move resize-none bg-transparent p-1 text-black shadow-none outline-none ring-0 ${
                        selectedTextId === item.id
                          ? "border border-dashed border-blue-500"
                          : "border border-transparent hover:border-blue-400/70"
                      }`}
                      style={{
                        left: `${(item.left / pageInfo.viewport.width) * 100}%`,
                        top: `${(item.top / pageInfo.viewport.height) * 100}%`,
                        width: "220px",
                        minHeight: "24px",
                        fontSize: `${item.fontSize}px`,
                        lineHeight: `${item.fontSize + 4}px`,
                        fontFamily:
                          item.fontFamily === "Noto Sans Arabic"
                            ? '"Noto Sans Arabic", Arial, Tahoma, sans-serif'
                            : "Helvetica, Arial, sans-serif",
                        fontWeight: item.isBold ? 900 : 400,
                        direction: item.direction,
                        textAlign: item.align,
                        color: item.color,
                        opacity: item.opacity / 100,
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
