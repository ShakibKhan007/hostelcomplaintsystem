# Warden storage monitor

The app reads one shared aggregate at `warden_metrics/storage`. Only active wardens can get that document. Client writes and listing are denied. The server process uses Firebase project permissions and runs separately from the website. GitHub Pages serves static files and cannot run the process.

## Run the reporter

From the app root, confirm the project and named database in `firebase-applet-config.json` match the deployed site and Firestore rules. The reporter uses that file directly. Browser build overrides do not change its target.

1. On a trusted host run `npm ci --prefix scripts/storage --ignore-scripts`. The Firebase CLI dependency is pinned separately because the reporter uses its authenticated REST clients.
2. Use a signed-in Firebase CLI account locally. On a managed host prefer a dedicated workload identity with application default credentials. Keep credentials out of source, browser variables and static assets. The reporter needs project database listing, Monitoring time series reads, root collection ID listing for databases without metrics, and document creation/update in the target database. Admin API access bypasses Firestore client rules. Restrict the runner's access and who can change its code.
3. Run `npm run storage:preview` to verify the sample without writing. Compare it with Cloud Monitoring. Check the shared group membership and quota before changing plans.
4. Deploy the tested rules for the named database with the matching web build. Preserve the deployed authentication configuration when merging rules.
5. On one trusted host run `npm run storage:watch` as a supervised process. It publishes immediately and then every five minutes while running. Alternatively schedule `npm run storage:publish` every five minutes. Do not run both. Each successful publication writes one small document, up to 288 writes per day per worker. Stop the worker to stop publishing.
6. Open **Settings → Firebase storage** in an active warden session. Confirm the sample time advances. Students should have no panel or access.

## Interpretation and failures

The reporter sums the latest data and index byte counts for the project's databases marked `freeTierLimited`. It targets the [AI Studio shared 1 GiB quota](https://firebase.google.com/docs/ai-assistance/ai-studio-integration). The [Cloud Monitoring metric](https://docs.cloud.google.com/monitoring/api/metrics_gcp_d_h#firestore) is `firestore.googleapis.com/storage/data_and_index_storage_bytes`. Readings can lag behind submissions. Missing series are counted as zero only when a root collection metadata check finds no collections. The reporter skips publication on errors, partial responses or readings over 15 minutes old. It never fetches individual complaint documents or photos.

The app marks a cached reading or one over 20 minutes old as outdated. Review the reporter and project permissions if the time stops advancing. Estimates use 5,000 bytes of metadata and indexes per complaint and up to 133,359 bytes for a 100,000-byte photo encoded as a JPEG data URL. Actual ticket sizes, old photos and other applications can change the remaining count. This monitor covers stored data, not daily operation limits.
