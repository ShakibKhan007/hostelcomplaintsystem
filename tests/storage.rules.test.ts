import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertFails,
} from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getMetadata, listAll } from 'firebase/storage';
import fs from 'fs';
import path from 'path';

const PROJECT_ID = 'hostelcare-storage-rules-test';


describe('Firebase Storage Security Rules — private photo migration', () => {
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

  it('denies legacy bucket writes, listing and reads even for signed-in accounts', async () => {
    for (const caller of [testEnv.unauthenticatedContext(), testEnv.authenticatedContext('student1'), testEnv.authenticatedContext('demo_user')]) {
      const bucket = caller.storage();
      await assertFails(listAll(ref(bucket, 'complaint-photos')));
      for (const name of ['complaint-photos/CMP-1/a.jpg', 'complaint-photos/student1/CMP-1/a.jpg']) {
        const photo = ref(bucket, name);
        await assertFails(uploadBytes(photo, new Uint8Array([255,216,255]), { contentType: 'image/jpeg' }));
        await assertFails(getMetadata(photo));
      }
    }
  });
});
