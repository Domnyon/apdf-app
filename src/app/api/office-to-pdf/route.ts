import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 120;

const ADOBE_API_URL = "https://pdf-services.adobe.io";
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MAX_POLL_ATTEMPTS = 90;
const POLL_INTERVAL_MS = 1000;
const ADOBE_SERVICE_DOMAINS = ["adobe.io", "adobe.com"];
const ALLOWED_STORAGE_DOMAINS = ["amazonaws.com", "windows.net"];

const OFFICE_TYPES: Record<string, string> = {
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

interface AdobeAsset {
  assetID?: string;
  uploadUri?: string;
  downloadUri?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function assertStorageUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Adobe returned an invalid storage URL.");
  }

  const isTrustedHost = ALLOWED_STORAGE_DOMAINS.some(
    (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`),
  );
  if (
    url.protocol !== "https:" ||
    !isTrustedHost ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new Error("Adobe returned an untrusted storage URL.");
  }
  return url;
}

function assertAdobeJobUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value, ADOBE_API_URL);
  } catch {
    throw new Error("Adobe returned an invalid conversion job URL.");
  }

  const isTrustedHost = ADOBE_SERVICE_DOMAINS.some(
    (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`),
  );
  if (
    url.protocol !== "https:" ||
    !isTrustedHost ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new Error("رابط مهمة التحويل غير موثوق.");
  }
  return url;
}

async function getAdobeCredentials() {
  const clientId = process.env.PDF_SERVICES_CLIENT_ID;
  const clientSecret = process.env.PDF_SERVICES_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  const response = await fetch(`${ADOBE_API_URL}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("تعذر الاتصال بخدمة التحويل.");

  const payload: unknown = await response.json();
  const accessToken = asRecord(payload)?.access_token;
  if (typeof accessToken !== "string" || accessToken.length === 0) {
    throw new Error("تعذر بدء جلسة التحويل.");
  }
  return { clientId, headers: { Authorization: `Bearer ${accessToken}`, "x-api-key": clientId } };
}

async function createTemporaryAsset(
  headers: Record<string, string>,
  mediaType: string,
): Promise<AdobeAsset> {
  const response = await fetch(`${ADOBE_API_URL}/assets`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ mediaType }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("تعذر تجهيز رفع الملف إلى خدمة التحويل.");

  const asset = asRecord(await response.json());
  if (typeof asset?.assetID !== "string" || typeof asset.uploadUri !== "string") {
    throw new Error("استجابة تجهيز التحويل غير مكتملة.");
  }
  assertStorageUrl(asset.uploadUri);
  return { assetID: asset.assetID, uploadUri: asset.uploadUri };
}

async function deleteAdobeAsset(assetId: string, headers: Record<string, string>) {
  try {
    await fetch(`${ADOBE_API_URL}/assets/${encodeURIComponent(assetId)}`, {
      method: "DELETE",
      headers,
      cache: "no-store",
    });
  } catch {
    // Cleanup is best-effort; no customer file is written to this server.
  }
}

export async function POST(request: NextRequest) {
  const credentials = await getAdobeCredentials().catch(() => null);
  if (!credentials) {
    return NextResponse.json(
      { error: "خدمة التحويل غير مهيأة. أضف مفاتيح Adobe PDF Services إلى إعدادات الخادم." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const body: unknown = await request.json();
    const input = asRecord(body);
    if (!input) {
      return NextResponse.json(
        { error: "صيغة الطلب غير صالحة." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    const action = input?.action;
    const assetId = input?.assetId;

    if (action === "init") {
      const fileName = typeof input.fileName === "string" ? input.fileName : "";
      const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
      const mediaType = OFFICE_TYPES[extension];
      const fileSize = input.fileSize;

      if (!mediaType || typeof fileSize !== "number" || fileSize <= 0 || fileSize > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: "الصيغة غير مدعومة أو حجم الملف يتجاوز الحد الأقصى (100 ميجابايت)." },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      const asset = await createTemporaryAsset(credentials.headers, mediaType);
      return NextResponse.json(
        { assetId: asset.assetID, uploadUrl: asset.uploadUri, mediaType },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (typeof assetId !== "string" || !/^urn:aaid:AS:[\w:-]+$/i.test(assetId)) {
      return NextResponse.json(
        { error: "جلسة التحويل غير صالحة." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (action === "cancel") {
      await deleteAdobeAsset(assetId, credentials.headers);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }

    if (action !== "convert") {
      return NextResponse.json(
        { error: "طلب التحويل غير معروف." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    let resultAssetId: string | null = null;
    try {
      const jobResponse = await fetch(`${ADOBE_API_URL}/operation/createpdf`, {
        method: "POST",
        headers: { ...credentials.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ assetID: assetId }),
        cache: "no-store",
      });
      if (!jobResponse.ok) throw new Error("تعذر بدء تحويل ملف Office إلى PDF.");

      const locationHeader = jobResponse.headers.get("location");
      if (!locationHeader) throw new Error("لم تُرجع خدمة التحويل رابط المهمة.");
      const jobUrl = assertAdobeJobUrl(locationHeader);

      let completedAsset: AdobeAsset | null = null;
      for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

        const statusResponse = await fetch(jobUrl, {
          headers: credentials.headers,
          cache: "no-store",
        });
        if (!statusResponse.ok) throw new Error("تعذر قراءة حالة التحويل.");

        const statusPayload: unknown = await statusResponse.json();
        const statusRecord = asRecord(statusPayload);
        if (statusRecord?.status === "done") {
          const result = asRecord(statusRecord.asset);
          if (typeof result?.downloadUri !== "string") {
            throw new Error("اكتمل التحويل دون رابط للملف الناتج.");
          }
          completedAsset = { downloadUri: result.downloadUri };
          if (typeof result.assetID === "string") resultAssetId = result.assetID;
          break;
        }
        if (statusRecord?.status === "failed") {
          const jobError = asRecord(statusRecord.error);
          throw new Error(
            typeof jobError?.message === "string" ? jobError.message : "فشل تحويل الملف.",
          );
        }
        if (statusRecord?.status !== "in progress") {
          throw new Error("أعادت خدمة التحويل حالة غير متوقعة.");
        }
      }

      if (!completedAsset?.downloadUri) throw new Error("انتهت مهلة تحويل الملف.");

      const downloadUrl = assertStorageUrl(completedAsset.downloadUri);
      const downloadResponse = await fetch(downloadUrl, { cache: "no-store" });
      if (!downloadResponse.ok) throw new Error("تعذر تنزيل ملف PDF الناتج.");

      const pdfBuffer = Buffer.from(await downloadResponse.arrayBuffer());
      if (pdfBuffer.length < 5 || pdfBuffer.subarray(0, 5).toString() !== "%PDF-") {
        throw new Error("الملف الناتج ليس PDF صالحاً.");
      }

      const responseBuffer = new ArrayBuffer(pdfBuffer.byteLength);
      new Uint8Array(responseBuffer).set(pdfBuffer);
      return new Response(responseBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": String(pdfBuffer.byteLength),
          "Cache-Control": "no-store",
          "Content-Disposition": 'attachment; filename="office-converted.pdf"',
        },
      });
    } finally {
      await deleteAdobeAsset(assetId, credentials.headers);
      if (resultAssetId) await deleteAdobeAsset(resultAssetId, credentials.headers);
    }
  } catch (error: unknown) {
    console.error("Office to PDF conversion failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "تعذر تحويل الملف. يرجى المحاولة مرة أخرى." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}