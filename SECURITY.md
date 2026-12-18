# HostelCare security and release guide

## Before a release

1. Use a separate staging project and synthetic accounts. The bundled Firebase settings point at an existing project. Starting Vite does not create a private database. Keep administrator credentials out of browser code, VITE_ variables, the repository and static assets.
2. Compare the Firebase project, database ID, bucket and auth domain in firebase-applet-config.json, any local overrides and firebase.json. This app uses a named database. When switching projects, update the Firestore deployment target and the auth domain in both connect-src and frame-src in the hosting policy. The build copies this policy into the HTML. For another hosting provider configure the same response headers, including frame-ancestors.
3. Review existing email_roles, staff and blocks using an administrator account. Revoke unauthorized accounts and sessions, remove obsolete setupCode values from old documents, delete old reusable setup grants and rotate exposed credentials. Existing chief roles are preserved. The app no longer grants authority from cached profiles.
4. Inventory legacy photos. New photos are compressed JPEGs in complaint_photos, committed and deleted together with complaints. Existing Firebase Storage **download tokens may still work** even with the new deny-all Storage rules. Before revoking tokens, export a protected backup and use a trusted administrative process to re-encode older images and set the matching complaint's photoUrl to firestore://complaint_photos/<complaintId>. Use the same studentId and blockId in both documents. Check the resulting photo as an authorized user, then revoke old tokens and remove old objects according to retention requirements. Deleting a ticket does not delete legacy bucket objects. Verify the bucket is dedicated to HostelCare before applying these rules.
5. For shared devices, clear legacy site data, including IndexedDB, after signing out. Users need to sign in again. Firebase Auth can retain sign-in across tabs and browser restarts. There is no idle logout. Sign out manually before leaving a shared device. TV exit signs out. Use a managed kiosk for unattended displays. A signed-in warden browser still holds warden credentials.
6. Enable only required Auth providers and authorized domains, enforce strong credentials and email enumeration protection, and require MFA for privileged users where supported. Configure budget alerts, audit logs, backups and recovery procedures. Restrict administrative IAM access.
7. To enable App Check, register the web app with reCAPTCHA Enterprise, put the public site key in VITE_RECAPTCHA_ENTERPRISE_SITE_KEY, then rebuild. Verify legitimate traffic and token refresh in staging before enabling enforcement in Firebase. Leaving the variable empty disables the integration. No secret key belongs in the browser. See [web setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) and [enforcement](https://firebase.google.com/docs/app-check/enable-enforcement).

## Chief warden master code

Use a single shared master code. The previous code appears in public Git history. Rotate it before use. Existing authorized chiefs and staff keep their roles. Review those assignments separately.

1. Run `node scripts/generate-warden-code.mjs` in a private local terminal. The script prints a random shared code and a key. It does not connect to Firebase.
2. In the configured Firestore database, use a trusted administrator account to create document `system_config/wardenMaster`. Set its string field `masterKey` to the generated 64-character lowercase hex key. Only a trusted administrator may set this field. Protect it like the master code. Keep both values out of Git, web settings and logs.
3. Give the shared code to authorized new chief wardens through a private channel. The code has no timed expiry. To rotate it, generate a fresh pair and replace the private field.

The browser derives an account-specific proof using the trimmed uppercase code and authenticated UID. New chief registration and eligible legacy linking fail closed if the private setting is absent. Do not publish the private key in rules or client files. Existing chiefs can still sign in if the setting is missing.

## GitHub Pages

This repository serves the main branch's `docs/` folder. Run `npm run build:pages` to refresh it. Keep the project-relative base and `#tv` route. The HTML carries a Content Security Policy and a no-referrer policy. GitHub Pages does not apply the headers from firebase.json. Use Firebase Hosting or a host supporting custom headers for the full policy including framing protection.

Deploy and verify the rules, private setting and migration in staging before publishing the updated client. For GitHub Pages, use only the Firestore rules and the dedicated Storage rules deployment targets. Do not deploy Firebase Hosting unless you intend to use it.

## Verify and deploy

Use the npm lockfile for this release. Use a supported Node release with the Firebase CLI and Java 21 or later.

```sh
npm ci
npm run lint
npm test
npm run build
npm audit
firebase emulators:exec --project demo-hostelcare --only firestore,storage --config firebase.emulators.json "npm run test:rules"
```

The emulator config is isolated from the named deployment database. Never deploy with firebase.emulators.json. Run a staging smoke test for Google sign-in, first warden registration, staff suspension, student approval, photo submission, authorized viewing, deletion, TV privacy, CSV export, persistent login after restart, and manual sign-out. Confirm the actual host serves the headers configured in firebase.json. Keep a protected backup of the old rules and data.

Coordinate rules and web release during a maintenance window. Older clients cannot submit to the new rules. Use the reviewed target project ID and deploy only services used by that installation. For Firebase Hosting with a dedicated Storage bucket, the command is shown below.

```sh
firebase deploy --project YOUR_REVIEWED_PROJECT_ID --only firestore:rules,storage,hosting
```

Refresh clients after release. Monitor permission errors and usage. The ten-second per-account submission limit adds a small Firestore write to each ticket. It does not prevent distributed abuse. Browser image signature checks and re-encoding protect normal submissions. Rules restrict size, type, data prefix, ownership and ticket binding. They cannot scan arbitrary bytes for malware. Use trusted server-side decoding or scanning if your threat model requires it.
