import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import { ref, uploadBytes } from 'firebase/storage';
import fs from 'fs';
import path from 'path';

const PROJECT_ID = 'hostelcare-storage-rules-test';
const EXACT_20_MB = 20 * 1024 * 1024; // 20,971,520 bytes

describe('Firebase Storage Security Rules — Complaint Photos (20 MB inclusive)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      storage: {
        rules,
        host: '127.0.0.1',
        port: 9199,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearStorage();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('accepts a valid 6 MB JPEG on /complaint-photos/{complaintId}/{fileName}', async () => {
    const storage = testEnv.authenticatedContext('student-1').storage();
    const payload = new Uint8Array(6 * 1024 * 1024);
    await assertSucceeds(
      uploadBytes(ref(storage, 'complaint-photos/CMP-1001/photo_6mb.jpg'), payload, {
        contentType: 'image/jpeg',
      })
    );
  });

  it('accepts a valid WebP at exactly 20,971,520 bytes and rejects 20,971,521 bytes', async () => {
    const storage = testEnv.authenticatedContext('student-1').storage();

    const exactPayload = new Uint8Array(EXACT_20_MB);
    await assertSucceeds(
      uploadBytes(ref(storage, 'complaint-photos/CMP-1002/exact_20mb.webp'), exactPayload, {
        contentType: 'image/webp',
      })
    );

    const overLimitPayload = new Uint8Array(EXACT_20_MB + 1);
    await assertFails(
      uploadBytes(ref(storage, 'complaint-photos/CMP-1002/over_20mb.webp'), overLimitPayload, {
        contentType: 'image/webp',
      })
    );
  });

  it('enforces exact 20 MB inclusive limit and studentId ownership on /complaint-photos/{studentId}/{complaintId}/{fileName}', async () => {
    const studentStorage = testEnv.authenticatedContext('student-1').storage();
    const otherStorage = testEnv.authenticatedContext('student-2').storage();

    const exactPayload = new Uint8Array(EXACT_20_MB);
    await assertSucceeds(
      uploadBytes(ref(studentStorage, 'complaint-photos/student-1/CMP-1003/exact.png'), exactPayload, {
        contentType: 'image/png',
      })
    );

    const overLimitPayload = new Uint8Array(EXACT_20_MB + 1);
    await assertFails(
      uploadBytes(ref(studentStorage, 'complaint-photos/student-1/CMP-1003/over.png'), overLimitPayload, {
        contentType: 'image/png',
      })
    );

    const smallPayload = new Uint8Array(1024);
    await assertFails(
      uploadBytes(ref(otherStorage, 'complaint-photos/student-1/CMP-1003/hijack.png'), smallPayload, {
        contentType: 'image/png',
      })
    );
  });

  it('rejects unsupported file types and unauthenticated uploads', async () => {
    const studentStorage = testEnv.authenticatedContext('student-1').storage();
    const unauthStorage = testEnv.unauthenticatedContext().storage();
    const smallPayload = new Uint8Array(1024);

    await assertFails(
      uploadBytes(ref(studentStorage, 'complaint-photos/CMP-1004/bad.svg'), smallPayload, {
        contentType: 'image/svg+xml',
      })
    );
    await assertFails(
      uploadBytes(ref(studentStorage, 'complaint-photos/CMP-1004/bad.gif'), smallPayload, {
        contentType: 'image/gif',
      })
    );
    await assertFails(
      uploadBytes(ref(studentStorage, 'complaint-photos/CMP-1004/bad.pdf'), smallPayload, {
        contentType: 'application/pdf',
      })
    );
    await assertFails(
      uploadBytes(ref(unauthStorage, 'complaint-photos/CMP-1004/unauth.jpg'), smallPayload, {
        contentType: 'image/jpeg',
      })
    );
  });
});
