import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const getDocMock = vi.fn();
const setDocMock = vi.fn();
const docMock = vi.fn((_db: unknown, col: string, id: string) => ({ col, id }));
const serverTimestampMock = vi.fn(() => 'SERVER_TIMESTAMP');

vi.mock('firebase/firestore', () => ({
  doc: (...args: unknown[]) => docMock(...(args as [unknown, string, string])),
  getDocFromServer: (...args: unknown[]) => getDocMock(...args),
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
  matchesPhotoSignature,
  resolveComplaintPhotoUrl,
  compressImageFileToDataUrl,
  jpegByteSize,
  validJpeg,
  validateComplaintPhoto,
} from '../src/services/storageService';
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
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

function jpegAtSize(size: number): string {
  const bytes = Buffer.alloc(size);
  bytes.set([0xff, 0xd8, 0xff]);
  return 'data:image/jpeg;base64,' + bytes.toString('base64');
}

describe('Complaint photos (20 MB input, 100 KB output)', () => {
  beforeEach(() => {
    getDocMock.mockReset();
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

  });

  it('accepts a valid photo at exactly 20,971,520 bytes and rejects one byte over before upload', async () => {
    const exactLimitFile = makeFakeFile(20_971_520, 'image/png', 'exact-20mb.png');
    expect(validateComplaintPhoto(exactLimitFile)).toEqual({
      valid: true,
      contentType: 'image/png',
    });

    const oneByteOverFile = makeFakeFile(20_971_521, 'image/png', 'too-large.png');
    expect(validateComplaintPhoto(oneByteOverFile)).toEqual({
      valid: false,
      error: 'Maximum photo size is 20 MB.',
    });

    await expect(compressImageFileToDataUrl(oneByteOverFile)).rejects.toThrow(
      'Maximum photo size is 20 MB.'
    );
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
      await expect(compressImageFileToDataUrl(file)).rejects.toThrow(
        UNSUPPORTED_COMPLAINT_PHOTO_TYPE_ERROR
      );
    }

  });

  it('allows submitting a complaint with no photo attached', async () => {
    const onSubmitMock = vi.fn().mockResolvedValue(undefined);
    const uploadPhotoMock = vi.fn();

    const result = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: null,
      preparePhoto: uploadPhotoMock,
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
        preparePhoto: failingUpload,
        onSubmit: onSubmitMock,
      })
    ).rejects.toThrow(/Photo upload failed:.*please retry or remove the photo/i);

    // Must NOT silently submit without the photo when upload fails
    expect(onSubmitMock).not.toHaveBeenCalled();

    // Retry succeeds with the same complaint details & photo
    const retryUpload = vi.fn().mockResolvedValue(jpeg);
    const retried = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: validPhoto,
      preparePhoto: retryUpload,
      onSubmit: onSubmitMock,
    });
    expect(retried.photoUrl).toBe(FIRESTORE_PHOTO_URI_PREFIX + baseComplaint.id);
    expect(onSubmitMock).toHaveBeenCalledTimes(1);

    // Or student removes the photo and submits without it
    onSubmitMock.mockClear();
    const withoutPhoto = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: null,
      preparePhoto: failingUpload,
      onSubmit: onSubmitMock,
    });
    expect(withoutPhoto.photoUrl).toBeUndefined();
    expect(onSubmitMock).toHaveBeenCalledTimes(1);
  });

  it('enforces the decoded JPEG size, including Base64 padding, on new submissions only', async () => {
    for (const size of [99_999, 100_000, 100_001, 100_002, 100_003]) {
      const data = jpegAtSize(size);
      expect(jpegByteSize(data)).toBe(size);
      expect(validJpeg(data)).toBe(size <= 100_000);
    }
    const legacy = jpegAtSize(300_000);
    getDocMock.mockResolvedValueOnce({ data: () => ({ dataUrl: legacy }) });
    expect(await resolveComplaintPhotoUrl(FIRESTORE_PHOTO_URI_PREFIX + 'CMP-OLD')).toBe(legacy);
    const onSubmit = vi.fn();
    await expect(submitComplaintWithOptionalPhoto({
      complaint: baseComplaint, selectedPhotoFile: makeFakeFile(500_000, 'image/jpeg'),
      preparedPhoto: legacy, onSubmit,
    })).rejects.toThrow(/Photo upload failed/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('tries smaller JPEGs until one fits and fails safely if none do', async () => {
    const file = new File([new Uint8Array([255, 216, 255])], 'photo.jpg', { type: 'image/jpeg' });
    const tooLarge = jpegAtSize(100_001);
    const fits = jpegAtSize(100_000);
    const toDataURL = vi.fn().mockReturnValueOnce(tooLarge).mockReturnValueOnce(fits).mockReturnValue(tooLarge);
    vi.stubGlobal('Image', class {
      naturalWidth = 3000;
      naturalHeight = 2000;
      onload!: () => void;
      set src(_url: string) { this.onload(); }
    });
    vi.stubGlobal('document', { createElement: () => ({
      getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL,
    }) });
    try {
      expect(await compressImageFileToDataUrl(file)).toBe(fits);
      expect(toDataURL).toHaveBeenCalledTimes(2);
      await expect(compressImageFileToDataUrl(file)).rejects.toThrow(/100 KB/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows both the original and compressed limits and the JPEG/PNG/WebP accept attribute', () => {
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

    expect(html).toContain('Original up to 20 MB');
    expect(html).toContain('Automatically compressed to 100 KB or less');
    expect(html).toContain('The hostel TV shows your complaint title and room number');
    expect(html).toContain(`accept="${ALLOWED_COMPLAINT_PHOTO_ACCEPT}"`);
    expect(html).not.toContain('Max 5MB');
    expect(html).not.toContain('accept="image/*"');
  });

  it('rejects forged image headers and unsupported image sources', async () => {
    expect(await matchesPhotoSignature(new File(['plain text'], 'test.png', { type: 'image/png' }))).toBe(false);
    expect(await matchesPhotoSignature(new File([new Uint8Array([255,216,255,224])], 'test.jpg', { type: 'image/jpeg' }))).toBe(true);
    for (const value of ['data:image/svg+xml;base64,AA==', 'javascript:void(0)', 'blob:tmp',
        'https://example.org/test.jpg', 'firestore://complaint_photos/a/b',
        'https://firebasestorage.googleapis.com/v0/b/other/o/complaint-photos%2Fa%2Fb.jpg?alt=media&token=test']) {
      expect(await resolveComplaintPhotoUrl(value)).toBeNull();
    }
    expect(getDocMock).not.toHaveBeenCalled();
    await expect(submitComplaintWithOptionalPhoto({
      complaint: baseComplaint, selectedPhotoFile: makeFakeFile(12,'image/jpeg'),
      preparePhoto: async () => 'https://example.org/test.jpg', onSubmit: vi.fn(),
    })).rejects.toThrow(/Photo upload failed/);
  });

  it('reuses prepared JPEG and same complaint ID when retrying after a database write failure so no duplicate complaint is created', async () => {
    const validPhoto = makeFakeFile(1024 * 1024, 'image/jpeg', 'evidence.jpg');
    const uploadPhotoMock = vi
      .fn()
      .mockResolvedValue(jpeg);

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
        preparedPhoto: cachedUrl,
        onPhotoPrepared: (url) => {
          cachedUrl = url;
        },
        preparePhoto: uploadPhotoMock,
        onSubmit: onSubmitFlaky,
      })
    ).rejects.toThrow('Transient network failure');

    expect(uploadPhotoMock).toHaveBeenCalledTimes(1);
    expect(cachedUrl).toBe(
      jpeg
    );
    expect(savedComplaints).toHaveLength(0);

    // Attempt 2 (Retry): Reuses cachedUrl and the exact same complaint.id ('CMP-9001')
    const retriedResult = await submitComplaintWithOptionalPhoto({
      complaint: baseComplaint,
      selectedPhotoFile: validPhoto,
      preparedPhoto: cachedUrl,
      onPhotoPrepared: (url) => {
        cachedUrl = url;
      },
      preparePhoto: uploadPhotoMock,
      onSubmit: onSubmitFlaky,
    });

    expect(uploadPhotoMock).toHaveBeenCalledTimes(1); // Not uploaded a second time
    expect(savedComplaints).toHaveLength(1);
    expect(savedComplaints[0].id).toBe('CMP-9001');
    expect(retriedResult.photoUrl).toBe(FIRESTORE_PHOTO_URI_PREFIX + baseComplaint.id);
    expect(onSubmitFlaky).toHaveBeenLastCalledWith(retriedResult, jpeg);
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
      photoUrl: 'https://firebasestorage.googleapis.com/v0/b/nth-baton-wghtt.firebasestorage.app/o/complaint-photos%2FCMP-9001%2Fpipe.jpg?alt=media&token=123',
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
      'https://firebasestorage.googleapis.com/v0/b/nth-baton-wghtt.firebasestorage.app/o/complaint-photos%2FCMP-9001%2Fpipe.jpg?alt=media&amp;token=123'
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
    for (const field of ['Room A-101', 'Leaking pipe', 'Loose window latch', 'Plumbing', 'Medium', 'New', 'Submitted 01 Dec 2026']) {
      expect(tvHtml).toContain(field);
    }
    for (const field of ['Test Student', 'student-1', 'Water dripping under sink', 'Maintenance request']) {
      expect(tvHtml).not.toContain(field);
    }
    const html = renderToStaticMarkup(React.createElement(DashboardComplaintItem, {
      item: { ...complaintWithPhoto, title: '<script>1</script>', photoUrl: 'https://example.org/x.jpg' },
      onSelectComplaint: () => {},
    }));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('example.org');
  });

  it('orders active TV tickets by priority and uses the server date without exposing private fields', async () => {
    const { TvDisplayView } = await import('../src/components/TvDisplayView');
    const tvHtml = renderToStaticMarkup(React.createElement(TvDisplayView, {
      complaints: [
        { ...baseComplaint, id: 'low', title: 'Loose latch', priority: 'Low', room: '', date: '' },
        { ...baseComplaint, id: 'closed', title: 'Finished repair', status: 'Resolved' },
        { ...baseComplaint, id: 'high', title: 'Pipe <b>burst</b> +91 98765 43210 resident@example.com',
          priority: 'High', status: 'In Progress', room: 'Room 210', wardenNotes: 'Internal only',
          createdAt: { seconds: Date.UTC(2026, 11, 12, 12) / 1000 } as Complaint['createdAt'] },
      ],
    }));
    expect(tvHtml).toContain('Pipe &lt;b&gt;burst&lt;/b&gt;');
    expect(tvHtml).toContain('Loose latch');
    expect(tvHtml.indexOf('Pipe &lt;')).toBeLessThan(tvHtml.indexOf('Loose latch'));
    expect(tvHtml).toContain('Submitted 12 Dec 2026');
    expect(tvHtml).toContain('Room 210');
    expect(tvHtml).toContain('Room unavailable');
    expect(tvHtml).toContain('Date unavailable');
    for (const field of ['Finished repair', 'Room Room', 'Internal only', '98765', 'resident@example.com', '<b>burst</b>']) {
      expect(tvHtml).not.toContain(field);
    }
  });

  it('requires a fresh authorized read for each private photo', async () => {
    const sampleDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ dataUrl: sampleDataUrl }),
    });

    const resolved = await resolveComplaintPhotoUrl(`${FIRESTORE_PHOTO_URI_PREFIX}CMP-7777`);
    expect(resolved).toBe(sampleDataUrl);
    expect(docMock).toHaveBeenCalledWith({}, 'complaint_photos', 'CMP-7777');

    getDocMock.mockResolvedValueOnce({ data: () => ({ dataUrl: 'data:image/svg+xml;base64,AA==' }) });
    expect(await resolveComplaintPhotoUrl(FIRESTORE_PHOTO_URI_PREFIX + 'CMP-7777')).toBeNull();
    expect(getDocMock).toHaveBeenCalledTimes(2);
  });
});
