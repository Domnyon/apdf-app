"use client";

import React, { useEffect, useRef, useState } from "react";

type TabMode = "text" | "image";
type StickerShape = "none" | "pill" | "box" | "circle";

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

const EMOJI_CATEGORIES: Record<string, string[]> = {
  "قلوب": ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "🩷", "🩵", "🩶"],
  "نجوم وتفاعل": ["✨", "⭐", "🌟", "🔥", "💯", "🎉", "🎊", "👏", "🙌", "🤝", "👍", "🙏"],
  "طبيعة وورود": ["🌸", "🌹", "🌺", "🌻", "🌷", "🌿", "🍀", "🌙", "☀️", "🌈", "☕", "🍵"],
  "رموز وإشارات": ["✅", "✔️", "❗", "❓", "💬", "📌", "🎯", "🏆", "👑", "🎁", "💌", "🔔"],
};

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.substring(0, 2), 16) || 255,
    g: parseInt(clean.substring(2, 4), 16) || 255,
    b: parseInt(clean.substring(4, 6), 16) || 255,
  };
}

function parseColoredLine(line: string, defaultColor: string): ColoredToken[] {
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

  const [text, setText] = useState<string>("اسعد الله صباحكم ❤️");
  const [defaultFillColor, setDefaultFillColor] = useState<string>("#ffffff");
  const [activeInsertColor, setActiveInsertColor] = useState<string>("#facc15");
  const [strokeColor, setStrokeColor] = useState<string>("#000000");
  const [fontSize, setFontSize] = useState<number>(64);
  const [strokeWidth, setStrokeWidth] = useState<number>(8);
  const [autoFit, setAutoFit] = useState<boolean>(true);

  const [shape, setShape] = useState<StickerShape>("none");
  const [shapeColor, setShapeColor] = useState<string>("#1e293b");
  const [emojiCategory, setEmojiCategory] = useState<string>("قلوب");

  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [bgColor, setBgColor] = useState<string>("#ffffff");
  const [tolerance, setTolerance] = useState<number>(35);

  const insertColorTagAtCursor = (colorHex: string) => {
    const tag = `[${colorHex}] `;
    setActiveInsertColor(colorHex);
    setText((prev) => (prev ? `${prev.trimEnd()} ${tag}` : tag));
  };

  const appendEmoji = (emoji: string) => {
    setText((prev) => (prev ? `${prev} ${emoji}` : emoji));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (tab === "text") {
      if (shape === "pill") {
        ctx.save();
        ctx.fillStyle = shapeColor;
        ctx.beginPath();
        ctx.roundRect(28, 156, 456, 200, 100);
        ctx.fill();
        ctx.restore();
      } else if (shape === "box") {
        ctx.save();
        ctx.fillStyle = shapeColor;
        ctx.beginPath();
        ctx.roundRect(28, 84, 456, 344, 48);
        ctx.fill();
        ctx.restore();
      } else if (shape === "circle") {
        ctx.save();
        ctx.fillStyle = shapeColor;
        ctx.beginPath();
        ctx.arc(256, 256, 215, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (!text.trim()) return;

      const rawLines = text.split("\n");
      const maxAllowedWidth = 456;

      // حساب حجم الخط المناسب تلقائياً لعدم خروج النص من الإطار
      let computedFontSize = fontSize;
      if (autoFit) {
        while (computedFontSize > 22) {
          ctx.font = `bold ${computedFontSize}px system-ui, -apple-system, "Segoe UI", Tahoma, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
          const widestLine = Math.max(
            ...rawLines.map((rawLine) => {
              const tokens = parseColoredLine(rawLine, defaultFillColor);
              const plainLine = tokens.map((t) => t.text).join("");
              return ctx.measureText(plainLine).width;
            })
          );
          if (widestLine <= maxAllowedWidth) break;
          computedFontSize -= 2;
        }
      }

      ctx.save();
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.font = `bold ${computedFontSize}px system-ui, -apple-system, "Segoe UI", Tahoma, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;

      const lineHeight = computedFontSize * 1.3;
      const startY = canvas.height / 2 - ((rawLines.length - 1) * lineHeight) / 2;

      rawLines.forEach((rawLine, lineIdx) => {
        const y = startY + lineIdx * lineHeight;
        const tokens = parseColoredLine(rawLine, defaultFillColor);
        const hasMultipleColors = tokens.length > 1;

        if (!hasMultipleColors) {
          const lineText = tokens.map((t) => t.text).join("");
          if (strokeWidth > 0) {
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = strokeWidth;
            ctx.strokeText(lineText, canvas.width / 2, y);
          }
          ctx.fillStyle = tokens[0]?.color || defaultFillColor;
          ctx.fillText(lineText, canvas.width / 2, y);
        } else {
          // في حال وجود ألوان متعددة داخل نفس السطر، نرسم السطر كاملاً أولاً لضمان ترابط الحروف العربية
          const fullLine = tokens.map((t) => t.text).join("");
          if (strokeWidth > 0) {
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = strokeWidth;
            ctx.strokeText(fullLine, canvas.width / 2, y);
          }
          ctx.fillStyle = tokens[0]?.color || defaultFillColor;
          ctx.fillText(fullLine, canvas.width / 2, y);
        }
      });

      ctx.restore();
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
    autoFit,
    shape,
    shapeColor,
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
          نص عربي سليم داخل إطار 512×512 مع ضبط تلقائي لعدم خروج الكلمات
        </p>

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
            نص ورموز إلى ملصق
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

        {tab === "text" ? (
          <div className="space-y-4">
            <textarea
              dir="rtl"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="اكتب رسالتك هنا..."
              rows={2}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-sm text-white text-right focus:outline-none focus:border-emerald-500"
            />

            <label className="flex items-center justify-between text-xs text-slate-300 bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-800 cursor-pointer">
              <span>ضبط حجم الخط تلقائياً ليبقى داخل الإطار</span>
              <input
                type="checkbox"
                checked={autoFit}
                onChange={(e) => setAutoFit(e.target.checked)}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>إدراج لون للكلمة التالية:</span>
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

              <div className="flex items-center justify-between gap-4 text-sm pt-1">
                <label className="flex items-center gap-2">
                  <span>لون النص:</span>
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
            </div>

            <div className="space-y-2.5 rounded-xl bg-slate-950/60 border border-slate-800 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">أشكال ورموز الواتساب:</span>
                {shape !== "none" && (
                  <label className="flex items-center gap-1.5 text-slate-400">
                    <span>لون الشكل:</span>
                    <input
                      type="color"
                      value={shapeColor}
                      onChange={(e) => setShapeColor(e.target.value)}
                      className="h-6 w-7 cursor-pointer rounded bg-transparent"
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "none", label: "بدون شكل" },
                    { id: "pill", label: "شارة عريضة" },
                    { id: "box", label: "إطار ناعم" },
                    { id: "circle", label: "دائرة" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setShape(item.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                      shape === item.id
                        ? "bg-emerald-500 text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pt-1 pb-1">
                {Object.keys(EMOJI_CATEGORIES).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setEmojiCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition cursor-pointer ${
                      emojiCategory === cat
                        ? "bg-slate-700 text-white font-semibold"
                        : "bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-6 gap-1.5 pt-0.5">
                {EMOJI_CATEGORIES[emojiCategory].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => appendEmoji(emoji)}
                    className="h-9 rounded-lg bg-slate-900 hover:bg-slate-800 flex items-center justify-center text-lg transition cursor-pointer"
                    title={`إضافة ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span>حجم الخط والرموز</span>
                <span>{fontSize}</span>
              </div>
              <input
                type="range"
                min={28}
                max={120}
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
                max={20}
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>
        ) : (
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
          تم تفعيل الضبط التلقائي للعرض والاتجاه العربي (`RTL`) حتى لا تُقص الكلمات الطويلة خارج الإطار.
        </p>
      </div>
    </main>
  );
}
