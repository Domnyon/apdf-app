"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";

type OfficeKind = "presentation" | "spreadsheet";
type QualityLevel = "standard" | "print";
type PaperSize = "a4" | "a3" | "letter";
type Orientation = "portrait" | "landscape";

interface OfficeToolConfig {
  kind: OfficeKind;
  title: string;
  shortTitle: string;
  description: string;
  acceptedExtensions: string[];
}

interface PreviewPage {
  number: number;
  image: string;
}

interface PdfJsViewport {
  width: number;
  height: number;
}

interface PdfJsPage {
  getViewport(options: { scale: number }): PdfJsViewport;
  render(options: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfJsViewport;
  }): { promise: Promise<void> };
}

interface PdfJsDocument {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfJsPage>;
}

interface PdfJsLibrary {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(options: { data: ArrayBuffer }): { promise: Promise<PdfJsDocument> };
}

const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MAX_CSV_BYTES = 20 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const PAPER_DIMENSIONS: Record<PaperSize, [number, number]> = {
  a4: [595.28, 841.89],
  a3: [841.89, 1190.55],
  letter: [612, 792],
};
const PAPER_XML_IDS: Record<PaperSize, string> = { a4: "9", a3: "8", letter: "1" };

let pdfJsLoadPromise: Promise<PdfJsLibrary> | null = null;

function getOfficeMimeType(fileName: string): string {
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension === "ppt") return "application/vnd.ms-powerpoint";
  if (extension === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (extension === "xls") return "application/vnd.ms-excel";
  if (extension === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return "";
}

function getErrorMessage(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return null;
}

async function loadPdfJs(): Promise<PdfJsLibrary> {
  if (typeof window === "undefined") throw new Error("المعاينة متاحة في المتصفح فقط.");
  const existing = Reflect.get(window, "pdfjsLib");
  if (
    typeof existing === "object" &&
    existing !== null &&
    typeof Reflect.get(existing, "getDocument") === "function"
  ) {
    return existing as PdfJsLibrary;
  }

  if (!pdfJsLoadPromise) {
    pdfJsLoadPromise = new Promise<PdfJsLibrary>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        const library = Reflect.get(window, "pdfjsLib");
        if (
          typeof library !== "object" ||
          library === null ||
          typeof Reflect.get(library, "getDocument") !== "function"
        ) {
          pdfJsLoadPromise = null;
          reject(new Error("تعذر تحميل مكتبة معاينة PDF."));
          return;
        }
        const pdfJsLibrary = library as PdfJsLibrary;
        pdfJsLibrary.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(pdfJsLibrary);
      };
      script.onerror = () => {
        pdfJsLoadPromise = null;
        reject(new Error("تعذر تحميل مكتبة معاينة PDF من CDN."));
      };
      document.head.appendChild(script);
    });
  }
  return pdfJsLoadPromise;
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function renderPdfPages(pdfBytes: Uint8Array): Promise<PreviewPage[]> {
  const pdfJs = await loadPdfJs();
  const documentProxy = await pdfJs.getDocument({ data: asArrayBuffer(pdfBytes) }).promise;
  const pages: PreviewPage[] = [];

  for (let pageNumber = 1; pageNumber <= documentProxy.numPages; pageNumber += 1) {
    const page = await documentProxy.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(1.25, 220 / baseViewport.width) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("تعذر إنشاء معاينة الصفحة.");
    await page.render({ canvasContext: context, viewport }).promise;
    pages.push({ number: pageNumber, image: canvas.toDataURL("image/jpeg", 0.78) });
    canvas.width = 0;
    canvas.height = 0;
  }
  return pages;
}

async function createAdobePdf(file: File): Promise<Uint8Array> {
  const initResponse = await fetch("/api/office-to-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "init", fileName: file.name, fileSize: file.size }),
    cache: "no-store",
  });
  const initBody: unknown = await initResponse.json().catch(() => null);
  if (!initResponse.ok || typeof initBody !== "object" || initBody === null) {
    throw new Error(getErrorMessage(initBody) ?? "تعذر بدء رفع الملف إلى خدمة التحويل.");
  }

  const assetId = Reflect.get(initBody, "assetId");
  const uploadUrl = Reflect.get(initBody, "uploadUrl");
  const mediaType = Reflect.get(initBody, "mediaType");
  if (
    typeof assetId !== "string" ||
    typeof uploadUrl !== "string" ||
    typeof mediaType !== "string"
  ) {
    throw new Error("لم تُرجع خدمة التحويل رابط رفع صالحاً.");
  }

  try {
    const uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": mediaType },
      body: file,
      cache: "no-store",
    });
    if (!uploadResponse.ok) throw new Error("تعذر رفع الملف إلى خدمة التحويل المؤقتة.");

    const conversionResponse = await fetch("/api/office-to-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert", assetId }),
      cache: "no-store",
    });
    if (!conversionResponse.ok) {
      const body: unknown = await conversionResponse.json().catch(() => null);
      throw new Error(getErrorMessage(body) ?? "تعذر تحويل الملف إلى PDF.");
    }
    const pdfBytes = new Uint8Array(await conversionResponse.arrayBuffer());
    if (pdfBytes.length < 5 || new TextDecoder().decode(pdfBytes.slice(0, 5)) !== "%PDF-") {
      throw new Error("استجابة التحويل ليست ملف PDF صالحاً.");
    }
    return pdfBytes;
  } catch (error) {
    void fetch("/api/office-to-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", assetId }),
      cache: "no-store",
    }).catch(() => undefined);
    throw error;
  }
}

