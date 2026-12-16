import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { storage, db, auth } from '../firebase';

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
export const MAX_FIRESTORE_PHOTO_DATA_URL_LENGTH = 650_000;

export interface ComplaintPhotoValidationResult {
  valid: boolean;
  contentType?: (typeof ALLOWED_COMPLAINT_PHOTO_MIME_TYPES)[number];
  error?: string;
}

export interface ComplaintPhotoUploadMeta {
  studentId?: string;
  blockId?: string;
}

const resolvedPhotoCache = new Map<string, string>();

export function getCachedComplaintPhoto(photoUrl?: string | null): string | null {
  if (!photoUrl) return null;
  const trimmed = photoUrl.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith(FIRESTORE_PHOTO_URI_PREFIX)) {
    return trimmed;
  }
  const docId = trimmed.slice(FIRESTORE_PHOTO_URI_PREFIX.length).trim();
  return docId ? resolvedPhotoCache.get(docId) ?? null : null;
}

/**
 * Resolves a stored complaint photoUrl to an image src suitable for <img>.
 * Supports HTTPS Storage URLs directly as well as firestore://complaint_photos/{id} references.
 */
export async function resolveComplaintPhotoUrl(photoUrl?: string | null): Promise<string | null> {
  if (!photoUrl) return null;
  const trimmed = photoUrl.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return null;

  if (!trimmed.startsWith(FIRESTORE_PHOTO_URI_PREFIX)) {
    return trimmed;
  }

  const docId = trimmed.slice(FIRESTORE_PHOTO_URI_PREFIX.length).trim();
  if (!docId) return null;

  const cached = resolvedPhotoCache.get(docId);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'complaint_photos', docId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const dataUrl = typeof data?.dataUrl === 'string' ? data.dataUrl.trim() : '';
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      return null;
    }
    resolvedPhotoCache.set(docId, dataUrl);
    return dataUrl;
  } catch (err) {
    console.warn('Could not resolve Firestore complaint photo:', docId, err);
    return null;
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

export function isStorageBucketUnavailableError(err: unknown): boolean {
  const code = typeof (err as any)?.code === 'string' ? (err as any).code : '';
  const msg = typeof (err as any)?.message === 'string' ? (err as any).message : String(err || '');
  return (
    code === 'storage/unknown' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    msg.includes('(storage/unknown)') ||
    msg.includes('404')
  );
}

/**
 * Compresses an image File to a JPEG data URL small enough to fit safely in a Firestore document.
 */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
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

    const attempts = [
      { maxDim: 1280, quality: 0.82 },
      { maxDim: 1024, quality: 0.72 },
      { maxDim: 800, quality: 0.6 },
      { maxDim: 640, quality: 0.48 },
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
      if (dataUrl.length > 0 && dataUrl.length <= MAX_FIRESTORE_PHOTO_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }

    throw new Error('Selected photo could not be compressed under the cloud storage limit.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function resolveStudentBlockId(studentId: string, providedBlockId?: string): Promise<string> {
  const direct = providedBlockId?.trim();
  if (direct) return direct;

  const userSnap = await getDoc(doc(db, 'users', studentId));
  if (userSnap.exists()) {
    const userData = userSnap.data();
    if (typeof userData.blockId === 'string' && userData.blockId.trim()) {
      return userData.blockId.trim();
    }
    if (typeof userData.hostelCode === 'string' && userData.hostelCode.trim()) {
      const hostelSnap = await getDoc(doc(db, 'hostels', userData.hostelCode.trim()));
      if (hostelSnap.exists() && typeof hostelSnap.data()?.blockId === 'string') {
        return hostelSnap.data().blockId.trim();
      }
      return userData.hostelCode.trim();
    }
  }

  throw new Error('Cannot save complaint photo without an assigned hostel block.');
}

/**
 * Cross-device Firestore photo storage fallback when Firebase Storage bucket is unprovisioned.
 */
export async function uploadComplaintPhotoToFirestore(
  complaintId: string,
  file: File,
  meta?: ComplaintPhotoUploadMeta
): Promise<string> {
  const studentId = auth.currentUser?.uid || meta?.studentId?.trim();
  if (!studentId) {
    throw new Error('Authentication required to upload photo proof.');
  }

  const blockId = await resolveStudentBlockId(studentId, meta?.blockId);
  const dataUrl = await compressImageFileToDataUrl(file);

  await setDoc(doc(db, 'complaint_photos', complaintId), {
    id: complaintId,
    studentId,
    blockId: blockId.slice(0, 64),
    dataUrl,
    contentType: 'image/jpeg',
    createdAt: serverTimestamp(),
  });

  resolvedPhotoCache.set(complaintId, dataUrl);
  return `${FIRESTORE_PHOTO_URI_PREFIX}${complaintId}`;
}

/**
 * Uploads a complaint photo to Firebase Storage and returns the complete download URL.
 * If the Firebase Storage bucket is unavailable/unprovisioned (storage/unknown),
 * falls back to compressed cross-device storage in Firestore /complaint_photos/{complaintId}.
 */
export async function uploadComplaintPhoto(
  complaintId: string,
  file: File,
  meta?: ComplaintPhotoUploadMeta
): Promise<string> {
  const validation = validateComplaintPhoto(file);
  if (!validation.valid || !validation.contentType) {
    throw new Error(validation.error || UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR);
  }

  // Sanitize filename and bound its length so long mobile camera filenames do not produce oversized URLs
  const rawCleanName = (file.name || 'photo.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
  const cleanName =
    rawCleanName.length > 80 ? rawCleanName.slice(rawCleanName.length - 80) : rawCleanName;
  const filename = `${Date.now()}_${cleanName}`;
  const storagePath = `complaint-photos/${complaintId}/${filename}`;
  const fileRef = ref(storage, storagePath);

  try {
    const snapshot = await uploadBytes(fileRef, file, {
      contentType: validation.contentType,
    });

    const downloadUrl = (await getDownloadURL(snapshot.ref)).trim();
    if (!downloadUrl || downloadUrl.startsWith('blob:')) {
      throw new Error('Storage did not return a valid download URL.');
    }
    return downloadUrl;
  } catch (err) {
    if (isStorageBucketUnavailableError(err) && typeof document !== 'undefined') {
      console.warn(
        'Firebase Storage bucket unavailable; saving compressed photo to Firestore complaint_photos.'
      );
      return await uploadComplaintPhotoToFirestore(complaintId, file, meta);
    }
    throw err;
  }
}
