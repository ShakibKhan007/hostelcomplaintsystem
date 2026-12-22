import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { blockPlan, capacity, formatBytes, isReading, percentLabel, SHARED_CAPACITY, STALE_AFTER_MS } from '../src/services/storageUsage';
import { StoragePanel } from '../src/components/WardenStorage';
import { measureUsage, publishUsage } from '../scripts/storage/usage.mjs';

vi.mock('../src/firebase', () => ({ db: {} }));
const now = Date.parse('2026-12-01T05:00:00Z');
const config = { projectId: 'test', firestoreDatabaseId: 'hostel' };
const reading = { databaseBytes: 26736, usedBytes: 26736, databaseCount: 3, emptyDatabases: 2, measuredAt: now };
const feed = { status: 'ready' as const, reading, cached: false };
const render = (props = {}) => renderToStaticMarkup(React.createElement(StoragePanel, {
  complaints: [{ photoUrl: 'firestore://complaint_photos/test' }, { photoUrl: 'https://example.org/legacy.jpg' }],
  now, retry: vi.fn(), feed, ...props,
}));

describe('Warden storage panel', () => {
  it('allows for JPEG encoding and clamps estimates at the quota', () => {
    expect(capacity(SHARED_CAPACITY - 138358).withPhoto).toBe(0);
    expect(capacity(SHARED_CAPACITY - 138359).withPhoto).toBe(1);
    expect(capacity(SHARED_CAPACITY - 5000).textOnly).toBe(1);
    expect(capacity(SHARED_CAPACITY + 1)).toMatchObject({ level: 'Full', free: 0, textOnly: 0, withPhoto: 0 });
    expect(formatBytes(SHARED_CAPACITY)).toBe('1 GiB');
    expect(percentLabel(0.002)).toBe('<0.1%');
    expect(percentLabel(99.99)).toBe('99.9%');
  });
  it('warns at 80% and 95% and only shows dashboard alerts when needed', () => {
    expect(capacity(Math.floor(SHARED_CAPACITY * 0.8)).level).toBe('Normal');
    expect(capacity(Math.ceil(SHARED_CAPACITY * 0.8)).level).toBe('Warning');
    expect(capacity(Math.ceil(SHARED_CAPACITY * 0.95)).level).toBe('Critical');
    expect(render({ openSettings: vi.fn() })).toBe('');
    expect(render({ openSettings: vi.fn(), feed: { ...feed, reading: { ...reading, usedBytes: SHARED_CAPACITY } } }))
      .toContain('Review storage in Settings');
  });
  it('displays current usage separately from the local complaint counts', () => {
    const html = render();
    expect(html).toContain('26.11 KiB');
    expect(html).toContain('2 complaints');
    expect(html).toContain('1 Firestore photo');
    expect(html).toContain('current mix');
    expect(blockPlan(2, 1, 143359)).toEqual({ estimatedBytes: 143359, additional: 2 });
    expect(blockPlan(0, 0, 0).additional).toBeNull();
    expect(html).toContain('Estimated additional complaints');
  });
  it('does not promise space from cached, unavailable, delayed or invalid readings', () => {
    for (const props of [{ feed: { status: 'unavailable' } }, { feed: { ...feed, cached: true } },
      { now: now + STALE_AFTER_MS + 1 }]) {
      expect(render(props)).not.toContain('Estimated additional complaints');
    }
    expect(render({ feed: { status: 'unavailable' } })).not.toContain('progressbar');
    expect(render({ feed: { status: 'unavailable' } })).toContain('Actual free space is unknown');
    expect(isReading(reading, now)).toBe(true);
    for (const extra of [{ usedBytes: -1 }, { databaseBytes: 30000 }, { measuredAt: now + 300000 },
      { measuredAt: NaN }, { usedBytes: '0' }, { emptyDatabases: 4 }]) {
      expect(isReading({ ...reading, ...extra }, now)).toBe(false);
    }
  });
});

function clients() {
  const databases = ['hostel', 'other', 'empty', 'paid'].map(id => ({
    name: 'projects/test/databases/' + id, freeTierLimited: id !== 'paid',
  }));
  const timeSeries = ['hostel', 'other', 'paid'].map(id => ({
    resource: { labels: { database_id: id } },
    points: [{ interval: { endTime: new Date(now).toISOString() }, value: { int64Value: id === 'hostel' ? '100' : '20' } }],
  }));
  const firestore = {
    get: vi.fn().mockResolvedValue({ body: { databases } }),
    post: vi.fn().mockResolvedValue({ body: {} }), patch: vi.fn(),
  };
  return { firestore, monitoring: { get: vi.fn().mockResolvedValue({ body: { timeSeries } }) }, timeSeries };
}
describe('Trusted storage reporter', () => {
  it('adds shared database readings exactly once and publishes only totals', async () => {
    const backend = clients();
    const report = await measureUsage(config, backend, now);
    expect(report).toEqual({ databaseCount: 3, emptyDatabases: 1, usedBytes: 120, databaseBytes: 100, measuredAt: now });
    expect(backend.firestore.post).toHaveBeenCalledOnce();
    expect(backend.firestore.post).toHaveBeenCalledWith('/projects/test/databases/empty/documents:listCollectionIds', { pageSize: 1 });
    expect(backend.firestore.patch).not.toHaveBeenCalled();
    await publishUsage(config, backend.firestore, report);
    expect(backend.firestore.patch).toHaveBeenCalledWith('/projects/test/databases/hostel/documents/warden_metrics/storage',
      { fields: expect.objectContaining({ usedBytes: { integerValue: '120' } }) });
  });
  it('rejects missing, ambiguous and stale metrics instead of substituting zero', async () => {
    const missing = clients();
    missing.firestore.post.mockResolvedValue({ body: { collectionIds: ['existing'] } });
    await expect(measureUsage(config, missing, now)).rejects.toThrow(/nonempty/);
    const duplicate = clients();
    duplicate.timeSeries.push(duplicate.timeSeries[0]);
    await expect(measureUsage(config, duplicate, now)).rejects.toThrow(/Ambiguous/);
    await expect(measureUsage(config, clients(), now + 3600000)).rejects.toThrow(/stale/);
    const partial = clients();
    partial.monitoring.get.mockResolvedValue({ body: { nextPageToken: 'more' } });
    await expect(measureUsage(config, partial, now)).rejects.toThrow(/Incomplete/);
  });
});