async function getXlsxSheetNames(file: File): Promise<string[]> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", bookProps: true });
  if (workbook.SheetNames.length === 0) throw new Error("لم يتم العثور على أوراق عمل في الملف.");
  return workbook.SheetNames;
}

function ensureChild(parent: Element, localName: string, namespace: string): Element {
  const existing = Array.from(parent.children).find((child) => child.localName === localName);
  if (existing) return existing;
  const child = parent.ownerDocument.createElementNS(namespace, localName);
  parent.appendChild(child);
  return child;
}

function insertBeforeLocalName(parent: Element, child: Element, names: string[]) {
  const next = Array.from(parent.children).find((element) => names.includes(element.localName));
  if (next) parent.insertBefore(child, next);
  else parent.appendChild(child);
}

async function prepareXlsx(
  file: File,
  settings: { selectedSheet: string; orientation: Orientation; paper: PaperSize; fitColumns: boolean; showGridlines: boolean },
): Promise<File> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const workbookFile = zip.file("xl/workbook.xml");
  const relationshipsFile = zip.file("xl/_rels/workbook.xml.rels");
  if (!workbookFile || !relationshipsFile) throw new Error("ملف XLSX غير مكتمل.");

  const parser = new DOMParser();
  const workbook = parser.parseFromString(await workbookFile.async("text"), "application/xml");
  const relationships = parser.parseFromString(await relationshipsFile.async("text"), "application/xml");
  if (
    workbook.getElementsByTagName("parsererror").length > 0 ||
    relationships.getElementsByTagName("parsererror").length > 0
  ) {
    throw new Error("تعذر قراءة إعدادات ملف XLSX.");
  }

  const sheets = Array.from(workbook.getElementsByTagNameNS("*", "sheet"));
  if (sheets.length === 0) throw new Error("لم يتم العثور على أوراق عمل في الملف.");
  const selectedSheet = settings.selectedSheet;
  if (selectedSheet && !sheets.some((sheet) => sheet.getAttribute("name") === selectedSheet)) {
    throw new Error("ورقة العمل المحددة غير موجودة في الملف.");
  }
  const relationshipNodes = Array.from(relationships.getElementsByTagNameNS("*", "Relationship"));
  const relationIdAttribute = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const selectedIndex = selectedSheet
    ? sheets.findIndex((sheet) => sheet.getAttribute("name") === selectedSheet)
    : 0;
  if (selectedSheet) {
    const workbookView = workbook.getElementsByTagNameNS("*", "workbookView")[0];
    workbookView?.setAttribute("activeTab", String(selectedIndex));
  }

  sheets.forEach((sheet, index) => {
    if (selectedSheet) {
      if (index === selectedIndex) sheet.removeAttribute("state");
      else sheet.setAttribute("state", "hidden");
    }

    const relationshipId = sheet.getAttributeNS(relationIdAttribute, "id");
    const relationship = relationshipNodes.find((item) => item.getAttribute("Id") === relationshipId);
    const target = relationship?.getAttribute("Target");
    if (!target) return;
    const sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
    const worksheetFile = zip.file(sheetPath);
    if (!worksheetFile) return;

    const updateWorksheet = async () => {
      const worksheet = parser.parseFromString(await worksheetFile.async("text"), "application/xml");
      if (worksheet.getElementsByTagName("parsererror").length > 0) {
        throw new Error("تعذر تعديل إعدادات ورقة العمل.");
      }
      const root = worksheet.documentElement;
      const namespace = root.namespaceURI ?? "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

      let sheetProperties = worksheet.getElementsByTagNameNS("*", "sheetPr")[0];
      if (!sheetProperties) {
        sheetProperties = worksheet.createElementNS(namespace, "sheetPr");
        insertBeforeLocalName(root, sheetProperties, ["dimension", "sheetViews", "sheetFormatPr", "cols", "sheetData"]);
      }
      const pageSetupProperties = ensureChild(sheetProperties, "pageSetUpPr", namespace);
      pageSetupProperties.setAttribute("fitToPage", settings.fitColumns ? "1" : "0");

      const sheetViews = worksheet.getElementsByTagNameNS("*", "sheetView");
      Array.from(sheetViews).forEach((view) => {
        view.setAttribute("showGridLines", settings.showGridlines ? "1" : "0");
      });

      let printOptions = worksheet.getElementsByTagNameNS("*", "printOptions")[0];
      if (!printOptions) {
        printOptions = worksheet.createElementNS(namespace, "printOptions");
        insertBeforeLocalName(root, printOptions, ["pageMargins", "pageSetup", "headerFooter", "rowBreaks", "colBreaks"]);
      }
      printOptions.setAttribute("gridLines", settings.showGridlines ? "1" : "0");

      let pageMargins = worksheet.getElementsByTagNameNS("*", "pageMargins")[0];
      if (!pageMargins) {
        pageMargins = worksheet.createElementNS(namespace, "pageMargins");
        pageMargins.setAttribute("left", "0.25");
        pageMargins.setAttribute("right", "0.25");
        pageMargins.setAttribute("top", "0.5");
        pageMargins.setAttribute("bottom", "0.5");
        pageMargins.setAttribute("header", "0.2");
        pageMargins.setAttribute("footer", "0.2");
        insertBeforeLocalName(root, pageMargins, ["pageSetup", "headerFooter", "rowBreaks", "colBreaks"]);
      }

      let pageSetup = worksheet.getElementsByTagNameNS("*", "pageSetup")[0];
      if (!pageSetup) {
        pageSetup = worksheet.createElementNS(namespace, "pageSetup");
        insertBeforeLocalName(root, pageSetup, ["headerFooter", "rowBreaks", "colBreaks", "customProperties", "drawing"]);
      }
      pageSetup.setAttribute("orientation", settings.orientation);
      pageSetup.setAttribute("paperSize", PAPER_XML_IDS[settings.paper]);
      if (settings.fitColumns) {
        pageSetup.removeAttribute("scale");
        pageSetup.setAttribute("fitToWidth", "1");
        pageSetup.setAttribute("fitToHeight", "0");
      }

      let headerFooter = worksheet.getElementsByTagNameNS("*", "headerFooter")[0];
      if (!headerFooter) {
        headerFooter = worksheet.createElementNS(namespace, "headerFooter");
        insertBeforeLocalName(root, headerFooter, ["rowBreaks", "colBreaks", "customProperties", "drawing"]);
      }
      let oddFooter = worksheet.getElementsByTagNameNS("*", "oddFooter")[0];
      if (!oddFooter) {
        oddFooter = worksheet.createElementNS(namespace, "oddFooter");
        headerFooter.appendChild(oddFooter);
      }
      oddFooter.textContent = "&C&P / &N";
      zip.file(sheetPath, new XMLSerializer().serializeToString(worksheet));
    };

    (sheet as Element & { updatePromise?: Promise<void> }).updatePromise = updateWorksheet();
  });

  await Promise.all(sheets.map((sheet) => (sheet as Element & { updatePromise?: Promise<void> }).updatePromise));
  zip.file("xl/workbook.xml", new XMLSerializer().serializeToString(workbook));
  const result = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  return new File([result], file.name, { type: getOfficeMimeType(file.name) });
}

