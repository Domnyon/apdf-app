"use client";

import React, { useEffect, useRef, useState } from "react";

type TabMode = "text" | "image";

interface ColoredToken {
  text: string;
  color: string;
}

const PRESET_COLORS = [
  "#ffffff",
  "#facc15",
  "#38bdf8",
  "#4ade80",
  "#fb7185",
  "#c084fc",
];

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.substring(0, 2), 16) || 255,
    g: parseInt(clean.substring(2, 4), 16) || 255,
    b: parseInt(clean.substring(4, 6), 16) || 255,
  };
}

function parseColoredLine(line: string, defaultColor: string): ColoredToken[] {
  // يدعم الصيغة [#rrggbb] قبل الكلمة أو العبارة، مع الإبقاء على المسافات
  const regex = /(\[#[0-9a-fA-F]{6}\])/g;
  const parts = line.split(regex).filter(Boolean);

  let activeColor = defaultColor;
  const tokens: ColoredToken[] = [];

  for (const part of parts) {
    const match = part.match(/^\[#([0-9a-fA-F]{6})\]$/);
    if (match) {
      activeColor = `#${match[1]}`;
    } else if (part.length > 0) {
      tokens.push({ text: part, color: activeColor });
    }
  }

  return tokens.length > 0 ? tokens : [{ text: line, color: defaultColor }];
}

export default function StickerPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [tab, setTab] = useState<TabMode>("text");

  // إعدادات الملصق النصي متعدد الألوان
  const [text, setText] = useState<string>("[#facc15] صباح [#ffffff] الخير\n[#38bdf8] يا صديقي");
  const [defaultFillColor, setDefaultFillColor] = useState<string>("#ffffff");
  const [activeInsertColor, setActiveInsertColor] = useState<string>("#facc15");
  const [strokeColor, setStrokeColor] = useState<string>("#000000");
  const [fontSize, setFontSize] = useState<number>(76);
  const [strokeWidth, setStrokeWidth] = useState<number>(10);

  // إعدادات إزالة خلفية الصورة
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [bgColor, setBgColor] = useState<string>("#ffffff");
  const [tolerance, setTolerance] = useState<number>(35);

  const insertColorTagAtCursor = (colorHex: string) => {
    const tag = `[${colorHex}] `;
    setActiveInsertColor(colorHex);
    setText((prev) => (prev ? `${prev.trimEnd()} ${tag}` : tag));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (tab === "text") {
      if (!text.trim()) return;

      ctx.font = `bold ${fontSize}px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;

      const rawLines = text.split("\n");
      const lineHeight = fontSize * 1.28;
      const startY = canvas.height / 2 - ((rawLines.length - 1) * lineHeight) / 2;

      rawLines.forEach((rawLine, lineIdx) => {
        const y = startY + lineIdx * lineHeight;
        const tokens = parseColoredLine(rawLine, defaultFillColor);

        // حساب عرض السطر كاملاً لتوسيطه بدقة
        const totalWidth = tokens.reduce((sum, t) => sum + ctx.measureText(t.text).width, 0);
        let currentX = canvas.width / 2 - totalWidth / 2;

        // رسم الحدود أولاً لكل الأجزاء حتى لا تتداخل الحدود فوق الحروف المجاورة
        if (strokeWidth > 0) {
          let strokeX = currentX;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidth;
          for (const token of tokens) {
            ctx.strokeText(token.text, strokeX, y);
            strokeX += ctx.measureText(token.text).width;
          }
        }

        // رسم تعبئة كل جزء بلونه الخاص
        for (const token of tokens) {
          ctx.fillStyle = token.color;
          ctx.fillText(token.text, currentX, y);
          currentX += ctx.measureText(token.text).width;
        }
      });
      return;
    }

    if (tab === "image" && imageSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = (canvas.width - drawW) / 2;
        const offsetY = (canvas.height - drawH) / 2;

        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        const target = hexToRgb(bgColor);

        for (let i = 0; i < data.length; i += 4) {
          const dr = data[i] - target.r;
          const dg = data[i + 1] - target.g;
          const db = data[i + 2] - target.b;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist <= tolerance) {
            data[i + 3] = 0;
          }
        }

        ctx.putImageData(imgData, 0, 0);
      };
      img.src = imageSrc;
    }
  }, [
    tab,
    text,
    defaultFillColor,
    strokeColor,
    fontSize,
    strokeWidth,
    imageSrc,
    bgColor,
    tolerance,
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = (format: "webp" | "png") => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `apdf-sticker.${format}`;
    link.href = canvas.toDataURL(`image/${format}`, 0.95);
    link.click();
  };

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 flex justify-center items-start"
    >
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-xl">
        <h1 className="text-xl font-bold text-center mb-1">صانع ملصقات واتساب بدون خلفية</h1>
        <p className="text-xs text-slate-400 text-center mb-5">
          تحكم بألوان كل كلمة أو سطر داخل الجملة وصدّر الملصق 512×512 شفافاً
        </p>

        {/* التبويبات */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          <button
            type="button"
            onClick={() => setTab("text")}
            className={`py-2.5 px-3 rounded-xl text-sm font-semibold transition ${
              tab === "text"
                ? "bg-emerald-500 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            نص إلى ملصق
          </button>
          <button
            type="button"
            onClick={() => setTab("image")}
            className={`py-2.5 px-3 rounded-xl text-sm font-semibold transition ${
              tab === "image"
                ? "bg-emerald-500 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            إزالة خلفية صورة
          </button>
        </div>

        {/* المعاينة الشفافة */}
        <div className="flex justify-center mb-5">
          <canvas
            ref={canvasRef}
            width={512}
            height={512}
            className="w-full max-w-[300px] aspect-square rounded-xl border border-dashed border-slate-700"
            style={{
              backgroundImage:
                "linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)",
              backgroundSize: "20px 20px",
              backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
            }}
          />
        </div>

        {/* لوحة النص */}
        {tab === "text" ? (
          <div className="space-y-3.5">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="مثال: [#facc15] صباح [#38bdf8] الخير"
              rows={3}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-sm text-white focus:outline-none focus:border-emerald-500"
            />

            {/* أزرار سريعة لإدراج لون للكلمة التالية */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>إدراج لون للكلمة أو الجزء التالي:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span>لون مخصص:</span>
                  <input
                    type="color"
                    value={activeInsertColor}
                    onChange={(e) => insertColorTagAtCursor(e.target.value)}
                    className="h-6 w-7 cursor-pointer rounded bg-transparent"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => insertColorTagAtCursor(hex)}
                    style={{ backgroundColor: hex }}
                    aria-label={`إدراج اللون ${hex}`}
                    className="h-7 w-7 rounded-full border border-slate-600 transition hover:scale-105 cursor-pointer"
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 text-sm">
              <label className="flex items-center gap-2">
                <span>اللون الافتراضي:</span>
                <input
                  type="color"
                  value={defaultFillColor}
                  onChange={(e) => setDefaultFillColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded bg-transparent"
                />
              </label>

              <label className="flex items-center gap-2">
                <span>لون الحد:</span>
                <input
                  type="color"
                  value={strokeColor}
                  onChange={(e) => setStrokeColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded bg-transparent"
                />
              </label>
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>حجم الخط</span>
                <span>{fontSize}</span>
              </div>
              <input
                type="range"
                min={32}
                max={140}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>سُمك الحد</span>
                <span>{strokeWidth}</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>
        ) : (
          /* لوحة إزالة الخلفية */
          <div className="space-y-3.5">
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:text-white"
            />

            <div className="flex items-center justify-between text-sm">
              <span>لون الخلفية المراد إزالته:</span>
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded bg-transparent"
              />
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>حساسية الإزالة</span>
                <span>{tolerance}</span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>
        )}

        {/* أزرار التصدير */}
        <div className="grid grid-cols-2 gap-2.5 mt-6">
          <button
            type="button"
            onClick={() => handleDownload("webp")}
            className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold transition cursor-pointer"
          >
            تحميل WebP (واتساب)
          </button>
          <button
            type="button"
            onClick={() => handleDownload("png")}
            className="py-2.5 px-4 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm font-bold transition cursor-pointer"
          >
            تحميل PNG شفاف
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-400 leading-relaxed bg-slate-950/60 p-3 rounded-xl">
          اكتب الكود اللوني مثل <span dir="ltr">[#facc15]</span> قبل أي كلمة لتلوينها، أو اضغط دوائر الألوان لإدراجه تلقائياً؛ ثم حمّل الملف وأرسله في واتساب عبر <strong>الملصقات ← إنشاء</strong>.
        </p>
      </div>
    </main>
  );
}
