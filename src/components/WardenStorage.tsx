import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { AlertTriangle, Database, RefreshCw } from 'lucide-react';
import { db } from '../firebase';
import type { Complaint } from '../types';
import { FIRESTORE_PHOTO_URI_PREFIX } from '../services/storageService';
import {
  blockPlan, capacity, formatBytes, isReading, percentLabel, SHARED_CAPACITY, STALE_AFTER_MS, type StorageReading,
} from '../services/storageUsage';

type Props = {
  complaints: Complaint[] | null;
  openSettings?: () => void;
};

type Feed = { status: 'loading' | 'unavailable' } | { status: 'ready'; reading: StorageReading; cached: boolean };

export function WardenStorage(props: Props) {
  const [feed, setFeed] = useState<Feed>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setFeed({ status: 'loading' });
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    // Watch only the aggregate. Do not fetch other blocks or download photo data.
    const stop = onSnapshot(doc(db, 'warden_metrics', 'storage'), { includeMetadataChanges: true }, snap => {
      const reading = snap.data();
      setNow(Date.now());
      if (isReading(reading)) setFeed({ status: 'ready', reading, cached: snap.metadata.fromCache });
      else if (!snap.metadata.fromCache) setFeed({ status: 'unavailable' });
    }, () => setFeed({ status: 'unavailable' }));
    const timeout = window.setTimeout(() => {
      setFeed(prev => prev.status === 'loading' ? { status: 'unavailable' } : prev);
    }, 12_000);
    return () => { stop(); window.clearInterval(clock); window.clearTimeout(timeout); };
  }, [attempt]);
  return <StoragePanel {...props} feed={feed} now={now} retry={() => setAttempt(n => n + 1)} />;
}

export function StoragePanel({ complaints, openSettings, feed, now, retry }: Props & {
  feed: Feed; now: number; retry: () => void;
}) {
  const reading = feed.status === 'ready' ? feed.reading : null;
  const stale = feed.status === 'ready' && (feed.cached || now - feed.reading.measuredAt > STALE_AFTER_MS);
  const usage = reading && capacity(reading.usedBytes);
  const warning = usage && usage.level !== 'Normal';
  const critical = usage?.level === 'Critical' || usage?.level === 'Full';
  const tone = critical ? 'text-red-700 dark:text-red-300' : 'text-amber-800 dark:text-amber-300';
  const photoCount = complaints?.filter(c => c.photoUrl?.startsWith(FIRESTORE_PHOTO_URI_PREFIX)).length ?? 0;
  const plan = blockPlan(complaints?.length ?? 0, photoCount, usage && !stale ? usage.free : SHARED_CAPACITY);
  const count = (n: number) => n.toLocaleString('en-US');

  if (openSettings) {
    if (!usage || !warning) return null;
    return (
      <button type="button" onClick={openSettings}
        className={'neu-card mb-5 w-full flex items-center gap-3 p-4 text-left text-sm font-semibold ' + tone}>
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <span>{stale ? 'Last reported' : 'Shared Firestore storage'} · {percentLabel(usage.percent)} used.
          {' '}Review storage in Settings →</span>
      </button>
    );
  }

  return (
    <section aria-label="Firebase storage" className="neu-card max-w-xl mx-auto mb-6 p-5 sm:p-6 text-slate-800 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-lg">
          <Database className="w-5 h-5" /> Firebase storage
        </h2>
        {usage && <span className={'text-xs font-semibold ' + (stale || warning ? tone : 'text-emerald-800 dark:text-emerald-300')}>
          {stale ? 'Last reading · ' : ''}{usage.level}
        </span>}
      </div>

      {reading && usage ? (
        <>
          <div className="flex justify-between items-baseline mt-4 gap-2 tabular-nums">
            <p className="text-sm"><strong className="text-xl">{formatBytes(reading.usedBytes)}</strong> of 1 GiB used</p>
            <span className="font-semibold text-sm">{percentLabel(usage.percent)}</span>
          </div>
          <div role="progressbar" aria-label="Shared Firestore storage used" aria-valuenow={Math.min(100, usage.percent)}
            aria-valuetext={percentLabel(usage.percent)} aria-valuemin={0} aria-valuemax={100}
            className="h-3 my-2 rounded-full overflow-hidden neu-inset-sm">
            <div className={'h-full rounded-full ' + (critical ? 'bg-red-600' : warning ? 'bg-amber-500' : 'bg-emerald-600')}
              style={{ width: Math.min(100, usage.percent) + '%', minWidth: usage.percent > 0 ? 2 : 0 }} />
          </div>
          <div className="flex flex-wrap justify-between gap-1 text-xs">
            <span>{formatBytes(usage.free)} free at last check</span>
            <span>HostelCare · {formatBytes(reading.databaseBytes)}</span>
          </div>
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
            Data and indexes across {reading.databaseCount} shared {reading.databaseCount === 1 ? 'database' : 'databases'}.
            {' '}Measured {new Date(reading.measuredAt).toLocaleString()}.
          </p>
          {stale && <p role="status" className={'mt-2 text-xs font-semibold ' + tone}>
            This reading is out of date or offline. Check the storage reporter before relying on it.
          </p>}
          {warning && <p role="alert" className={'mt-3 text-sm font-semibold ' + tone}>
            {critical ? 'Contact the Firebase administrator now. New complaints may fail when storage fills up.'
              : 'Plan more storage or review older records with the Firebase administrator.'}
          </p>}
          {!stale && (
            <div className="mt-5">
              <h3 className="text-sm font-semibold">Estimated additional complaints</h3>
              {plan.additional !== null && <p className="text-sm mt-1">
                About <strong>{count(plan.additional)}</strong> more at your block’s current mix of photo and text complaints.
              </p>}
              <div className="grid grid-cols-2 gap-3 mt-2">
                {([[usage.withPhoto, 'With a 100 KB photo'], [usage.textOnly, 'Without a photo']] as const).map(([n, label]) => (
                  <div key={label} className="neu-inset rounded-xl px-3 py-3">
                    <p className="text-lg font-semibold tabular-nums">{count(n)}</p>
                    <p className="text-xs">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Each scenario assumes 5 KB per ticket plus any encoded photo. Other apps also use this space.
              </p>
            </div>
          )}
        </>
      ) : (
        <div role="status" className="mt-4 text-sm">
          {feed.status === 'loading' ? 'Checking shared storage…' : (
            <>
              <p>Storage reading unavailable. Ask the administrator to check the Firebase storage reporter.</p>
              <button onClick={retry} type="button" className="neu-btn flex gap-2 items-center text-xs py-2 px-3 mt-3">
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </>
          )}
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-xs space-y-1">
        <p className="font-semibold">{complaints ? 'Your block · ' + count(complaints.length) + ' complaints · ' +
          count(photoCount) + (photoCount === 1 ? ' Firestore photo' : ' Firestore photos') : 'Waiting for your block’s complaint count…'}</p>
        {(feed.status === 'unavailable' || stale) && plan.additional !== null && (
          <p className="leading-relaxed">
            Block estimate only · {formatBytes(plan.estimatedBytes)} for these complaints.
            {' '}At this mix, an empty 1 GiB would hold about {count(plan.additional)} tickets.
            {' '}Assumes 5 KB per ticket and a 100 KB JPEG per attachment, including encoding overhead.
            {' '}Actual free space is unknown.
          </p>
        )}
        <p className="text-slate-600 dark:text-slate-300">Dashboard warnings start at 80% and become critical at 95%.</p>
      </div>
    </section>
  );
}
