"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  FileSignature,
  ArrowRight,
  UploadCloud,
  FileText,
  Files,
  Type,
  PenTool,
  Image as ImageIcon,
  RotateCcw,
  Check,
  Sparkles,
  Trash2,
  Loader2,
  X,
  Bold,
  Pencil,
  ZoomIn,
  ZoomOut,
  Download,
  CheckCircle2,
  ShieldCheck,
  Zap,
  HelpCircle,
} from "lucide-react";
import { PDFDocument } from "pdf-lib";
import {
  deleteAllSavedMarks,
  deleteSavedMark,
  listSavedMarks,
  MAX_SAVED_MARK_BYTES,
  saveSavedMark,
  savedMarkBlobToDataUrl,
  type SavedMark,
  type SavedMarkKind,
} from "./saved-marks";

interface CanvasItem {
  id: string;
  type: "text" | "image";
  content: string;
  percentX: number;
  percentY: number;
  color?: string;
  sizePx: number;
  isBold?: boolean;
}

const MAX_IMAGE_SIZE_PX = 1600;

interface EditorPdfViewport {
  width: number;
  height: number;
}

interface EditorPdfPage {
  getViewport(options: { scale: number }): EditorPdfViewport;
  render(options: {
    canvasContext: CanvasRenderingContext2D;
    viewport: EditorPdfViewport;
  }): { promise: Promise<void> };
}

interface EditorPdfDocument {
  getPage(pageNumber: number): Promise<EditorPdfPage>;
}

interface EditorPdfJsLibrary {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(options: {
    data: ArrayBuffer;
    cMapUrl: string;
    cMapPacked: boolean;
  }): { promise: Promise<EditorPdfDocument> };
}

function isEditorPdfJsLibrary(value: unknown): value is EditorPdfJsLibrary {
  if (typeof value !== "object" || value === null) return false;
  const workerOptions = Reflect.get(value, "GlobalWorkerOptions");
  return (
    typeof Reflect.get(value, "getDocument") === "function" &&
    typeof workerOptions === "object" &&
    workerOptions !== null &&
    typeof Reflect.get(workerOptions, "workerSrc") === "string"
  );
}

function createCanvasItemId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const separatorIndex = dataUrl.indexOf(",");
  if (separatorIndex === -1) throw new Error("Invalid image data URL.");

  const base64 = dataUrl.slice(separatorIndex + 1);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;

    const handleLoad = () => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(img);
    };
    const handleError = () => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      reject(new Error("Unable to load an image for the edited document."));
    };

    img.onload = handleLoad;
    img.onerror = handleError;
    img.src = src;

    if (img.complete) {
      if (img.naturalWidth > 0) handleLoad();
      else handleError();
    }
  });
}

async function normalizeImageFileToPng(file: File): Promise<string> {
  const sourceDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Unable to read the selected image."));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(new Error("Unable to read the selected image."));
    reader.readAsDataURL(file);
  });

  const image = await loadImageElement(sourceDataUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (width === 0 || height === 0) throw new Error("The selected image has invalid dimensions.");
  if (width > 6000 || height > 6000 || width * height > 24000000) {
    throw new Error("The selected image is too large to process safely.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas context unavailable.");
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

let editorPdfJsLoadPromise: Promise<EditorPdfJsLibrary> | null = null;

async function loadEditorPdfJs(): Promise<EditorPdfJsLibrary> {
  if (typeof window === "undefined") {
    throw new Error("PDF engine is only available in the browser.");
  }

  const existingLibrary = Reflect.get(window, "pdfjsLib");
  if (isEditorPdfJsLibrary(existingLibrary)) return existingLibrary;

  if (!editorPdfJsLoadPromise) {
    editorPdfJsLoadPromise = new Promise<EditorPdfJsLibrary>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        const library = Reflect.get(window, "pdfjsLib");
        if (!isEditorPdfJsLibrary(library)) {
          editorPdfJsLoadPromise = null;
          reject(new Error("PDF engine error"));
          return;
        }

        library.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(library);
      };
      script.onerror = () => {
        editorPdfJsLoadPromise = null;
        reject(new Error("CDN load error"));
      };
      document.head.appendChild(script);
    });
  }

  return editorPdfJsLoadPromise;
}

