// Trusted server only. This module never reads complaint or student documents.
const STORAGE_METRIC = 'firestore.googleapis.com/storage/data_and_index_storage_bytes';
const MAX_AGE = 15 * 60_000;

export async function measureUsage({ projectId, firestoreDatabaseId }, { firestore, monitoring }, now = Date.now()) {
  const project = '/projects/' + projectId;
  const dbPrefix = 'projects/' + projectId + '/databases/';
  const listing = (await firestore.get(project + '/databases')).body;
  if (listing.unreachable?.length || listing.nextPageToken || !listing.databases?.length) {
    throw new Error('Database list incomplete');
  }
  const group = listing.databases.filter(db => db.freeTierLimited === true);
  if (!group.some(db => db.name === dbPrefix + firestoreDatabaseId)) {
    throw new Error('Target is outside the configured AI shared quota');
  }
  const response = (await monitoring.get(project + '/timeSeries', { queryParams: {
    filter: 'metric.type = "' + STORAGE_METRIC + '" AND resource.type = "firestore.googleapis.com/Database" AND project = "' + projectId + '"',
    'interval.startTime': new Date(now - MAX_AGE).toISOString(),
    'interval.endTime': new Date(now).toISOString(),
  } })).body;
  if (response.nextPageToken || response.executionErrors?.length) throw new Error('Incomplete monitoring response');

  let measuredAt = now;
  let usedBytes = 0;
  let databaseBytes = 0;
  let emptyDatabases = 0;
  for (const database of group) {
    const id = database.name.slice(dbPrefix.length);
    const series = (response.timeSeries ?? []).filter(s => s.resource.labels.database_id === id);
    if (series.length === 0) {
      // Empty databases may emit no series. Never assume missing readings mean zero.
      const metadata = (await firestore.post('/' + database.name + '/documents:listCollectionIds', { pageSize: 1 })).body;
      if (metadata.collectionIds?.length || metadata.nextPageToken) throw new Error('Missing storage reading for a nonempty database');
      emptyDatabases++;
      continue;
    }
    if (series.length !== 1) throw new Error('Ambiguous database reading');
    // Monitoring returns points newest first.
    const point = series[0].points?.[0];
    const time = Date.parse(point?.interval?.endTime);
    const raw = point?.value?.int64Value;
    if (!Number.isFinite(time) || time > now + 60_000 || time < now - MAX_AGE ||
        typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
      throw new Error('Invalid or stale storage metric');
    }
    measuredAt = Math.min(measuredAt, time);
    usedBytes += Number(raw);
    if (id === firestoreDatabaseId) databaseBytes = Number(raw);
  }
  return { usedBytes, databaseBytes, measuredAt, databaseCount: group.length, emptyDatabases };
}

export async function publishUsage(config, firestore, measurement) {
  const fields = Object.fromEntries(Object.entries(measurement).map(([name, value]) => [
    name, { integerValue: String(value) },
  ]));
  const path = '/projects/' + config.projectId + '/databases/' + config.firestoreDatabaseId;
  await firestore.patch(path + '/documents/warden_metrics/storage', { fields });
}
