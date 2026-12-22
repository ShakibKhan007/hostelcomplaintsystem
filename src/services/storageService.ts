import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';

export const MAX_COMPLAINT_PHOTO_SIZE_MB = 20;
export const MAX_COMPLAINT_PHOTO_SIZE_BYTES = MAX_COMPLAINT_PHOTO_SIZE_MB * 1024 * 1024; // 20,971,520 bytes (inclusive)
export const MAX_COMPLAINT_PHOTO_SIZE_ERROR = 'Maximum photo size is 20 MB.';

export const ALLOWED_COMPLAINT_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_COMPLAINT_PHOTO_ACCEPT =
  'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export const UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR =
  'Only JPEG, JPG, PNG, and WebP images are supported.';

export const MAX_COMPLAINT_PHOTO_URL_LENGTH = 2048;
export const FIRESTORE_PHOTO_URI_PREFIX = 'firestore://complaint_photos/';
// The 20 MB limit applies to local originals. Only the resulting JPEG is submitted.
export const MAX_COMPRESSED_PHOTO_BYTES = 100_000;
const JPEG_PREFIX = 'data:image/jpeg;base64,';
const MAX_UPLOAD_LENGTH = JPEG_PREFIX.length + 4 * Math.ceil(MAX_COMPRESSED_PHOTO_BYTES / 3);
const LEGACY_READ_LENGTH = 650_000;

export interface ComplaintPhotoValidationResult {
  valid: boolean;
  contentType?: (typeof ALLOWED_COMPLAINT_PHOTO_MIME_TYPES)[number];
  error?: string;
}

// Accept legacy download links only from this project's photo directory.
// All new submissions use authenticated Firestore reads instead of bearer URLs.
export function legacyPhotoUrl(value?: string | null): string | null {
  if (!value || value.length > MAX_COMPLAINT_PHOTO_URL_LENGTH) return null;
  try {
    const url = new URL(value);
    const bucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket;
    const prefix = '/v0/b/' + bucket + '/o/';
    if (url.origin !== 'https://firebasestorage.googleapis.com' || url.username || url.password ||
        !url.pathname.startsWith(prefix) || url.searchParams.get('alt') !== 'media' ||
        !url.searchParams.get('token') || url.hash) return null;
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    return /^complaint-photos\/(?:[A-Za-z0-9_-]+\/){1,2}[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(path)
      ? url.href : null;
  } catch {
    return null;
  }
}

function isJpegDataUrl(data: unknown, maxLength: number): data is string {
  return typeof data === 'string' && data.length <= maxLength &&
    (data.length - JPEG_PREFIX.length) % 4 === 0 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data);
}

// Each Base64 quartet encodes three bytes, less any trailing padding.
export function jpegByteSize(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return (data.length - JPEG_PREFIX.length) / 4 * 3 - padding;
}

export function validJpeg(data: unknown): data is string {
  return isJpegDataUrl(data, MAX_UPLOAD_LENGTH) && jpegByteSize(data) <= MAX_COMPRESSED_PHOTO_BYTES;
}

export async function resolveComplaintPhotoUrl(photoUrl?: string | null): Promise<string | null> {
  if (!photoUrl?.startsWith(FIRESTORE_PHOTO_URI_PREFIX)) return legacyPhotoUrl(photoUrl);
  const id = photoUrl.slice(FIRESTORE_PHOTO_URI_PREFIX.length);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null;
  const snap = await getDocFromServer(doc(db, 'complaint_photos', id));
  const data = snap.data()?.dataUrl;
  return isJpegDataUrl(data, LEGACY_READ_LENGTH) ? data : null;
}

export async function matchesPhotoSignature(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const match = (...signature: number[]) => signature.every((b, i) => bytes[i] === b);
  switch (file.type.toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg': return match(255, 216, 255);
    case 'image/png': return match(137, 80, 78, 71, 13, 10, 26, 10);
    case 'image/webp': return match(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP';
    default: return false;
  }
}

/**
 * Validates a complaint photo attachment against the shared format and inclusive 20 MB size limit.
 */
export function validateComplaintPhoto(
  file: Pick<File, 'type' | 'size'>
): ComplaintPhotoValidationResult {
  const normalizedType = (file.type || '').trim().toLowerCase();

  if (
    !(ALLOWED_COMPLAINT_PHOTO_MIME_TYPES as readonly string[]).includes(normalizedType)
  ) {
    return {
      valid: false,
      error: UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR,
    };
  }

  if (!Number.isSafeInteger(file.size) || file.size <= 0) return { valid: false, error: UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR };
  if (file.size > MAX_COMPLAINT_PHOTO_SIZE_BYTES) {
    return {
      valid: false,
      error: MAX_COMPLAINT_PHOTO_SIZE_ERROR,
    };
  }

  return {
    valid: true,
    contentType: normalizedType as (typeof ALLOWED_COMPLAINT_PHOTO_MIME_TYPES)[number],
  };
}

/**
 * Re-encode from the original at each step to avoid compounding JPEG artifacts.
 */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
  const check = validateComplaintPhoto(file);
  if (!check.valid) throw new Error(check.error);
  if (!(await matchesPhotoSignature(file))) throw new Error(UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR);
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Image compression requires a browser environment.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('Could not decode selected photo.'));
      imageEl.src = objectUrl;
    });

    if (img.naturalWidth * img.naturalHeight > 40000000) throw new Error('Please choose an image under 40 megapixels.');
    const attempts = [
      { maxDim: 1280, quality: 0.82 },
      { maxDim: 1024, quality: 0.72 },
      { maxDim: 800, quality: 0.68 },
      { maxDim: 640, quality: 0.62 },
      { maxDim: 512, quality: 0.55 },
      { maxDim: 384, quality: 0.5 },
      { maxDim: 256, quality: 0.45 },
    ];

    for (const { maxDim, quality } of attempts) {
      const naturalW = img.naturalWidth || img.width || maxDim;
      const naturalH = img.naturalHeight || img.height || maxDim;
      const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not prepare image canvas for compression.');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (validJpeg(dataUrl)) {
        return dataUrl;
      }
    }

    throw new Error('Could not compress this photo to 100 KB. Try a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