function parseCsv(text: string): string[][] {
  const workbook = XLSX.read(text, { type: "string", raw: false, cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new Error("ملف CSV فارغ.");
  const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  if (rows.length === 0) throw new Error("ملف CSV فارغ.");
  if (rows.length > MAX_CSV_ROWS) throw new Error(`يدعم التحويل المحلي حتى ${MAX_CSV_ROWS} صف في ملف CSV.`);
  const columnCount = Math.max(...rows.map((entry) => entry.length));
  if (columnCount > 60) throw new Error("يدعم التحويل المحلي حتى 60 عموداً في ملف CSV.");
  return rows.map((entry) => [...entry, ...Array(Math.max(0, columnCount - entry.length)).fill("")]);
}

async function createCsvPdf(
  rows: string[][],
  settings: { orientation: Orientation; paper: PaperSize; fitColumns: boolean; showGridlines: boolean; showPageNumbers: boolean },
): Promise<Uint8Array> {
  const pdf = new jsPDF({ orientation: settings.orientation, unit: "pt", format: settings.paper, compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const headers = rows[0];
  const dataRows = rows.slice(1);
  const margin = 28;
  const footerHeight = settings.showPageNumbers ? 24 : 0;
  const canvasScale = 2;
  const fontSize = headers.length > 12 ? 7 : headers.length > 7 ? 8.5 : 10;
  const lineHeight = fontSize * 1.4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(pageWidth * canvasScale);
  canvas.height = Math.ceil(pageHeight * canvasScale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("تعذر إنشاء صفحات ملف CSV.");
  context.scale(canvasScale, canvasScale);
  context.font = `${fontSize}px Tahoma, Arial, sans-serif`;
  context.textBaseline = "top";

  const availableWidth = pageWidth - margin * 2;
  const cellPadding = 5;
  const columnWidths = headers.map((header, index) => {
    if (settings.fitColumns) return availableWidth / headers.length;
    const sampleWidth = Math.max(
      context.measureText(header).width,
      ...dataRows.slice(0, 100).map((row) => context.measureText(row[index] ?? "").width),
    );
    return Math.max(48, sampleWidth + cellPadding * 2);
  });
  const totalColumnWidth = columnWidths.reduce((total, width) => total + width, 0);
  if (totalColumnWidth > availableWidth) {
    const fitScale = availableWidth / totalColumnWidth;
    columnWidths.forEach((width, index) => { columnWidths[index] = width * fitScale; });
  }

  const wrapText = (value: string, width: number): string[] => {
    const lines: string[] = [];
    const paragraphs = value.replace(/\r/g, "").split("\n");
    for (const paragraph of paragraphs) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push("");
        continue;
      }
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (context.measureText(candidate).width <= width) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        let fragment = "";
        for (const character of Array.from(word)) {
          const next = fragment + character;
          if (fragment && context.measureText(next).width > width) {
            lines.push(fragment);
            fragment = character;
          } else {
            fragment = next;
          }
        }
        line = fragment;
      }
      if (line) lines.push(line);
    }
    return lines.length > 0 ? lines : [""];
  };

  const headerLines = headers.map((header, index) => wrapText(header, columnWidths[index] - cellPadding * 2));
  const headerHeight = Math.max(...headerLines.map((lines) => lines.length)) * lineHeight + cellPadding * 2;
  const rowLayouts = dataRows.map((values) => {
    const cells = values.map((value, index) => wrapText(value, columnWidths[index] - cellPadding * 2));
    const height = Math.max(...cells.map((lines) => lines.length)) * lineHeight + cellPadding * 2;
    return { values, cells, height };
  });

  const pageGroups: typeof rowLayouts[] = [];
  let currentGroup: typeof rowLayouts = [];
  let usedHeight = margin + headerHeight;
  const bottomLimit = pageHeight - margin - footerHeight;
  for (const row of rowLayouts) {
    if (currentGroup.length > 0 && usedHeight + row.height > bottomLimit) {
      pageGroups.push(currentGroup);
      currentGroup = [];
      usedHeight = margin + headerHeight;
    }
    currentGroup.push(row);
    usedHeight += Math.min(row.height, bottomLimit - usedHeight);
  }
  if (currentGroup.length > 0 || pageGroups.length === 0) pageGroups.push(currentGroup);

  const drawCellText = (value: string, x: number, y: number, width: number, lines: string[]) => {
    const rtl = /[\u0590-\u08ff]/u.test(value);
    context.direction = rtl ? "rtl" : "ltr";
    context.textAlign = rtl ? "right" : "left";
    const textX = rtl ? x + width - cellPadding : x + cellPadding;
    lines.forEach((line, index) => {
      const lineY = y + cellPadding + index * lineHeight;
      if (lineY + lineHeight > pageHeight - margin - footerHeight) return;
      context.fillStyle = "#111827";
      context.fillText(line, textX, lineY, width - cellPadding * 2);
    });
  };

  for (let pageIndex = 0; pageIndex < pageGroups.length; pageIndex += 1) {
    if (pageIndex > 0) pdf.addPage(settings.paper, settings.orientation);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, pageWidth, pageHeight);
    context.font = `bold ${fontSize}px Tahoma, Arial, sans-serif`;
    let x = margin;
    headerLines.forEach((lines, index) => {
      const width = columnWidths[index];
      context.fillStyle = "#e2e8f0";
      context.fillRect(x, margin, width, headerHeight);
      drawCellText(headers[index], x, margin, width, lines);
      if (settings.showGridlines) {
        context.strokeStyle = "#94a3b8";
        context.strokeRect(x, margin, width, headerHeight);
      }
      x += width;
    });

    let y = margin + headerHeight;
    pageGroups[pageIndex].forEach((row, rowIndex) => {
      context.font = `${fontSize}px Tahoma, Arial, sans-serif`;
      const rowHeight = Math.min(row.height, bottomLimit - y);
      if (rowIndex % 2 === 1) {
        context.fillStyle = "#f8fafc";
        context.fillRect(margin, y, availableWidth, rowHeight);
      }
      let cellX = margin;
      row.cells.forEach((lines, index) => {
        drawCellText(row.values[index] ?? "", cellX, y, columnWidths[index], lines);
        if (settings.showGridlines) {
          context.strokeStyle = "#cbd5e1";
          context.strokeRect(cellX, y, columnWidths[index], rowHeight);
        }
        cellX += columnWidths[index];
      });
      y += rowHeight;
    });

    if (settings.showPageNumbers) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text(`${pageIndex + 1} / ${pageGroups.length}`, pageWidth / 2, pageHeight - 12, { align: "center" });
    }
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, pageWidth, pageHeight);
  }
  canvas.width = 0;
  canvas.height = 0;
  return new Uint8Array(pdf.output("arraybuffer"));
}

