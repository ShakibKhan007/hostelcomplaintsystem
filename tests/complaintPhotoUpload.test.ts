import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const uploadBytesMock = vi.fn();
const getDownloadURLMock = vi.fn();
const refMock = vi.fn((_storage: unknown, path: string) => ({ fullPath: path }));
const getDocMock = vi.fn();
const setDocMock = vi.fn();
const docMock = vi.fn((_db: unknown, col: string, id: string) => ({ col, id }));
const serverTimestampMock = vi.fn(() => 'SERVER_TIMESTAMP');

vi.mock('firebase/storage', () => ({
  ref: (...args: unknown[]) => refMock(...(args as [unknown, string])),
  uploadBytes: (...args: unknown[]) => uploadBytesMock(...args),
  getDownloadURL: (...args: unknown[]) => getDownloadURLMock(...args),
}));

vi.mock('firebase/firestore', () => ({
  doc: (...args: unknown[]) => docMock(...(args as [unknown, string, string])),
  getDoc: (...args: unknown[]) => getDocMock(...args),
  setDoc: (...args: unknown[]) => setDocMock(...args),
  serverTimestamp: () => serverTimestampMock(),
  collection: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));

vi.mock('../src/firebase', () => ({
  storage: { __mockStorage: true },
  auth: { currentUser: { uid: 'student-1' } },
  db: {},
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: (err: unknown) => {
    throw err;
  },
}));

import {
  ALLOWED_COMPLAINT_PHOTO_ACCEPT,
  ALLOWED_COMPLAINT_PHOTO_MIME_TYPES,
  MAX_COMPLAINT_PHOTO_SIZE_BYTES,
  MAX_COMPLAINT_PHOTO_SIZE_ERROR,
  MAX_COMPLAINT_PHOTO_SIZE_MB,
  UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR,
  FIRESTORE_PHOTO_URI_PREFIX,
  isStorageBucketUnavailableError,
  resolveComplaintPhotoUrl,
  uploadComplaintPhoto,
  validateComplaintPhoto,
} from '../src/services/storageService';
import fs from 'fs';
import path from 'path';
import {
  SubmitComplaintView,
  submitComplaintWithOptionalPhoto,
} from '../src/components/SubmitComplaintView';
import type { Complaint, StudentUser } from '../src/types';

function makeFakeFile(size: number, type: string, name = 'leak-proof.jpg'): File {
  return {
    name,
    type,
    size,
  } as File;
}

const baseComplaint: Omit<Complaint, 'photoUrl'> = {
  id: 'CMP-9001',
  student: 'Test Student',
  studentId: 'student-1',
  room: 'A-101',
  title: 'Leaking pipe',
  desc: 'Water dripping under sink',
  category: 'Plumbing',
  priority: 'Medium',
  status: 'New',
  date: '01 Dec 2026',
  blockId: 'BLOCK-A',
  hostelCode: 'BLOCK-A',
  hostelName: 'Block A',
  block: 'Block A',
};

describe('Complaint photo validation and upload service (20 MB inclusive limit)', () => {
  beforeEach(() => {
    uploadBytesMock.mockReset();
    getDownloadURLMock.mockReset();
    refMock.mockClear();

    uploadBytesMock.mockImplementation(async (fileRef: { fullPath: string }) => ({
      ref: fileRef,
    }));
    getDownloadURLMock.mockResolvedValue('https://storage.example.test/photo.jpg');
  });

  it('uses exactly 20 * 1024 * 1024 bytes (20,971,520 bytes) as the shared size limit', () => {
    expect(MAX_COMPLAINT_PHOTO_SIZE_MB).toBe(20);
    expect(MAX_COMPLAINT_PHOTO_SIZE_BYTES).toBe(20_971_520);
    expect(MAX_COMPLAINT_PHOTO_SIZE_ERROR).toBe('Maximum photo size is 20 MB.');
  });

  it('accepts a valid 6 MB photo in supported formats', async () => {
    const sixMb = 6 * 1024 * 1024;
    for (const mime of ALLOWED_COMPLAINT_PHOTO_MIME_TYPES) {
      const file = makeFakeFile(sixMb, mime, 'evidence.jpg');
      const result = validateComplaintPhoto(file);
      expect(result).toEqual({ valid: true, contentType: mime });
    }

    const url = await uploadComplaintPhoto('CMP-6001', makeFakeFile(sixMb, 'image/jpeg', 'pipe.jpg'));
    expect(url).toBe('https://storage.example.test/photo.jpg');
    expect(uploadBytesMock).toHaveBeenCalledTimes(1);
    expect(uploadBytesMock.mock.calls[0][2]).toEqual({ contentType: 'image/jpeg' });
  });

  it('accepts a valid photo at exactly 20,971,520 bytes and rejects one byte over before upload', async () => {
    const exactLimitFile = makeFakeFile(20_971_520, 'image/png', 'exact-20mb.png');
    expect(validateComplaintPhoto(exactLimitFile)).toEqual({
      valid: true,
      contentType: 'image/png',
    });

    const url = await uploadComplaintPhoto('CMP-2000', exactLimitFile);
    expect(url).toBe('https://storage.example.test/photo.jpg');
    expect(uploadBytesMock).toHaveBeenCalledTimes(1);

    uploadBytesMock.mockClear();

    const oneByteOverFile = makeFakeFile(20_971_521, 'image/png', 'too-large.png');
    expect(validateComplaintPhoto(oneByteOverFile)).toEqual({
      valid: false,
      error: 'Maximum photo size is 20 MB.',
    });

    await expect(uploadComplaintPhoto('CMP-2001', oneByteOverFile)).rejects.toThrow(
      'Maximum photo size is 20 MB.'
    );
    expect(uploadBytesMock).not.toHaveBeenCalled();
  });

  it('rejects unsupported file types before upload', async () => {
    const unsupported = [
      makeFakeFile(1024, 'image/gif', 'anim.gif'),
      makeFakeFile(1024, 'image/svg+xml', 'xss.svg'),
      makeFakeFile(1024, 'application/pdf', 'doc.pdf'),
      makeFakeFile(1024, 'text/plain', 'note.txt'),
      makeFakeFile(1024, '', 'unknown.bin'),
    ];

    for (const file of unsupported) {
      expect(validateComplaintPhoto(file)).toEqual({
        valid: false,
        error: UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR,
      });
      await expect(uploadComplaintPhoto('CMP-BAD', file)).rejects.toThrow(
        UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR
      );
    }

    expect(uploadBytesMock).not.toHaveBeenCalled();
  });

  it('allows submitting a complaint with no photo attached', async () => {
    const onSubmitMock = vi.fn().mockResolvedValue(undefined);
    const uploadPhotoMock = vi.fn();

    const result = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: null,
      uploadPhoto: uploadPhotoMock,
      onSubmit: onSubmitMock,
    });

    expect(uploadPhotoMock).not.toHaveBeenCalled();
    expect(onSubmitMock).toHaveBeenCalledTimes(1);
    expect(result.photoUrl).toBeUndefined();
  });

  it('halts submission on photo upload failure so details can be retried, and only proceeds without photo when removed', async () => {
    const onSubmitMock = vi.fn().mockResolvedValue(undefined);
    const validPhoto = makeFakeFile(6 * 1024 * 1024, 'image/webp', 'sink.webp');

    const failingUpload = vi.fn().mockRejectedValue({
      code: 'storage/unauthorized',
      message: 'User does not have permission to access object.',
    });

    await expect(
      submitComplaintWithOptionalPhoto({
        complaint: baseComplaint,
        selectedPhotoFile: validPhoto,
        uploadPhoto: failingUpload,
        onSubmit: onSubmitMock,
      })
    ).rejects.toThrow(/Photo upload failed:.*please retry or remove the photo/i);

    // Must NOT silently submit without the photo when upload fails
    expect(onSubmitMock).not.toHaveBeenCalled();

    // Retry succeeds with the same complaint details & photo
    const retryUpload = vi.fn().mockResolvedValue('https://storage.example.test/retried.webp');
    const retried = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: validPhoto,
      uploadPhoto: retryUpload,
      onSubmit: onSubmitMock,
    });
    expect(retried.photoUrl).toBe('https://storage.example.test/retried.webp');
    expect(onSubmitMock).toHaveBeenCalledTimes(1);

    // Or student removes the photo and submits without it
    onSubmitMock.mockClear();
    const withoutPhoto = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: null,
      uploadPhoto: failingUpload,
      onSubmit: onSubmitMock,
    });
    expect(withoutPhoto.photoUrl).toBeUndefined();
    expect(onSubmitMock).toHaveBeenCalledTimes(1);
  });

  it('renders SubmitComplaintView with matching 20 MB hint and JPEG/PNG/WebP accept attribute', () => {
    const approvedStudent: StudentUser = {
      id: 'student-1',
      name: 'Test Student',
      room: 'A-101',
      role: 'student',
      approvalStatus: 'approved',
      blockId: 'BLOCK-A',
      hostelCode: 'BLOCK-A',
      block: 'Block A',
    };

    const html = renderToStaticMarkup(
      React.createElement(SubmitComplaintView, {
        currentUser: approvedStudent,
        onSubmit: async () => {},
        onGoToComplaints: () => {},
      })
    );

    expect(html).toContain('Maximum photo size is 20 MB.');
    expect(html).toContain(`accept="${ALLOWED_COMPLAINT_PHOTO_ACCEPT}"`);
    expect(html).not.toContain('Max 5MB');
    expect(html).not.toContain('accept="image/*"');
  });

  it('keeps storage.rules inclusive at 20 MB without widening auth, path, or MIME constraints and references it in firebase.json', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8')
    );

    const inclusiveMatches = rules.match(/request\.resource\.size <= 20 \* 1024 \* 1024/g) || [];
    expect(inclusiveMatches).toHaveLength(2);
    expect(rules).not.toContain('5 * 1024 * 1024');
    expect(rules).toContain("['image/jpeg', 'image/jpg', 'image/png', 'image/webp']");
    expect(rules).toContain('request.auth != null');
    expect(rules).toContain('request.auth.uid == studentId');
    expect(firebaseJson.storage?.rules).toBe('storage.rules');
  });

  it('preserves long complete Firebase Storage download URLs (>1000 chars) without .slice(0, 1000) truncation and rejects temporary blob URLs', async () => {
    const longToken = 't'.repeat(950);
    const completeDownloadUrl = `https://firebasestorage.googleapis.com/v0/b/nth-baton-wghtt.firebasestorage.app/o/complaint-photos%2FCMP-9001%2F1733730000_phone_camera_photo.jpg?alt=media&token=${longToken}`;
    expect(completeDownloadUrl.length).toBeGreaterThan(1000);

    const onSubmitMock = vi.fn().mockResolvedValue(undefined);
    const uploadPhotoMock = vi.fn().mockResolvedValue(completeDownloadUrl);

    const saved = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: makeFakeFile(2048, 'image/jpeg', 'phone_camera_photo.jpg'),
      uploadPhoto: uploadPhotoMock,
      onSubmit: onSubmitMock,
    });

    expect(saved.photoUrl).toBe(completeDownloadUrl);
    expect(saved.photoUrl?.endsWith(longToken)).toBe(true);

    // Rejects accidental local blob URLs
    const blobUploadMock = vi.fn().mockResolvedValue('blob:https://example.test/local-preview-123');
    await expect(
      submitComplaintWithOptionalPhoto({
        complaint: baseComplaint,
        selectedPhotoFile: makeFakeFile(2048, 'image/jpeg', 'phone_camera_photo.jpg'),
        uploadPhoto: blobUploadMock,
        onSubmit: onSubmitMock,
      })
    ).rejects.toThrow(/valid download URL/i);
  });

  it('reuses cached download URL and same complaint ID when retrying after a database write failure so no duplicate complaint is created', async () => {
    const validPhoto = makeFakeFile(1024 * 1024, 'image/jpeg', 'evidence.jpg');
    const uploadPhotoMock = vi
      .fn()
      .mockResolvedValue('https://storage.example.test/complaint-photos/CMP-9001/evidence.jpg?alt=media&token=abc');

    let cachedUrl: string | undefined;
    const savedComplaints: Complaint[] = [];
    const onSubmitFlaky = vi
      .fn()
      .mockRejectedValueOnce(new Error('Transient network failure'))
      .mockImplementationOnce(async (c: Complaint) => {
        savedComplaints.push(c);
      });

    // Attempt 1: Storage upload succeeds, Firestore write fails
    await expect(
      submitComplaintWithOptionalPhoto({
        complaint: baseComplaint,
        selectedPhotoFile: validPhoto,
        uploadedPhotoUrl: cachedUrl,
        onPhotoUploaded: (url) => {
          cachedUrl = url;
        },
        uploadPhoto: uploadPhotoMock,
        onSubmit: onSubmitFlaky,
      })
    ).rejects.toThrow('Transient network failure');

    expect(uploadPhotoMock).toHaveBeenCalledTimes(1);
    expect(cachedUrl).toBe(
      'https://storage.example.test/complaint-photos/CMP-9001/evidence.jpg?alt=media&token=abc'
    );
    expect(savedComplaints).toHaveLength(0);

    // Attempt 2 (Retry): Reuses cachedUrl and the exact same complaint.id ('CMP-9001')
    const retriedResult = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: validPhoto,
      uploadedPhotoUrl: cachedUrl,
      onPhotoUploaded: (url) => {
        cachedUrl = url;
      },
      uploadPhoto: uploadPhotoMock,
      onSubmit: onSubmitFlaky,
    });

    expect(uploadPhotoMock).toHaveBeenCalledTimes(1); // Not uploaded a second time
    expect(savedComplaints).toHaveLength(1);
    expect(savedComplaints[0].id).toBe('CMP-9001');
    expect(retriedResult.photoUrl).toBe(cachedUrl);
  });

  it('renders thumbnails on Recent Complaints cards in DashboardView, shows "Photo unavailable" on load error, and keeps photos off TvDisplayView', async () => {
    const { DashboardView, DashboardComplaintItem } = await import(
      '../src/components/DashboardView'
    );
    const { ManageComplaintModal } = await import(
      '../src/components/ManageComplaintModal'
    );
    const { TvDisplayView } = await import('../src/components/TvDisplayView');

    const complaintWithPhoto: Complaint = {
      ...baseComplaint,
      id: 'CMP-9001',
      photoUrl: 'https://storage.example.test/complaint-photos/CMP-9001/pipe.jpg?alt=media&token=123',
    };
    const complaintWithoutPhoto: Complaint = {
      ...baseComplaint,
      id: 'CMP-9002',
      title: 'Loose window latch',
    };

    // 1. DashboardView renders thumbnail for complaintWithPhoto and no thumbnail for complaintWithoutPhoto
    const dashboardHtml = renderToStaticMarkup(
      React.createElement(DashboardView, {
        complaints: [complaintWithPhoto, complaintWithoutPhoto],
        onSelectComplaint: () => {},
        onGoToRegister: () => {},
        isWarden: true,
        isChief: true,
      })
    );

    expect(dashboardHtml).toContain('complaint-thumbnail-CMP-9001');
    expect(dashboardHtml).toContain(
      'https://storage.example.test/complaint-photos/CMP-9001/pipe.jpg?alt=media&amp;token=123'
    );
    expect(dashboardHtml).not.toContain('complaint-thumbnail-CMP-9002');

    // 2. DashboardComplaintItem shows "Photo unavailable" when image fails to load while keeping details accessible
    const brokenThumbHtml = renderToStaticMarkup(
      React.createElement(DashboardComplaintItem, {
        item: complaintWithPhoto,
        onSelectComplaint: () => {},
        initialPhotoError: true,
      })
    );
    expect(brokenThumbHtml).toContain('Photo unavailable');
    expect(brokenThumbHtml).toContain('Leaking pipe');
    expect(brokenThumbHtml).toContain('Room A-101');

    // 3. ManageComplaintModal shows larger image with original proportions (object-contain) and fallback on error
    const modalHtml = renderToStaticMarkup(
      React.createElement(ManageComplaintModal, {
        complaint: complaintWithPhoto,
        isOpen: true,
        onClose: () => {},
        onUpdate: () => {},
        onDelete: () => {},
        isWarden: true,
        isChief: true,
      })
    );
    expect(modalHtml).toContain('manage-complaint-photo-CMP-9001');
    expect(modalHtml).toContain('object-contain');
    expect(modalHtml).toContain('w-auto h-auto max-w-full');

    const brokenModalHtml = renderToStaticMarkup(
      React.createElement(ManageComplaintModal, {
        complaint: complaintWithPhoto,
        isOpen: true,
        onClose: () => {},
        onUpdate: () => {},
        onDelete: () => {},
        isWarden: true,
        isChief: true,
        initialPhotoError: true,
      })
    );
    expect(brokenModalHtml).toContain('Photo unavailable');
    expect(brokenModalHtml).toContain('Leaking pipe');

    // 4. TvDisplayView keeps photos off the TV display
    const tvHtml = renderToStaticMarkup(
      React.createElement(TvDisplayView, {
        complaints: [complaintWithPhoto, complaintWithoutPhoto],
      })
    );
    expect(tvHtml).not.toContain('<img');
    expect(tvHtml).not.toContain('pipe.jpg');
  });

  it('identifies storage/unknown bucket 404 errors and resolves firestore://complaint_photos references across devices', async () => {
    expect(
      isStorageBucketUnavailableError({
        code: 'storage/unknown',
        message: 'FirebaseError: Firebase Storage: An unknown error occurred (storage/unknown)',
      })
    ).toBe(true);
    expect(
      isStorageBucketUnavailableError({
        code: 'storage/unauthorized',
        message: 'User does not have permission to access object.',
      })
    ).toBe(false);

    const sampleDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ dataUrl: sampleDataUrl }),
    });

    const resolved = await resolveComplaintPhotoUrl(`${FIRESTORE_PHOTO_URI_PREFIX}CMP-7777`);
    expect(resolved).toBe(sampleDataUrl);
    expect(docMock).toHaveBeenCalledWith({}, 'complaint_photos', 'CMP-7777');

    // Second lookup reads from in-memory cache without another Firestore getDoc call
    const cached = await resolveComplaintPhotoUrl(`${FIRESTORE_PHOTO_URI_PREFIX}CMP-7777`);
    expect(cached).toBe(sampleDataUrl);
    expect(getDocMock).toHaveBeenCalledTimes(1);
  });
});