export default function EditorTool() {
  const [mode, setMode] = useState<"single" | "multi" | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [selectedPageIndex, setSelectedPageIndex] = useState<number>(0);

  const [activePageImage, setActivePageImage] = useState<string | null>(null);
  const [previewWidth, setPreviewWidth] = useState(0);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [items, setItems] = useState<CanvasItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // شاشة التحميل والنتيجة النهائية مع البانر الإعلاني
  const [downloadReady, setDownloadReady] = useState(false);
  const [finalDownloadUrl, setFinalDownloadUrl] = useState<string | null>(null);
  const [outputFileName, setOutputFileName] = useState<string>("apdf_edited.pdf");

  // نافذة إدخال النص للجوال
  const [showTextInputModal, setShowTextInputModal] = useState(false);
  const [rawText, setRawText] = useState("");
  const [selectedColor, setSelectedColor] = useState("#000000");
  const [isBoldText, setIsBoldText] = useState(true);
  const [isPlacingText, setIsPlacingText] = useState(false);
  const [textPosition, setTextPosition] = useState({ x: 0.3, y: 0.4 });
  const [editingTextItemId, setEditingTextItemId] = useState<string | null>(null);

  const [activeTool, setActiveTool] = useState<"signature" | "stamp" | null>(null);
  const [signatureMode, setSignatureMode] = useState<"draw" | "upload">("draw");
  const previewWrapperRef = useRef<HTMLDivElement | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMarks, setSavedMarks] = useState<SavedMark[]>([]);
  const [savedMarkPreviews, setSavedMarkPreviews] = useState<Record<string, string>>({});
  const [savedMarksLoading, setSavedMarksLoading] = useState(true);
  const [savedMarkNotice, setSavedMarkNotice] = useState<string | null>(null);
  const [savedMarkNoticeIsError, setSavedMarkNoticeIsError] = useState(false);
  const savedMarkPreviewUrlsRef = useRef(new Map<string, string>());

  const selectedItem = items.find((it) => it.id === selectedItemId);
  const displayScale = previewWidth > 0 ? previewWidth / 800 : 1;

  useEffect(() => {
    const preview = previewWrapperRef.current;
    if (!preview) return;

    const updatePreviewWidth = () => {
      const width = preview.clientWidth;
      setPreviewWidth((currentWidth) => (currentWidth === width ? currentWidth : width));
    };

    updatePreviewWidth();
    const observer = new ResizeObserver(updatePreviewWidth);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [activePageImage]);

  useEffect(() => {
    let active = true;
    void listSavedMarks()
      .then((marks) => {
        if (!active) return;
        const previews = new Map(savedMarkPreviewUrlsRef.current);
        marks.forEach((mark) => {
          if (!previews.has(mark.id)) {
            previews.set(mark.id, URL.createObjectURL(mark.image));
          }
        });
        savedMarkPreviewUrlsRef.current = previews;
        setSavedMarkPreviews(Object.fromEntries(previews));
        setSavedMarks((current) => {
          const combined = new Map(marks.map((mark) => [mark.id, mark]));
          current.forEach((mark) => combined.set(mark.id, mark));
          return [...combined.values()].sort((first, second) => second.createdAt - first.createdAt);
        });
      })
      .catch(() => {
        if (active) {
          setSavedMarkNotice("تعذر قراءة المحفوظات المحلية في هذا المتصفح.");
          setSavedMarkNoticeIsError(true);
        }
      })
      .finally(() => {
        if (active) setSavedMarksLoading(false);
      });

    return () => {
      active = false;
      savedMarkPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      savedMarkPreviewUrlsRef.current.clear();
    };
  }, []);

  const renderPdfPageToImage = async (file: File, pageNum: number): Promise<string> => {
    const pdfjsLib = await loadEditorPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: arrayBuffer,
      cMapUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
      cMapPacked: true,
    });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNum);

    const viewport = page.getViewport({ scale: 3.0 });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL("image/png");
  };

  const handleSingleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    setStatusMsg("جاري تجهيز المستند...");

    try {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          setActivePageImage(reader.result as string);
          setItems([]);
          setProcessing(false);
          setStatusMsg(null);
        };
        reader.readAsDataURL(file);
      } else {
        setOriginalFile(file);
        const imgData = await renderPdfPageToImage(file, 1);
        setActivePageImage(imgData);
        setItems([]);
      }
    } catch {
      setStatusMsg("حدث خطأ أثناء قراءة الملف.");
    } finally {
      setProcessing(false);
    }
  };

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    setStatusMsg("جاري فحص المستند...");

    try {
      setOriginalFile(file);
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      setTotalPages(pdfDoc.getPageCount());
    } catch {
      setStatusMsg("ملف غير صالح.");
    } finally {
      setProcessing(false);
      setStatusMsg(null);
    }
  };

  const choosePageToEdit = async (pageIdx: number) => {
    if (!originalFile) return;
    setProcessing(true);
    setSelectedPageIndex(pageIdx);
    setStatusMsg(`جاري إعداد الصفحة ${pageIdx + 1}...`);

    try {
      const imgData = await renderPdfPageToImage(originalFile, pageIdx + 1);
      setActivePageImage(imgData);
      setItems([]);
    } catch {
      setStatusMsg("تعذر فتح الصفحة.");
    } finally {
      setProcessing(false);
      setStatusMsg(null);
    }
  };

  const handleConfirmTextInsert = () => {
    if (!rawText.trim()) return;

    if (editingTextItemId) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingTextItemId
            ? { ...item, content: rawText, color: selectedColor, isBold: isBoldText }
            : item
        )
      );
      setSelectedItemId(editingTextItemId);
    } else {
      const newItem: CanvasItem = {
        id: createCanvasItemId(),
        type: "text",
        content: rawText,
        percentX: textPosition.x,
        percentY: textPosition.y,
        sizePx: 26,
        color: selectedColor,
        isBold: isBoldText,
      };

      setItems((prev) => [...prev, newItem]);
      setSelectedItemId(newItem.id);
    }

    setRawText("");
    setShowTextInputModal(false);
    setEditingTextItemId(null);
  };

  const beginTextPlacement = () => {
    setEditingTextItemId(null);
    setRawText("");
    setSelectedColor("#000000");
    setIsBoldText(true);
    setSelectedItemId(null);
    setIsPlacingText(true);
    setShowTextInputModal(false);
  };

  const beginTextEdit = (item: CanvasItem) => {
    setEditingTextItemId(item.id);
    setRawText(item.content);
    setSelectedColor(item.color || "#000000");
    setIsBoldText(Boolean(item.isBold));
    setShowTextInputModal(true);
  };

  const handlePlaceText = (clientX: number, clientY: number) => {
    const container = previewWrapperRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    setTextPosition({
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    });
    setIsPlacingText(false);
    setShowTextInputModal(true);
  };

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("يرجى اختيار صورة للتوقيع.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setSaveError("حجم صورة التوقيع يتجاوز الحد الآمن (20 ميجابايت).");
      return;
    }

    try {
      const pngDataUrl = await normalizeImageFileToPng(file);
      const newItem: CanvasItem = {
        id: createCanvasItemId(),
        type: "image",
        content: pngDataUrl,
        percentX: 0.35,
        percentY: 0.4,
        sizePx: 130,
      };
      setItems((prev) => [...prev, newItem]);
      setSelectedItemId(newItem.id);
      setActiveTool(null);
      setSaveError(null);
      await storeMarkLocally("signature", file.name, pngDataUrl);
    } catch (error) {
      console.error("Signature image error:", error);
      setSaveError("تعذر قراءة صورة التوقيع.");
    }
  };

  const handleStampUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("يرجى اختيار صورة للختم.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setSaveError("حجم صورة الختم يتجاوز الحد الآمن (20 ميجابايت).");
      return;
    }

    try {
      const pngDataUrl = await normalizeImageFileToPng(file);
      const newItem: CanvasItem = {
        id: createCanvasItemId(),
        type: "image",
        content: pngDataUrl,
        percentX: 0.35,
        percentY: 0.4,
        sizePx: 120,
      };
      setItems((prev) => [...prev, newItem]);
      setSelectedItemId(newItem.id);
      setActiveTool(null);
      setSaveError(null);
      await storeMarkLocally("stamp", file.name, pngDataUrl);
    } catch (error) {
      console.error("Stamp image error:", error);
      setSaveError("تعذر قراءة صورة الختم.");
    }
  };

  const saveSignature = async () => {
    if (!sigCanvasRef.current) return;
    const dataUrl = sigCanvasRef.current.toDataURL("image/png");
    const newItem: CanvasItem = {
      id: createCanvasItemId(),
      type: "image",
      content: dataUrl,
      percentX: 0.35,
      percentY: 0.5,
      sizePx: 130,
    };
    setItems((prev) => [...prev, newItem]);
    setSelectedItemId(newItem.id);
    setActiveTool(null);
    await storeMarkLocally("signature", "توقيع مرسوم", dataUrl);
  };

  const storeMarkLocally = async (kind: SavedMarkKind, name: string, dataUrl: string) => {
    try {
      const mark = await saveSavedMark(kind, name, dataUrl);
      const previewUrl = URL.createObjectURL(mark.image);
      savedMarkPreviewUrlsRef.current.set(mark.id, previewUrl);
      setSavedMarkPreviews(Object.fromEntries(savedMarkPreviewUrlsRef.current));
      setSavedMarks((current) => [mark, ...current.filter((savedMark) => savedMark.id !== mark.id)]);
      setSavedMarkNotice("حُفظ العنصر في هذا المتصفح فقط، ولن يُرسل إلى خوادم الموقع.");
      setSavedMarkNoticeIsError(false);
    } catch (error) {
      setSavedMarkNotice(
        error instanceof Error
          ? error.message
          : `تعذر حفظ ${kind === "signature" ? "التوقيع" : "الختم"} محلياً.`,
      );
      setSavedMarkNoticeIsError(true);
    }
  };

  const applySavedMark = async (mark: SavedMark) => {
    try {
      const content = await savedMarkBlobToDataUrl(mark.image);
      const newItem: CanvasItem = {
        id: createCanvasItemId(),
        type: "image",
        content,
        percentX: 0.35,
        percentY: mark.kind === "signature" ? 0.4 : 0.35,
        sizePx: mark.kind === "signature" ? 130 : 120,
      };
      setItems((previous) => [...previous, newItem]);
      setSelectedItemId(newItem.id);
      setActiveTool(null);
      setSavedMarkNotice("تمت إضافة العنصر المحفوظ إلى المستند.");
      setSavedMarkNoticeIsError(false);
    } catch {
      setSavedMarkNotice("تعذرت قراءة الصورة المحفوظة من هذا المتصفح.");
      setSavedMarkNoticeIsError(true);
    }
  };

  const removeSavedMark = async (mark: SavedMark) => {
    try {
      await deleteSavedMark(mark.id);
      const previewUrl = savedMarkPreviewUrlsRef.current.get(mark.id);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      savedMarkPreviewUrlsRef.current.delete(mark.id);
      setSavedMarkPreviews(Object.fromEntries(savedMarkPreviewUrlsRef.current));
      setSavedMarks((current) => current.filter((savedMark) => savedMark.id !== mark.id));
      setSavedMarkNotice("تم حذف العنصر من هذا المتصفح.");
      setSavedMarkNoticeIsError(false);
    } catch {
      setSavedMarkNotice("تعذر حذف العنصر من هذا المتصفح.");
      setSavedMarkNoticeIsError(true);
    }
  };

  const removeAllSavedMarks = async () => {
    try {
      await deleteAllSavedMarks();
      savedMarkPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      savedMarkPreviewUrlsRef.current.clear();
      setSavedMarkPreviews({});
      setSavedMarks([]);
      setSavedMarkNotice("تم حذف جميع التواقيع والأختام من هذا المتصفح.");
      setSavedMarkNoticeIsError(false);
    } catch {
      setSavedMarkNotice("تعذر حذف المحفوظات من هذا المتصفح.");
      setSavedMarkNoticeIsError(true);
    }
  };

  const renderSavedMarkLibrary = (kind: SavedMarkKind) => {
    const marks = savedMarks.filter((mark) => mark.kind === kind);
    const label = kind === "signature" ? "التواقيع" : "الأختام";

    return (
      <section className="space-y-3 border-t border-slate-800 pt-3" aria-label={`${label} المحفوظة`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-200">{label} المحفوظة على هذا المتصفح</h3>
          {savedMarks.length > 0 && (
            <button
              type="button"
              onClick={() => void removeAllSavedMarks()}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" /> حذف الكل
            </button>
          )}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          تحفظ الصور في مساحة هذا المتصفح فقط، ولا تُرفع أو تُحفظ على خوادم الموقع. الحد الأقصى للصورة {Math.floor(MAX_SAVED_MARK_BYTES / (1024 * 1024))} ميجابايت، ويمكنك استخدامها أو حذفها في أي وقت.
        </p>
        {savedMarksLoading ? (
          <p className="text-xs text-slate-500">جارٍ تحميل المحفوظات المحلية...</p>
        ) : marks.length === 0 ? (
          <p className="text-xs text-slate-500">لا توجد {label} محفوظة على هذا المتصفح.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {marks.map((mark) => (
              <div key={mark.id} className="min-w-0 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                <div className="flex h-20 items-center justify-center overflow-hidden rounded-lg bg-white/5 p-2">
                  {savedMarkPreviews[mark.id] && (
                    <img src={savedMarkPreviews[mark.id]} alt={mark.name} className="max-h-full max-w-full object-contain" />
                  )}
                </div>
                <p className="truncate text-[11px] font-semibold text-slate-300" title={mark.name}>{mark.name}</p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void applySavedMark(mark)}
                    className="flex-1 rounded-lg bg-purple-600 px-2 py-1.5 text-xs font-bold text-white hover:bg-purple-500"
                  >
                    استخدام
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeSavedMark(mark)}
                    aria-label={`حذف ${mark.name}`}
                    title="حذف من هذا المتصفح"
                    className="rounded-lg border border-slate-700 px-2 py-1.5 text-slate-300 hover:border-rose-500/50 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  const renderComposedImage = async (): Promise<string> => {
    if (!activePageImage) throw new Error("No document preview is available.");

    const bgImg = await loadImageElement(activePageImage);
    const naturalW = bgImg.naturalWidth || bgImg.width;
    const naturalH = bgImg.naturalHeight || bgImg.height;
    if (naturalW === 0 || naturalH === 0) {
      throw new Error("The document preview has invalid dimensions.");
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = naturalW;
    offscreen.height = naturalH;
    const ctx = offscreen.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bgImg, 0, 0);

    for (const itm of items) {
      const exactX = itm.percentX * naturalW;
      const exactY = itm.percentY * naturalH;
      const exactSize = (itm.sizePx / 800) * naturalW;

      if (itm.type === "text") {
        const fontWeightStr = itm.isBold ? "900" : "normal";
        ctx.font = `${fontWeightStr} ${exactSize}px Arial, Helvetica, sans-serif`;
        ctx.fillStyle = itm.color || "#000000";
        ctx.textBaseline = "top";
        ctx.direction = "rtl";
        ctx.textAlign = "right";

        const textWidth = ctx.measureText(itm.content).width;
        ctx.fillText(itm.content, exactX + textWidth, exactY);
      } else if (itm.type === "image") {
        const img = await loadImageElement(itm.content);
        const imageW = img.naturalWidth || img.width;
        const imageH = img.naturalHeight || img.height;
        if (imageW === 0 || imageH === 0) {
          throw new Error("An annotation image has invalid dimensions.");
        }

        const ratio = imageH / imageW;
        ctx.drawImage(img, exactX, exactY, exactSize, exactSize * ratio);
      }
    }

    return offscreen.toDataURL("image/png");
  };

  // اعتماد التعديلات والانتقال إلى صفحة التحميل والبانر الإعلاني
  const handleCommitEdit = async () => {
    setSaveError(null);
    setProcessing(true);
    setStatusMsg("جاري حفظ التعديلات وإعداد ملف الـ PDF...");

    try {
      const editedDataUrl = await renderComposedImage();
      const imgBytes = dataUrlToUint8Array(editedDataUrl);
      let finalBlob: Blob;

      if (mode === "single" || !originalFile) {
        const newPdf = await PDFDocument.create();
        const embedded = await newPdf.embedPng(imgBytes);
        const isOriginalPdf =
          originalFile?.type === "application/pdf" || originalFile?.name.toLowerCase().endsWith(".pdf");
        const originalPdf = isOriginalPdf && originalFile
          ? await PDFDocument.load(await originalFile.arrayBuffer())
          : null;
        const pageSize = originalPdf
          ? originalPdf.getPage(0).getSize()
          : { width: embedded.width, height: embedded.height };
        const page = newPdf.addPage([pageSize.width, pageSize.height]);
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: pageSize.width,
          height: pageSize.height,
        });

        const bytes = await newPdf.save();
        finalBlob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      } else {
        const originalBytes = await originalFile.arrayBuffer();
        const pdfDoc = await PDFDocument.load(originalBytes);
        const embedded = await pdfDoc.embedPng(imgBytes);

        const targetIdx = selectedPageIndex;
        const targetPage = pdfDoc.getPage(targetIdx);
        const { width, height } = targetPage.getSize();

        const newPage = pdfDoc.insertPage(targetIdx, [width, height]);
        newPage.drawImage(embedded, { x: 0, y: 0, width, height });
        pdfDoc.removePage(targetIdx + 1);

        const updatedBytes = await pdfDoc.save();
        finalBlob = new Blob([updatedBytes as unknown as BlobPart], { type: "application/pdf" });
      }

      const generatedUrl = URL.createObjectURL(finalBlob);
      setFinalDownloadUrl(generatedUrl);
      setOutputFileName(`apdf_edited_${Date.now()}.pdf`);

      // التحويل لصفحة التحميل والبانر
      setDownloadReady(true);
    } catch (err) {
      console.error("Save PDF error:", err);
      const reason = err instanceof Error ? err.message : String(err);
      setSaveError(`تعذر حفظ الملف: ${reason}`);
    } finally {
      setProcessing(false);
      setStatusMsg(null);
    }
  };

  const handleStartMove = (
    clientX: number,
    clientY: number,
    itemId: string,
    initialPercentX: number,
    initialPercentY: number
  ) => {
    setSelectedItemId(itemId);
    const container = previewWrapperRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const startX = clientX;
    const startY = clientY;

    const moveHandler = (moveX: number, moveY: number) => {
      const deltaX = moveX - startX;
      const deltaY = moveY - startY;

      const newPercentX = Math.max(0, Math.min(0.92, initialPercentX + deltaX / rect.width));
      const newPercentY = Math.max(0, Math.min(0.95, initialPercentY + deltaY / rect.height));

      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, percentX: newPercentX, percentY: newPercentY }
            : it
        )
      );
    };

    const onMouseMove = (moveEv: MouseEvent) => moveHandler(moveEv.clientX, moveEv.clientY);
    const onTouchMove = (touchEv: TouchEvent) => {
      if (touchEv.touches.length > 0) {
        moveHandler(touchEv.touches[0].clientX, touchEv.touches[0].clientY);
      }
    };

    const cleanup = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", cleanup);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", cleanup);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", cleanup);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", cleanup);
  };

  const handleStartResize = (
    clientX: number,
    itemId: string,
    initialSize: number,
    itemType: CanvasItem["type"],
  ) => {
    const startX = clientX;
    const maxSize = itemType === "image" ? MAX_IMAGE_SIZE_PX : 120;

    const resizeHandler = (currX: number) => {
      const deltaX = currX - startX;
      const newSize = Math.max(7, Math.min(maxSize, initialSize + deltaX / displayScale));
      setItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, sizePx: newSize } : it))
      );
    };

    const onMouseMove = (moveEv: MouseEvent) => resizeHandler(moveEv.clientX);
    const onTouchMove = (touchEv: TouchEvent) => {
      if (touchEv.touches.length > 0) {
        resizeHandler(touchEv.touches[0].clientX);
      }
    };

    const cleanup = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", cleanup);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", cleanup);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", cleanup);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", cleanup);
  };

  // إعادة ضبط المحرر للبدء من جديد
  const handleReset = () => {
    setDownloadReady(false);
    setFinalDownloadUrl(null);
    setActivePageImage(null);
    setZoomLevel(100);
    setOriginalFile(null);
    setTotalPages(0);
    setItems([]);
    setMode(null);
  };

  return (
    <div className="min-h-screen bg-[#070b12] text-slate-100 font-sans selection:bg-purple-500 selection:text-white relative flex flex-col justify-between" dir="rtl">
      <div className="absolute top-0 right-1/4 w-[500px] h-[350px] bg-purple-600/10 blur-[130px] rounded-full pointer-events-none" />

      {/* Header */}
      <header className="relative z-30 max-w-6xl mx-auto w-full px-4 py-4 flex items-center justify-between border-b border-slate-900">
        <Link
          href="/"
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800"
        >
          <ArrowRight className="w-4 h-4" /> الرئيسية
        </Link>
        <div className="flex items-center gap-2">
          <span className="font-black text-lg tracking-tight text-white">
            apdf<span className="text-purple-400">.app</span>
          </span>
          <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 border border-purple-500/20">
            <FileSignature className="w-4 h-4" />
          </div>
        </div>
      </header>

      <main className="relative z-20 max-w-4xl mx-auto px-3 py-6 flex-1 w-full space-y-12">
        {processing && (
          <div className="fixed inset-0 z-50 bg-[#070b12]/80 backdrop-blur-md flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
            <span className="text-sm font-bold text-white">{statusMsg || "جاري المعالجة..."}</span>
          </div>
        )}

        {saveError && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-rose-500/40 bg-rose-950/70 px-4 py-3 text-sm font-bold text-rose-200"
          >
            {saveError}
          </div>
        )}
        {savedMarkNotice && (
          <div
            role={savedMarkNoticeIsError ? "alert" : "status"}
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-sm font-bold ${
              savedMarkNoticeIsError
                ? "border-rose-500/40 bg-rose-950/70 text-rose-200"
                : "border-emerald-500/30 bg-emerald-950/50 text-emerald-200"
            }`}
          >
            {savedMarkNotice}
          </div>
        )}

        {/* 🌟 شاشة التحميل المستقلة والبانر الإعلاني عند اكتمال العمل 🌟 */}
        {downloadReady && finalDownloadUrl ? (
          <div className="max-w-xl mx-auto space-y-6 pt-2 animate-in fade-in zoom-in-95 duration-200">
            {/* 📢 مربع البانر الإعلاني (AdSense / Sponsor Area) */}
            <div className="w-full bg-slate-900/70 border border-dashed border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[120px] sm:min-h-[160px] relative overflow-hidden group">
              <span className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase mb-1">
                إعلان / Sponsored Ad
              </span>
              <div className="text-xs text-slate-400 flex flex-col items-center justify-center gap-1">
                <span className="font-bold text-slate-300">مساحة إعلانية جاهزة</span>
                <span className="text-[11px] text-slate-500">Google AdSense Responsive Banner</span>
              </div>
            </div>

            {/* بطاقة التهنئة وزر التحميل الرئيسي */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-6 shadow-2xl relative">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-black text-white">تم تجهيز ملفك بنجاح!</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  تم حفظ كافة النصوص والتواقيع في موضعها الدقيق وأصبح الملف جاهزاً للتحميل.
                </p>
              </div>

              {/* زر التحميل الكبير المريح للجوال */}
              <div className="space-y-3 pt-2">
                <a
                  href={finalDownloadUrl}
                  download={outputFileName}
                  className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/20 active:scale-95 transition-all"
                >
                  <Download className="w-5 h-5" /> اضغط هنا لتحميل الملف (PDF)
                </a>

                <button
                  onClick={handleReset}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs flex items-center justify-center gap-2 border border-slate-800 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> تعديل ملف آخر
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* باقي مراحل المحرر السابقة */
          <>
            {/* 1. اختيار المسار */}
            {!mode && (
              <div className="max-w-xl mx-auto text-center space-y-6 pt-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-400 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" /> محرر الجوال السريع
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black text-white">
                    تعديل وتوقيع <span className="text-purple-400">المستندات</span>
                  </h1>
                  <p className="text-slate-400 text-xs">
                    اختر نوع المستند للبدء:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-right">
                  <button
                    onClick={() => setMode("single")}
                    className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-purple-500/60 transition flex flex-col justify-between h-[160px]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white mb-0.5">صفحة واحدة أو صورة</h3>
                      <p className="text-[11px] text-slate-400">تعديل فوري على شهادة أو فاتورة</p>
                    </div>
                  </button>

                  <button
                    onClick={() => setMode("multi")}
                    className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-emerald-500/60 transition flex flex-col justify-between h-[160px]"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                      <Files className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white mb-0.5">مستند متعدد الصفحات</h3>
                      <p className="text-[11px] text-slate-400">اختيار صفحة محددة لتعديلها واستبدالها</p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* 2. رفع الملف */}
            {mode && !activePageImage && totalPages === 0 && (
              <div className="max-w-md mx-auto space-y-4 pt-4">
                <button
                  onClick={() => {
                    setMode(null);
                    setOriginalFile(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> تغيير نوع المستند
                </button>

                <label className="border-2 border-dashed border-slate-800 hover:border-purple-500/60 rounded-2xl p-10 flex flex-col items-center justify-center cursor-pointer transition bg-slate-950/60 text-center shadow-xl group">
                  <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mb-3">
                    <UploadCloud className="w-7 h-7" />
                  </div>
                  <span className="text-sm font-bold text-white mb-1">
                    {mode === "single" ? "اختر صورة أو ملف PDF" : "اختر ملف PDF متعدد الصفحات"}
                  </span>
                  <span className="text-[11px] text-slate-500">من ألبوم الصور أو ملفات الجهاز</span>
                  <input
                    type="file"
                    accept={mode === "single" ? ".pdf,image/*" : ".pdf"}
                    onChange={mode === "single" ? handleSingleUpload : handleMultiUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* 3. شبكة الصفحات */}
            {mode === "multi" && !activePageImage && totalPages > 0 && (
              <div className="space-y-4">
                <div className="bg-slate-950/70 border border-slate-800 p-4 rounded-xl">
                  <h2 className="text-sm font-bold text-white">صفحات المستند ({totalPages})</h2>
                  <p className="text-[11px] text-slate-400">المس أي صفحة لبدء الكتابة والتوقيع عليها:</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Array.from({ length: totalPages }, (_, i) => (
                    <button
                      key={i}
                      onClick={() => choosePageToEdit(i)}
                      className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-purple-500 transition flex flex-col items-center justify-center gap-1.5"
                    >
                      <FileText className="w-6 h-6 text-slate-500" />
                      <span className="text-xs font-bold text-slate-200">صفحة {i + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. مساحة التعديل المخصصة للجوال */}
            {activePageImage && (
              <div className="space-y-4">
                {/* شريط الإجراءات العلوي */}
                <div className="flex items-center justify-between gap-2 bg-slate-950/90 border border-slate-800 p-2.5 rounded-2xl backdrop-blur-md">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={beginTextPlacement}
                      className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 bg-purple-600 hover:bg-purple-500 text-white shadow-md transition"
                    >
                      <Type className="w-3.5 h-3.5" /> كتابة نص
                    </button>

                    <button
                      onClick={() => setActiveTool(activeTool === "signature" ? null : "signature")}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border transition ${
                        activeTool === "signature"
                          ? "bg-purple-500 text-slate-950 border-purple-400"
                          : "bg-slate-900 text-slate-300 border-slate-800"
                      }`}
                    >
                      <PenTool className="w-3.5 h-3.5" /> توقيع
                    </button>

                    <label className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 border bg-slate-900 text-slate-300 border-slate-800 cursor-pointer">
                      <ImageIcon className="w-3.5 h-3.5" /> ختم
                      <input type="file" accept="image/*" onChange={handleStampUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveTool(activeTool === "stamp" ? null : "stamp")}
                      aria-label="الأختام المحفوظة"
                      title="الأختام المحفوظة على هذا المتصفح"
                      className={`px-2.5 py-2 rounded-xl border transition ${
                        activeTool === "stamp"
                          ? "bg-purple-500 text-slate-950 border-purple-400"
                          : "bg-slate-900 text-slate-300 border-slate-800"
                      }`}
                    >
                      <Files className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleCommitEdit();
                    }}
                    disabled={processing}
                    className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1 shadow-lg shadow-emerald-500/20"
                  >
                    <Check className="w-3.5 h-3.5" /> حفظ الملف
                  </button>
                </div>

                {activeTool === "stamp" && (
                  <div className="p-3 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-200">محفوظات الأختام</h2>
                      <label className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer hover:border-purple-500/50">
                        <UploadCloud className="h-4 w-4 text-purple-400" /> رفع ختم جديد
                        <input type="file" accept="image/*" onChange={handleStampUpload} className="hidden" />
                      </label>
                    </div>
                    {renderSavedMarkLibrary("stamp")}
                  </div>
                )}

                <div className="hidden md:flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => setZoomLevel((level) => Math.max(100, level - 25))}
                    disabled={zoomLevel <= 100}
                    className="p-1 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="تصغير المستند"
                    title="تصغير"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="min-w-12 text-center text-xs font-bold text-slate-200">{zoomLevel}%</span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel((level) => Math.min(200, level + 25))}
                    disabled={zoomLevel >= 200}
                    className="p-1 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="تكبير المستند"
                    title="تكبير"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(100)}
                    disabled={zoomLevel === 100}
                    className="px-1.5 py-1 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 text-[11px] font-bold"
                    aria-label="إعادة التكبير إلى 100%"
                    title="إعادة الضبط"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> 100%
                  </button>
                </div>

                {/* شريط تحكم سريع بالعنصر المختار */}
                {selectedItem && (
                  <div className="p-2.5 bg-slate-900/95 border border-purple-500/30 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                    {selectedItem.type === "text" && (
                      <div className="flex flex-1 items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => beginTextEdit(selectedItem)}
                          className="px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 flex items-center gap-1 whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" /> تعديل النص
                        </button>
                        <span className="text-[11px] text-purple-400 font-bold whitespace-nowrap">حجم الخط:</span>
                        <input
                          type="range"
                          min={7}
                          max={72}
                          value={selectedItem.sizePx}
                          onChange={(e) => {
                            const newSz = Number(e.target.value);
                            setItems((prev) =>
                              prev.map((it) => (it.id === selectedItem.id ? { ...it, sizePx: newSz } : it))
                            );
                          }}
                          className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                        />
                        <span className="text-[11px] font-bold text-slate-300 w-8">{selectedItem.sizePx}</span>

                        <button
                          type="button"
                          onClick={() => {
                            setItems((prev) =>
                              prev.map((it) =>
                                it.id === selectedItem.id ? { ...it, isBold: !it.isBold } : it
                              )
                            );
                          }}
                          className={`p-1.5 rounded-lg border text-xs font-bold transition ${
                            selectedItem.isBold
                              ? "bg-purple-600 text-white border-purple-500"
                              : "bg-slate-800 text-slate-400 border-slate-700"
                          }`}
                          title="سميك"
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setItems((prev) => prev.filter((i) => i.id !== selectedItem.id));
                        setSelectedItemId(null);
                      }}
                      className="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white transition"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* نافذة الجوال المنبثقة */}
                {showTextInputModal && (
                  <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-2xl">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Type className="w-4 h-4 text-purple-400" />
                          {editingTextItemId ? "تعديل النص" : "إضافة نص جديد"}
                        </span>
                        <button
                          onClick={() => {
                            setShowTextInputModal(false);
                            setEditingTextItemId(null);
                          }}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <input
                        type="text"
                        autoFocus
                        placeholder="اكتب النص هنا..."
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500 text-right"
                      />

                      <div className="flex items-center justify-between pt-1">
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-slate-400">اللون:</span>
                          <div className="flex items-center gap-2">
                            {[
                              { color: "#000000", label: "أسود" },
                              { color: "#1e40af", label: "أزرق" },
                              { color: "#b91c1c", label: "أحمر" },
                              { color: "#ffffff", label: "أبيض" },
                            ].map((c) => (
                              <button
                                key={c.color}
                                type="button"
                                onClick={() => setSelectedColor(c.color)}
                                style={{ backgroundColor: c.color }}
                                className={`w-7 h-7 rounded-full border-2 transition ${
                                  selectedColor === c.color ? "border-purple-400 scale-110 shadow-md" : "border-slate-600"
                                }`}
                                title={c.label}
                              />
                            ))}
                            <input
                              type="color"
                              value={selectedColor}
                              onChange={(e) => setSelectedColor(e.target.value)}
                              className="w-7 h-7 rounded-full cursor-pointer bg-transparent border-0"
                              title="لون مخصص"
                            />
                          </div>
                        </div>

                        <div className="space-y-1 flex flex-col items-center">
                          <span className="text-[11px] font-bold text-slate-400">السمك:</span>
                          <button
                            type="button"
                            onClick={() => setIsBoldText(!isBoldText)}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                              isBoldText
                                ? "bg-purple-600 text-white border-purple-500"
                                : "bg-slate-950 text-slate-400 border-slate-700"
                            }`}
                          >
                            <Bold className="w-3.5 h-3.5" /> سميك
                          </button>
                        </div>
                      </div>

                      <button
                        onClick={handleConfirmTextInsert}
                        disabled={!rawText.trim()}
                        className="w-full bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-bold py-2.5 rounded-xl text-xs transition"
                      >
                        {editingTextItemId ? "حفظ التعديلات" : "إدراج النص على المستند"}
                      </button>
                    </div>
                  </div>
                )}

                {/* لوحة التوقيع */}
                {activeTool === "signature" && (
                  <div className="p-3 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSignatureMode("draw")}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                          signatureMode === "draw"
                            ? "bg-purple-600 text-white border-purple-500"
                            : "bg-slate-950 text-slate-400 border-slate-800"
                        }`}
                      >
                        <PenTool className="w-4 h-4" /> توقيع تفاعلي
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignatureMode("upload")}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                          signatureMode === "upload"
                            ? "bg-purple-600 text-white border-purple-500"
                            : "bg-slate-950 text-slate-400 border-slate-800"
                        }`}
                      >
                        <ImageIcon className="w-4 h-4" /> إرفاق صورة توقيع
                      </button>
                    </div>

                    <div className={signatureMode === "draw" ? "space-y-2" : "hidden"}>
                      <span className="text-xs font-bold text-slate-300">ارسم توقيعك بإصبعك أدناه:</span>
                      <canvas
                        ref={sigCanvasRef}
                        width={350}
                        height={130}
                        onMouseDown={(e) => {
                          const ctx = sigCanvasRef.current?.getContext("2d");
                          if (!ctx) return;
                          setIsDrawing(true);
                          ctx.beginPath();
                          ctx.moveTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
                        }}
                        onMouseMove={(e) => {
                          if (!isDrawing) return;
                          const ctx = sigCanvasRef.current?.getContext("2d");
                          if (!ctx) return;
                          ctx.strokeStyle = "#000000";
                          ctx.lineWidth = 2.5;
                          ctx.lineCap = "round";
                          ctx.lineTo(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
                          ctx.stroke();
                        }}
                        onMouseUp={() => setIsDrawing(false)}
                        onTouchStart={(e) => {
                          const canvas = sigCanvasRef.current;
                          if (!canvas) return;
                          const rect = canvas.getBoundingClientRect();
                          const touch = e.touches[0];
                          const ctx = canvas.getContext("2d");
                          if (!ctx) return;
                          setIsDrawing(true);
                          ctx.beginPath();
                          ctx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
                        }}
                        onTouchMove={(e) => {
                          if (!isDrawing) return;
                          const canvas = sigCanvasRef.current;
                          if (!canvas) return;
                          const rect = canvas.getBoundingClientRect();
                          const touch = e.touches[0];
                          const ctx = canvas.getContext("2d");
                          if (!ctx) return;
                          ctx.strokeStyle = "#000000";
                          ctx.lineWidth = 2.5;
                          ctx.lineCap = "round";
                          ctx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
                          ctx.stroke();
                        }}
                        onTouchEnd={() => setIsDrawing(false)}
                        className="bg-white border border-slate-700 rounded-xl cursor-crosshair w-full max-w-[350px] touch-none"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={saveSignature}
                          className="bg-purple-500 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-bold"
                        >
                          اعتماد وحفظ محلياً
                        </button>
                        <button
                          onClick={() => {
                            const ctx = sigCanvasRef.current?.getContext("2d");
                            ctx?.clearRect(0, 0, 350, 130);
                          }}
                          className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg text-xs"
                        >
                          مسح
                        </button>
                      </div>
                    </div>

                    {signatureMode === "upload" && (
                      <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border border-dashed border-purple-500/50 bg-slate-950/70 text-center cursor-pointer hover:border-purple-400 transition">
                        <UploadCloud className="w-7 h-7 text-purple-400" />
                        <span className="text-sm font-bold text-slate-200">اختر صورة توقيع من جهازك</span>
                        <span className="text-[11px] text-slate-500">PNG أو JPG — ستتم إضافتها للمستند وحفظها محلياً</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSignatureUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                    {renderSavedMarkLibrary("signature")}
                  </div>
                )}

                {isPlacingText && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-purple-500/40 bg-purple-950/40 text-sm">
                    <span className="font-bold text-purple-100">
                      المس أو انقر على المكان المطلوب في المستند لوضع النص
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTextPosition({ x: 0.5, y: 0.5 });
                          setIsPlacingText(false);
                          setShowTextInputModal(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                      >
                        وضع في المنتصف
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPlacingText(false)}
                        className="p-1.5 rounded-lg text-purple-200 hover:bg-purple-900/60"
                        aria-label="إلغاء وضع النص"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* مساحة المستند */}
                <div
                  onClick={() => setSelectedItemId(null)}
                  className={`relative border border-slate-800 rounded-2xl bg-slate-950 flex justify-center items-center p-2 min-h-[450px] overflow-hidden md:max-h-[80vh] ${
                    zoomLevel > 100
                      ? "md:overflow-auto md:justify-start md:items-start"
                      : "md:overflow-hidden"
                  }`}
                >
                  <div
                    ref={previewWrapperRef}
                    onClick={(e) => {
                      if (isPlacingText) handlePlaceText(e.clientX, e.clientY);
                    }}
                    style={{ direction: "ltr" }}
                    className={`relative inline-block select-none shadow-2xl ${
                      zoomLevel === 125
                        ? "md:w-[125%]"
                        : zoomLevel === 150
                          ? "md:w-[150%]"
                          : zoomLevel === 175
                            ? "md:w-[175%]"
                            : zoomLevel === 200
                              ? "md:w-[200%]"
                              : ""
                    }`}
                  >
                    <img
                      src={activePageImage}
                      alt="الصفحة"
                      onLoad={() => {
                        const width = previewWrapperRef.current?.clientWidth || 0;
                        setPreviewWidth(width);
                        setZoomLevel(100);
                      }}
                      className={`block rounded-lg pointer-events-none max-w-full max-h-[75vh] ${
                        zoomLevel > 100 ? "md:w-full md:max-w-none md:max-h-none" : ""
                      }`}
                    />

                    {items.map((item) => {
                      const isSelected = selectedItemId === item.id;
                      return (
                        <div
                          key={item.id}
                          style={{
                            left: `${item.percentX * 100}%`,
                            top: `${item.percentY * 100}%`,
                            position: "absolute",
                            touchAction: "none",
                          }}
                          className={`cursor-move select-none transition-all ${
                            item.type === "text"
                              ? isSelected
                                ? "outline outline-1 outline-purple-300 rounded"
                                : "outline outline-1 outline-dashed outline-slate-400/70 rounded"
                              : isSelected
                                ? "outline outline-1 outline-purple-400/80 rounded"
                                : ""
                          }`}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            handleStartMove(e.clientX, e.clientY, item.id, item.percentX, item.percentY);
                          }}
                          onTouchStart={(e) => {
                            e.stopPropagation();
                            if (e.touches.length > 0) {
                              handleStartMove(
                                e.touches[0].clientX,
                                e.touches[0].clientY,
                                item.id,
                                item.percentX,
                                item.percentY
                              );
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isPlacingText) handlePlaceText(e.clientX, e.clientY);
                          }}
                        >
                          {item.type === "text" ? (
                            <span
                              style={{
                                fontSize: `${item.sizePx * displayScale}px`,
                                color: item.color || "#000000",
                                fontWeight: item.isBold ? 900 : 400,
                                fontFamily: "Arial, Helvetica, sans-serif",
                                lineHeight: 1.1,
                              }}
                              dir="auto"
                              className="whitespace-nowrap block leading-tight drop-shadow-sm select-none"
                            >
                              {item.content}
                            </span>
                          ) : (
                            <img
                              src={item.content}
                              alt="عنصر"
                              style={{ width: `${item.sizePx * displayScale}px` }}
                              className="pointer-events-none block"
                            />
                          )}

                          {isSelected && (
                            <div
                              className="absolute -bottom-2 -left-2 w-5 h-5 bg-purple-500 hover:bg-white rounded-full border-2 border-slate-900 cursor-ew-resize shadow-md flex items-center justify-center touch-none"
                              title="اسحب لتكبير/تصغير الحجم"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                handleStartResize(e.clientX, item.id, item.sizePx, item.type);
                              }}
                              onTouchStart={(e) => {
                                e.stopPropagation();
                                if (e.touches.length > 0) {
                                  handleStartResize(e.touches[0].clientX, item.id, item.sizePx, item.type);
                                }
                              }}
                            >
                              <span className="w-1.5 h-1.5 bg-white rounded-full pointer-events-none" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* 🌟 محتوى السيو الشامل ودليل الاستخدام والأسئلة الشائعة أسفل الأداة 🌟 */}
        <section className="space-y-8 pt-8 border-t border-slate-900 text-xs sm:text-sm leading-relaxed text-slate-300">
          <div className="space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-400" /> كيفية تعديل وتوقيع مستندات PDF أونلاين
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-4 space-y-2">
                <span className="text-xs font-black px-2 py-0.5 rounded bg-purple-500/20 text-purple-400">1. رفع الملف</span>
                <h3 className="font-bold text-white text-xs sm:text-sm">اختر مستندك</h3>
                <p className="text-slate-400 text-xs">ارفع ملف PDF أو صورة شهادة، وحدد الصفحة المراد تعديلها إن كان متعدد الصفحات.</p>
              </div>
              <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-4 space-y-2">
                <span className="text-xs font-black px-2 py-0.5 rounded bg-purple-500/20 text-purple-400">2. إضافة التعديلات</span>
                <h3 className="font-bold text-white text-xs sm:text-sm">نصوص، تواقيع وأختام</h3>
                <p className="text-slate-400 text-xs">اكتب النصوص بالألوان، ارسم توقيعك باللمس، أو أضف صورة الختم مع إمكانية التحريك والتكبير بسهولة.</p>
              </div>
              <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-4 space-y-2">
                <span className="text-xs font-black px-2 py-0.5 rounded bg-purple-500/20 text-purple-400">3. الحفظ الفوري</span>
                <h3 className="font-bold text-white text-xs sm:text-sm">تحميل النسخة الجديدة</h3>
                <p className="text-slate-400 text-xs">اضغط على حفظ الملف لتحصل فوراً على نسختك الجديدة الموقعة بدقة عالية ودون أي علامات مائية.</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-950/50 border border-slate-900 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white">لماذا تختار محرر وتوقيع PDF من apdf.app؟</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-white">معالجة محلية داخل المتصفح</h4>
                  <p className="text-slate-400">تُنفذ تعديلات هذه الأداة في متصفحك ولا تتطلب رفع المستند إلى خادم لمعالجة التغييرات.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Zap className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-white">مصمم ليعمل بسلاسة على الجوال</h4>
                  <p className="text-slate-400">واجهة لمس متطورة تدعم الرسم بالإصبع والتحريك والتكبير بسهولة تامة من أي هاتف ذكي أو كمبيوتر.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-purple-400" /> أسئلة شائعة حول تحرير وتوقيع المستندات
            </h2>
            <div className="space-y-2">
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-900 space-y-1">
                <h3 className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> هل يمكنني تعديل صفحة واحدة داخل ملف كبير؟
                </h3>
                <p className="text-slate-400 text-xs pr-5">نعم، يمكنك اختيار وضع المستند المتعدد، واختيار الصفحة المطلوبة وتعديلها، وسيقوم الموقع باستبدالها تلقائياً داخل الملف الكامل.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-900 space-y-1">
                <h3 className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> هل التعديل يضع أي علامة مائية على ملفاتي؟
                </h3>
                <p className="text-slate-400 text-xs pr-5">لا تضيف الأداة علامة مائية تلقائية. قد تتغير طريقة عرض بعض العناصر وفق الخطوط والمحتوى الموجود في PDF.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-900 space-y-1">
                <h3 className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> هل أحتاج لتحميل برامج إضافية لتوقيع الأوراق؟
                </h3>
                <p className="text-slate-400 text-xs pr-5">لا تحتاج لأي تطبيق أو اشتراك، المحرر يعمل بالكامل عبر المتصفح على آيفون، أندرويد، والكمبيوتر المكتبي.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-6 bg-slate-950/70 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} apdf.app - جميع الحقوق محفوظة.
      </footer>
    </div>
  );
}