async function applySpreadsheetPdfLayout(
  pdfBytes: Uint8Array,
  settings: { orientation: Orientation; paper: PaperSize; showPageNumbers: boolean },
): Promise<Uint8Array> {
  const source = await PDFDocument.load(pdfBytes);
  const output = await PDFDocument.create();
  const sourcePages = source.getPages();
  const embeddedPages = await output.embedPdf(pdfBytes, sourcePages.map((_, index) => index));
  let [pageWidth, pageHeight] = PAPER_DIMENSIONS[settings.paper];
  if (settings.orientation === "landscape" && pageWidth < pageHeight) [pageWidth, pageHeight] = [pageHeight, pageWidth];
  if (settings.orientation === "portrait" && pageWidth > pageHeight) [pageWidth, pageHeight] = [pageHeight, pageWidth];

  for (let index = 0; index < embeddedPages.length; index += 1) {
    const page = output.addPage([pageWidth, pageHeight]);
    const embedded = embeddedPages[index];
    const margin = 24;
    const footerHeight = settings.showPageNumbers ? 24 : 0;
    const scale = Math.min(
      (pageWidth - margin * 2) / embedded.width,
      (pageHeight - margin * 2 - footerHeight) / embedded.height,
    );
    const width = embedded.width * scale;
    const height = embedded.height * scale;
    page.drawPage(embedded, {
      x: (pageWidth - width) / 2,
      y: margin + footerHeight + (pageHeight - margin * 2 - footerHeight - height) / 2,
      width,
      height,
    });
    if (settings.showPageNumbers) {
      page.drawText(`${index + 1} / ${embeddedPages.length}`, {
        x: pageWidth / 2 - 16,
        y: 12,
        size: 9,
      });
    }
  }
  return output.save();
}

