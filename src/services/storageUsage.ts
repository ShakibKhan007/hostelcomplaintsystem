import { MAX_COMPRESSED_PHOTO_BYTES } from './storageService';

export const SHARED_CAPACITY = 1024 ** 3;
export const STALE_AFTER_MS = 20 * 60_000;
const TICKET_BYTES = 5_000; // Planning allowance for text, metadata and indexes.
const PHOTO_BYTES = 'data:image/jpeg;base64,'.length + Math.ceil(MAX_COMPRESSED_PHOTO_BYTES / 3) * 4;

export interface StorageReading {
  usedBytes: number;
  databaseBytes: number;
  databaseCount: number;
  emptyDatabases: number;
  measuredAt: number;
}

export function isReading(value: unknown, now = Date.now()): value is StorageReading {
  if (!value || typeof value !== 'object') return false;
  const data = value as StorageReading;
  return [data.usedBytes, data.databaseBytes, data.databaseCount, data.emptyDatabases, data.measuredAt]
    .every(n => Number.isSafeInteger(n) && n >= 0) &&
    data.databaseBytes <= data.usedBytes && data.databaseCount > 0 &&
    data.emptyDatabases <= data.databaseCount && data.measuredAt > 0 && data.measuredAt <= now + 60_000;
}

export function capacity(usedBytes: number) {
  const free = Math.max(0, SHARED_CAPACITY - usedBytes);
  const percent = usedBytes / SHARED_CAPACITY * 100;
  const level = percent >= 100 ? 'Full' : percent >= 95 ? 'Critical' : percent >= 80 ? 'Warning' : 'Normal';
  return {
    free, level, percent,
    withPhoto: Math.floor(free / (TICKET_BYTES + PHOTO_BYTES)),
    textOnly: Math.floor(free / TICKET_BYTES),
  };
}

// Keep the block-only planning model separate from Google's shared quota readings.
export function blockPlan(tickets: number, photos: number, free: number) {
  const estimatedBytes = tickets * TICKET_BYTES + photos * PHOTO_BYTES;
  return {
    estimatedBytes,
    additional: tickets ? Math.floor(free * tickets / estimatedBytes) : null,
  };
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  const unit = Math.min(3, Math.floor(Math.log2(bytes) / 10));
  return (bytes / 1024 ** unit).toLocaleString('en-US', { maximumFractionDigits: 2 }) +
    ' ' + ['B', 'KiB', 'MiB', 'GiB'][unit];
}

export function percentLabel(percent: number) {
  if (percent > 0 && percent < 0.1) return '<0.1%';
  return (Math.floor(percent * 10) / 10).toFixed(1) + '%';
}
