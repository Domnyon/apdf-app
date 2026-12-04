export type SavedMarkKind = "signature" | "stamp";

export interface SavedMark {
  id: string;
  kind: SavedMarkKind;
  name: string;
  image: Blob;
  createdAt: number;
}

export const MAX_SAVED_MARK_BYTES = 8 * 1024 * 1024;

const DATABASE_NAME = "apdf-editor-local-marks";
const STORE_NAME = "marks";
const DATABASE_VERSION = 1;
const MAX_SAVED_MARK_COUNT = 20;
const MAX_TOTAL_SAVED_MARK_BYTES = 32 * 1024 * 1024;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("هذا المتصفح لا يدعم التخزين المحلي للتواقيع والأختام."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح التخزين المحلي."));
    request.onblocked = () => reject(new Error("التخزين المحلي مشغول في نافذة أخرى."));
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        let result: T;
        let hasResult = false;
        let transaction: IDBTransaction;

        try {
          transaction = database.transaction(STORE_NAME, mode);
          const request = createRequest(transaction.objectStore(STORE_NAME));
          request.onsuccess = () => {
            result = request.result;
            hasResult = true;
          };
          request.onerror = () => {
            database.close();
            reject(request.error ?? new Error("تعذر تنفيذ طلب التخزين المحلي."));
          };
        } catch (error) {
          database.close();
          reject(error);
          return;
        }

        transaction.oncomplete = () => {
          database.close();
          if (!hasResult) {
            reject(new Error("انتهت معاملة التخزين دون نتيجة."));
            return;
          }
          resolve(result);
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error("تعذر حفظ البيانات محلياً."));
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error ?? new Error("أُلغيت معاملة التخزين المحلي."));
        };
      }),
  );
}

function imageDataUrlToBlob(dataUrl: string): Blob {
  const separator = dataUrl.indexOf(",");
  const header = dataUrl.slice(0, separator);
  const encoded = dataUrl.slice(separator + 1);
  const mimeType = /^data:(image\/[\w.+-]+);base64$/i.exec(header)?.[1];

  if (separator < 0 || !mimeType || encoded.length > Math.ceil(MAX_SAVED_MARK_BYTES / 3) * 4) {
    throw new Error("حجم الصورة يتجاوز الحد المسموح لحفظها محلياً (8 ميجابايت).");
  }

  const binary = atob(encoded);
  if (binary.length > MAX_SAVED_MARK_BYTES) {
    throw new Error("حجم الصورة يتجاوز الحد المسموح لحفظها محلياً (8 ميجابايت).");
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function listSavedMarks(): Promise<SavedMark[]> {
  const marks = await runTransaction<SavedMark[]>("readonly", (store) => store.getAll());
  return marks.sort((first, second) => second.createdAt - first.createdAt);
}

export async function saveSavedMark(
  kind: SavedMarkKind,
  name: string,
  dataUrl: string,
): Promise<SavedMark> {
  const image = imageDataUrlToBlob(dataUrl);
  const existing = await listSavedMarks();
  const totalBytes = existing.reduce((total, mark) => total + mark.image.size, 0);

  if (existing.length >= MAX_SAVED_MARK_COUNT) {
    throw new Error("وصلت إلى الحد الأقصى للمحفوظات المحلية. احذف بعض العناصر أولاً.");
  }
  if (totalBytes + image.size > MAX_TOTAL_SAVED_MARK_BYTES) {
    throw new Error("مساحة المحفوظات المحلية ممتلئة. احذف بعض العناصر أولاً.");
  }

  const mark: SavedMark = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    kind,
    name: name.trim().slice(0, 100) || (kind === "signature" ? "توقيع" : "ختم"),
    image,
    createdAt: Date.now(),
  };
  await runTransaction<IDBValidKey>("readwrite", (store) => store.put(mark));
  return mark;
}

export async function deleteSavedMark(id: string): Promise<void> {
  await runTransaction<undefined>("readwrite", (store) => store.delete(id));
}

export async function deleteAllSavedMarks(): Promise<void> {
  await runTransaction<undefined>("readwrite", (store) => store.clear());
}

export function savedMarkBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("تعذر قراءة الصورة المحفوظة."));
    };
    reader.onerror = () => reject(new Error("تعذر قراءة الصورة المحفوظة."));
    reader.readAsDataURL(blob);
  });
}