async function createPresentationPdf(
  pdfBytes: Uint8Array,
  selectedPages: number[],
  pagesPerSheet: number,
  quality: QualityLevel,
): Promise<Uint8Array> {
  if (selectedPages.length === 0) throw new Error("اختر شريحة واحدة على الأقل.");
  const pdfJs = await loadPdfJs();
  const sourceProxy = await pdfJs.getDocument({ data: asArrayBuffer(pdfBytes) }).promise;
  const sourceDocument = await PDFDocument.load(pdfBytes);
  const sourcePages = sourceDocument.getPages();
  const output = await PDFDocument.create();
  const dpi = quality === "print" ? 300 : 150;
  const columns = pagesPerSheet === 4 ? 2 : 1;
  const rows = pagesPerSheet === 1 ? 1 : pagesPerSheet === 2 ? 2 : 2;
  const margin = 16;

  for (let offset = 0; offset < selectedPages.length; offset += pagesPerSheet) {
    const group = selectedPages.slice(offset, offset + pagesPerSheet);
    const dimensions = group.map((index) => sourcePages[index].getSize());
    const pageWidth = Math.max(...dimensions.map((size) => size.width));
    const pageHeight = Math.max(...dimensions.map((size) => size.height));
    const outputPage = output.addPage([pageWidth, pageHeight]);

    for (let slot = 0; slot < group.length; slot += 1) {
      const sourceIndex = group[slot];
      const page = await sourceProxy.getPage(sourceIndex + 1);
      const viewport = page.getViewport({ scale: dpi / 72 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("تعذر تجهيز الشريحة للطباعة.");
      await page.render({ canvasContext: context, viewport }).promise;
      const image = await output.embedJpg(canvas.toDataURL("image/jpeg", 0.94));
      const sourceSize = sourcePages[sourceIndex].getSize();
      const cellWidth = (pageWidth - margin * 2) / columns;
      const cellHeight = (pageHeight - margin * 2) / rows;
      const col = slot % columns;
      const row = Math.floor(slot / columns);
      const scale = Math.min(cellWidth / sourceSize.width, cellHeight / sourceSize.height);
      const width = sourceSize.width * scale;
      const height = sourceSize.height * scale;
      const x = margin + col * cellWidth + (cellWidth - width) / 2;
      const y = pageHeight - margin - (row + 1) * cellHeight + (cellHeight - height) / 2;
      outputPage.drawImage(image, { x, y, width, height });
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  return output.save();
}

export default function OfficeToPdfTool({ config }: { config: OfficeToolConfig }) {
  const [file, setFile] = useState<File | null>(null);
  const [csvRows, setCsvRows] = useState<string[][] | null>(null);
  const [workbookSheets, setWorkbookSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [paper, setPaper] = useState<PaperSize>("a4");
  const [fitColumns, setFitColumns] = useState(true);
  const [showGridlines, setShowGridlines] = useState(false);
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [quality, setQuality] = useState<QualityLevel>("standard");
  const [pagesPerSheet, setPagesPerSheet] = useState(1);
  const [sourcePdf, setSourcePdf] = useState<Uint8Array | null>(null);
  const [sourceSlides, setSourceSlides] = useState<PreviewPage[]>([]);
  const [selectedSlideNumbers, setSelectedSlideNumbers] = useState<number[]>([]);
  const [previewPages, setPreviewPages] = useState<PreviewPage[]>([]);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [working, setWorking] = useState(false);
  const [workingMessage, setWorkingMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const extension = file?.name.toLowerCase().split(".").pop() ?? "";
  const isCsv = config.kind === "spreadsheet" && extension === "csv";
  const isLegacyXls = config.kind === "spreadsheet" && extension === "xls";

  const acceptFile = async (candidate: File | undefined) => {
    if (!candidate) return;
    setError(null);
    setSourcePdf(null);
    setSourceSlides([]);
    setPreviewPages([]);
    setOutputBlob(null);
    setWorkbookSheets([]);
    setSelectedSheet("");
    setCsvRows(null);

    const fileExtension = candidate.name.toLowerCase().split(".").pop() ?? "";
    if (!config.acceptedExtensions.includes(fileExtension)) {
      setError(`الصيغ المدعومة: ${config.acceptedExtensions.map((item) => `.${item}`).join("، ")}.`);
      setFile(null);
      return;
    }
    const maxBytes = fileExtension === "csv" ? MAX_CSV_BYTES : MAX_FILE_BYTES;
    if (candidate.size === 0 || candidate.size > maxBytes) {
      setError(`حجم الملف غير صالح أو يتجاوز الحد (${fileExtension === "csv" ? "20" : "100"} ميجابايت).`);
      setFile(null);
      return;
    }

    setFile(candidate);
    try {
      if (fileExtension === "csv") {
        setCsvRows(parseCsv(await candidate.text()));
      } else if (fileExtension === "xlsx") {
        setWorkbookSheets(await getXlsxSheetNames(candidate));
      } else if (fileExtension === "xls") {
        setError("يمكن تحويل ملفات XLS القديمة بكل أوراقها. لاختيار ورقة أو تطبيق إعدادات الطباعة المتقدمة، احفظ الملف بصيغة XLSX أولاً.");
      }
    } catch (fileError) {
      setFile(null);
      setError(fileError instanceof Error ? fileError.message : "تعذر قراءة الملف.");
    }
  };

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    void acceptFile(event.target.files?.[0]);
    event.target.value = "";
  };

  const createPreview = async () => {
    if (!file) return;
    setWorking(true);
    setError(null);
    setOutputBlob(null);

    try {
      let pdfBytes: Uint8Array;
      if (isCsv) {
        if (!csvRows) throw new Error("تعذر قراءة ملف CSV.");
        setWorkingMessage("تجهيز صفحات CSV محلياً في المتصفح...");
        pdfBytes = await createCsvPdf(csvRows, {
          orientation,
          paper,
          fitColumns,
          showGridlines,
          showPageNumbers,
        });
      } else {
        setWorkingMessage("رفع الملف مؤقتاً ومعالجته عبر Adobe PDF Services...");
        let conversionFile = file;
        if (extension === "xlsx") {
          conversionFile = await prepareXlsx(file, {
            selectedSheet,
            orientation,
            paper,
            fitColumns,
            showGridlines,
          });
        }
        pdfBytes = await createAdobePdf(conversionFile);
        setSourcePdf(pdfBytes);
        if (config.kind === "spreadsheet") {
          setWorkingMessage("تطبيق اتجاه الصفحة وحجم الورق وتجهيز المعاينة...");
          pdfBytes = await applySpreadsheetPdfLayout(pdfBytes, {
            orientation,
            paper,
            showPageNumbers,
          });
        }
      }

      if (config.kind === "presentation") {
        setWorkingMessage("إنشاء المعاينة النهائية بالدقة المحددة...");
        const initialPreview = await renderPdfPages(pdfBytes);
        setSourceSlides(initialPreview);
        setSelectedSlideNumbers(initialPreview.map((page) => page.number - 1));
        const outputBytes = await createPresentationPdf(
          pdfBytes,
          initialPreview.map((page) => page.number - 1),
          pagesPerSheet,
          quality,
        );
        setOutputBlob(new Blob([asArrayBuffer(outputBytes)], { type: "application/pdf" }));
        setPreviewPages(await renderPdfPages(outputBytes));
      } else {
        setWorkingMessage("إنشاء معاينة الصفحات...");
        const blob = new Blob([asArrayBuffer(pdfBytes)], { type: "application/pdf" });
        setOutputBlob(blob);
        setPreviewPages(await renderPdfPages(pdfBytes));
      }
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "تعذر إنشاء المعاينة.");
      setOutputBlob(null);
    } finally {
      setWorking(false);
      setWorkingMessage("");
    }
  };

  const refreshPresentationPreview = async () => {
    if (!sourcePdf || selectedSlideNumbers.length === 0) {
      setError("اختر شريحة واحدة على الأقل.");
      return;
    }
    setWorking(true);
    setError(null);
    setWorkingMessage("إنشاء نسخة المعاينة من الشرائح المحددة...");
    try {
      const outputBytes = await createPresentationPdf(
        sourcePdf,
        selectedSlideNumbers,
        pagesPerSheet,
        quality,
      );
      const blob = new Blob([asArrayBuffer(outputBytes)], { type: "application/pdf" });
      setOutputBlob(blob);
      setPreviewPages(await renderPdfPages(outputBytes));
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "تعذر إنشاء معاينة الشرائح.");
    } finally {
      setWorking(false);
      setWorkingMessage("");
    }
  };

  const toggleSlide = (slideIndex: number) => {
    setSelectedSlideNumbers((current) =>
      current.includes(slideIndex)
        ? current.filter((page) => page !== slideIndex)
        : [...current, slideIndex].sort((first, second) => first - second),
    );
    setOutputBlob(null);
  };

  const selectAllSlides = (selectAll: boolean) => {
    setSelectedSlideNumbers(selectAll ? sourceSlides.map((page) => page.number - 1) : []);
    setOutputBlob(null);
  };

  const clearFile = () => {
    setFile(null);
    setCsvRows(null);
    setWorkbookSheets([]);
    setSelectedSheet("");
    setSourcePdf(null);
    setSourceSlides([]);
    setSelectedSlideNumbers([]);
    setPreviewPages([]);
    setOutputBlob(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const downloadPdf = () => {
    if (!file || !outputBlob) return;
    const url = URL.createObjectURL(outputBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${file.name.replace(/\.[^.]+$/, "") || "converted"}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const Icon = config.kind === "presentation" ? Presentation : FileSpreadsheet;

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#070b12] font-sans text-slate-100" dir="rtl">
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between border-b border-slate-900 px-4 py-4">
        <Link href="/" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:text-white">
          <ArrowRight className="h-4 w-4" /> الرئيسية
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-lg font-black text-white">apdf<span className="text-purple-400">.app</span></span>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-500/20 bg-purple-500/10 text-purple-300">
            <Icon className="h-5 w-5" />
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col gap-7 px-4 py-8">
        {working && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#070b12]/90 p-5 text-center backdrop-blur-md" role="status" aria-live="polite">
            <Loader2 className="h-9 w-9 animate-spin text-purple-400" />
            <p className="text-sm font-bold text-white">{workingMessage}</p>
          </div>
        )}

        <section className="space-y-5">
          <div className="mx-auto max-w-3xl space-y-3 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-purple-500/25 bg-purple-500/10 px-3 py-1 text-xs font-bold text-purple-300">
              <Icon className="h-4 w-4" /> تحويل {config.shortTitle} إلى PDF
            </span>
            <h1 className="text-2xl font-black text-white sm:text-3xl">{config.title}</h1>
            <p className="text-sm leading-7 text-slate-400">{config.description}</p>
          </div>

          <div className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-950/70 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-purple-300"><FileText className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">اختر الملف</p>
                  <p className="text-xs text-slate-500">
                    {config.kind === "spreadsheet"
                      ? ".xlsx، .xls، .csv · CSV حتى 20 ميجابايت، ملفات Excel حتى 100 ميجابايت"
                      : ".pptx، .ppt · حتى 100 ميجابايت"}
                  </p>
                </div>
              </div>
              {file && (
                <button type="button" onClick={clearFile} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-500/40 hover:text-rose-300">
                  <Trash2 className="h-3.5 w-3.5" /> إزالة الملف
                </button>
              )}
            </div>

            <label
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); void acceptFile(event.dataTransfer.files[0]); }}
              className={`mt-4 flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-5 text-center transition ${dragging ? "border-purple-400 bg-purple-500/10" : "border-slate-700 bg-slate-900/40 hover:border-purple-500/50"}`}
            >
              <UploadCloud className="h-7 w-7 text-purple-400" />
              <span className="text-sm font-bold text-slate-200">{file ? file.name : "اسحب الملف هنا أو اختره من جهازك"}</span>
              {file && <span className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} ميجابايت</span>}
              <input ref={fileInputRef} type="file" accept={config.acceptedExtensions.map((item) => `.${item}`).join(",")} onChange={handleFileInput} className="sr-only" />
            </label>

            {error && <p role="alert" className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">{error}</p>}

            {config.kind === "presentation" ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-xs font-bold text-slate-300">جودة التصدير</legend>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setQuality("standard"); setOutputBlob(null); }} aria-pressed={quality === "standard"} className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold ${quality === "standard" ? "border-purple-500 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>قياسية · 150 DPI</button>
                    <button type="button" onClick={() => { setQuality("print"); setOutputBlob(null); }} aria-pressed={quality === "print"} className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold ${quality === "print" ? "border-purple-500 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>طباعة · 300 DPI</button>
                  </div>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-xs font-bold text-slate-300">شرائح في الصفحة</legend>
                  <div className="flex gap-2">
                    {[1, 2, 4].map((count) => <button key={count} type="button" onClick={() => { setPagesPerSheet(count); setOutputBlob(null); }} aria-pressed={pagesPerSheet === count} className={`min-h-10 flex-1 rounded-xl border text-sm font-bold ${pagesPerSheet === count ? "border-purple-500 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>{count}</button>)}
                  </div>
                </fieldset>
              </div>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-xs font-bold text-slate-300">
                  ورقة العمل
                  <select value={selectedSheet} onChange={(event) => { setSelectedSheet(event.target.value); setOutputBlob(null); }} disabled={!workbookSheets.length || isLegacyXls} className="block w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60">
                    <option value="">كل الأوراق</option>
                    {workbookSheets.map((sheet) => <option key={sheet} value={sheet}>{sheet}</option>)}
                  </select>
                </label>
                <label className="space-y-2 text-xs font-bold text-slate-300">
                  حجم الورق
                  <select value={paper} onChange={(event) => { setPaper(event.target.value as PaperSize); setOutputBlob(null); }} disabled={isLegacyXls} className="block w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white disabled:cursor-not-allowed disabled:opacity-60">
                    <option value="a4">A4</option><option value="a3">A3</option><option value="letter">Letter</option>
                  </select>
                </label>
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-xs font-bold text-slate-300">اتجاه الصفحة</legend>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setOrientation("portrait"); setOutputBlob(null); }} disabled={isLegacyXls} aria-pressed={orientation === "portrait"} className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${orientation === "portrait" ? "border-purple-500 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>عمودي</button>
                    <button type="button" onClick={() => { setOrientation("landscape"); setOutputBlob(null); }} disabled={isLegacyXls} aria-pressed={orientation === "landscape"} className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50 ${orientation === "landscape" ? "border-purple-500 bg-purple-500/15 text-purple-200" : "border-slate-700 bg-slate-900 text-slate-300"}`}>أفقي</button>
                  </div>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-xs font-bold text-slate-300">إعدادات الطباعة</legend>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs text-slate-300">
                    <input type="checkbox" checked={fitColumns} disabled={isLegacyXls} onChange={(event) => { setFitColumns(event.target.checked); setOutputBlob(null); }} className="accent-purple-500" /> ملاءمة كل الأعمدة في صفحة واحدة
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs text-slate-300">
                    <input type="checkbox" checked={showGridlines} disabled={isLegacyXls} onChange={(event) => { setShowGridlines(event.target.checked); setOutputBlob(null); }} className="accent-purple-500" /> إظهار خطوط الشبكة
                  </label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs text-slate-300">
                    <input type="checkbox" checked={showPageNumbers} disabled={isLegacyXls} onChange={(event) => { setShowPageNumbers(event.target.checked); setOutputBlob(null); }} className="accent-purple-500" /> إظهار أرقام الصفحات
                  </label>
                </fieldset>
                {isLegacyXls && <p className="sm:col-span-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs leading-6 text-amber-100">ملفات XLS القديمة تتحول بكل أوراقها وفق إعدادات الملف الأصلية. استخدم XLSX لتطبيق اختيار ورقة العمل وخيارات الطباعة هنا.</p>}
                {isCsv && <p className="sm:col-span-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs leading-6 text-emerald-100">يتم تحليل CSV وإنشاء PDF محلياً في المتصفح؛ لا يُرفع الملف إلى الخادم.</p>}
              </div>
            )}

            {config.kind === "presentation" && sourcePdf && (
              <section className="mt-5 space-y-3 border-t border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white">اختيار الشرائح <span className="text-xs font-normal text-slate-400">({selectedSlideNumbers.length} محددة)</span></h2>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => selectAllSlides(true)} className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800">تحديد الكل</button>
                    <button type="button" onClick={() => selectAllSlides(false)} className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800">إلغاء التحديد</button>
                  </div>
                </div>
                <div className="grid max-h-[440px] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
                  {sourceSlides.map((page) => {
                    const slideIndex = page.number - 1;
                    const checked = selectedSlideNumbers.includes(slideIndex);
                    return (
                      <label key={page.number} className={`cursor-pointer overflow-hidden rounded-xl border ${checked ? "border-purple-500/70 bg-purple-500/5" : "border-slate-800 bg-slate-950/40"}`}>
                        <img src={page.image} alt={`معاينة الشريحة ${page.number}`} className="aspect-video w-full bg-white object-contain" />
                        <span className="flex items-center gap-2 p-2 text-xs text-slate-300"><input type="checkbox" checked={checked} onChange={() => toggleSlide(slideIndex)} className="accent-purple-500" /> شريحة {page.number}</span>
                      </label>
                    );
                  })}
                </div>
              </section>
            )}

            {file && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-xl text-xs leading-5 text-slate-500">
                  {config.kind === "presentation"
                    ? "تتم المعالجة عبر Adobe PDF Services للحفاظ على تنسيق الشرائح؛ يُعاد PDF بالصفحات المحددة ودقة التصدير المختارة."
                    : isCsv
                      ? "CSV يُحوّل محلياً في متصفحك. ملفات Excel تُرفع مشفرة إلى Adobe PDF Services للتحويل، ولا يحتفظ موقعنا بنسخة منها."
                      : "يرفع الملف عبر رابط Adobe مؤقت ومشفّر؛ لا يُخزّن على خوادم الموقع، ويُطلب حذف أصول التحويل بعد إنجاز المهمة."}
                </p>
                <div className="flex gap-2">
                  {config.kind === "presentation" && sourcePdf ? (
                    <button type="button" onClick={() => void refreshPresentationPreview()} disabled={working || selectedSlideNumbers.length === 0} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-500 disabled:opacity-50">تحديث معاينة التصدير</button>
                  ) : (
                    <button type="button" onClick={() => void createPreview()} disabled={working} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-500 disabled:opacity-50">إنشاء معاينة PDF</button>
                  )}
                  {outputBlob && <button type="button" onClick={downloadPdf} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"><Download className="h-4 w-4" /> تنزيل PDF</button>}
                </div>
              </div>
            )}
          </div>
        </section>

        {previewPages.length > 0 && (
          <section className="space-y-3" aria-label="معاينة صفحات PDF">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black text-white">معاينة PDF <span className="text-sm font-normal text-slate-400">{previewPages.length} صفحة</span></h2>
              {outputBlob && <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300"><CheckCircle2 className="h-4 w-4" /> المعاينة جاهزة للتنزيل</span>}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {previewPages.map((page) => (
                <figure key={page.number} className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                  <img src={page.image} alt={`معاينة صفحة PDF رقم ${page.number}`} className="max-h-[440px] w-full bg-white object-contain" />
                  <figcaption className="px-1 pt-2 text-xs text-slate-400">صفحة {page.number}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <aside className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-xs leading-6 text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <p>ملفات PowerPoint وExcel تُرسل مشفرة مباشرة إلى Adobe PDF Services عبر رابط رفع مؤقت؛ لا يحتفظ موقع apdf.app بنسخة من الملف، ويطلب حذف أصول التحويل بعد اكتماله. CSV تتم معالجته محلياً بالكامل. راجع سياسة Adobe قبل رفع مستندات حساسة.</p>
        </aside>
      </main>
    </div>
  );
}