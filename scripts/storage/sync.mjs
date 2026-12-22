// Standalone trusted process, outside Vite's public assets. No service keys in the site.
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
import { measureUsage, publishUsage } from './usage.mjs';

const require = createRequire(import.meta.url);
const config = require('../../firebase-applet-config.json');
const { Client } = require('firebase-tools/lib/apiv2');
const auth = require('firebase-tools/lib/auth');
const { requireAuth } = require('firebase-tools/lib/requireAuth');
const firestore = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1' });
const monitoring = new Client({ urlPrefix: 'https://monitoring.googleapis.com', apiVersion: 'v3' });
const watch = process.argv.includes('--watch');
const publish = process.argv.includes('--publish');

async function sync() {
  const options = { project: config.projectId };
  // Scheduled runners use Application Default Credentials. Locally, reuse Firebase CLI login.
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    const account = auth.selectAccount(undefined, process.cwd());
    if (account) auth.setActiveAccount(options, account);
  }
  await requireAuth(options);
  const report = await measureUsage(config, { firestore, monitoring });
  if (publish) await publishUsage(config, firestore, report);
  console.log(publish ? 'Published' : 'Preview', { ...report, measuredAt: new Date(report.measuredAt).toISOString() });
}

do {
  try {
    await sync();
  } catch (error) {
    console.error('Storage sync failed.', error.status ?? error.code ?? 'Check Firebase access and metric availability.');
    if (!watch) process.exitCode = 1;
  }
  if (watch) await wait(5 * 60_000);
} while (watch);
