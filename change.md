# HostelCare code changes

Each entry links to its Git diff. For future code changes, add the date, affected files, reason for the change and verification steps at the top of this file.

## 28 December 2026

### Allow Chief Wardens to rename older blocks

- [Firestore rules](firestore.rules) now accept an existing `setupCode` on an older block registration. Only the name can change. New registrations still reject that field.
- Run the [Firestore emulator tests](tests/firestore.rules.test.ts) to verify that a rename updates the shared name, invite and warden profile together. The tests also check that students cannot read the private registration and that clients cannot add, change or remove the legacy field.

## 24 December 2026

### Rename a block from the dashboard or Settings

- [BlockNameEditor](src/components/BlockNameEditor.tsx) lets the Chief Warden rename their block in [DashboardView](src/components/DashboardView.tsx) and [ProfileSetupView](src/components/ProfileSetupView.tsx). [App](src/App.tsx) also shares the join code rotation dialog between these screens.
- [blockNames](src/services/blockNames.ts) saves the name in one transaction. [Firestore rules](firestore.rules) restrict edits to that block's chief, preserve the registration fields and keep the creator's details private.
- [useBlockProfile](src/hooks/useBlockProfile.ts) follows the current name by block ID. [StudentPortalView](src/components/StudentPortalView.tsx), [StaffAdminView](src/components/StaffAdminView.tsx) and [wardenManagementService](src/services/wardenManagementService.ts) display or share it while preserving prior complaints.
- Run `npm test` for [interface and validation checks](tests/blockNames.test.ts), then the [local emulator tests](tests/firestore.rules.test.ts) described in the README for access, live updates, legacy blocks and complaint handling. Run `npm run lint` and `npm run build` before release.

## 22 December 2026

### Show open complaints on the hostel TV · [0b14b2b](https://github.com/ShakibKhan007/hostelcomplaintsystem/commit/0b14b2ba47e7b301267d0b0920aa059f26e1c234)

- [TvDisplayView.tsx](src/components/TvDisplayView.tsx) now shows the complaint title, room and submission date so staff can identify the work and its location. It handles missing rooms and dates, filters contact details from displayed text and keeps profiles, photos and internal notes off the screen.
- [SubmitComplaintView.tsx](src/components/SubmitComplaintView.tsx) tells students which fields appear on the TV and asks them to leave personal details out of the title.
- [complaintPhotoUpload.test.ts](tests/complaintPhotoUpload.test.ts) checks priority order, date formatting, missing values, exclusion of resolved tickets and handling of private fields.

### Limit photo size and monitor Firestore storage · [10d4b6e](https://github.com/ShakibKhan007/hostelcomplaintsystem/commit/10d4b6ecee50505dafcc9ffab0c9cb9a5d4821df)

- [storageService.ts](src/services/storageService.ts) re-encodes the original image at progressively smaller sizes. New JPEGs must fit within 100,000 bytes. The reader still accepts larger legacy photos.
- [firestore.rules](firestore.rules) enforces the upload limit and allows chief wardens and active staff to read the shared storage report. Clients cannot write the report.
- [usage.mjs](scripts/storage/usage.mjs) measures database and index storage. [sync.mjs](scripts/storage/sync.mjs) publishes aggregate counts and a timestamp to `warden_metrics/storage` when run with `--publish`. The reporter runs separately from the website.
- [WardenStorage.tsx](src/components/WardenStorage.tsx) displays usage in Settings and alerts on the dashboard. [storageUsage.ts](src/services/storageUsage.ts) calculates capacity, flags warnings at 80% and critical usage at 95%, and sets a 20-minute freshness limit.
- [Storage tests](tests/storageUsage.test.ts), [upload tests](tests/complaintPhotoUpload.test.ts) and [Firestore tests](tests/firestore.rules.test.ts) cover capacity estimates, photo size boundaries and access to the report.

## 18 December 2026

### Tighten access checks and keep photos with their complaints · [8da8f8c](https://github.com/ShakibKhan007/hostelcomplaintsystem/commit/8da8f8c5dbfcfc7840041e2ba274493de24bbb08)

- [roleLockService.ts](src/services/roleLockService.ts) checks roles against server records. [App.tsx](src/App.tsx) clears complaint data on sign-out and signs out the user when they leave the TV view.
- [complaintsService.ts](src/services/complaintsService.ts) batches complaint and photo writes and deletions so one cannot succeed without the other. The [Firestore rules](firestore.rules) enforce a ten-second interval between submissions from the same account.
- [security.ts](src/security.ts) validates join codes and escapes spreadsheet formulas in CSV exports. [vite.config.ts](vite.config.ts) adds the content security policy to production HTML.
- [Security tests](tests/security.test.ts) and the [Firestore](tests/firestore.rules.test.ts) and [Storage](tests/storage.rules.test.ts) emulator suites cover browser protections and access rules.

### Publish the reviewed build · [1b8de79](https://github.com/ShakibKhan007/hostelcomplaintsystem/commit/1b8de7932f1b39407bbce22ccfef5f4213717c4e)

- Updated [docs/index.html](docs/index.html) and the generated JavaScript and CSS in [docs/assets](docs/assets) for GitHub Pages. This commit changed only the published build.

## 16 December 2026

### Establish the portal · [3c34b53](https://github.com/ShakibKhan007/hostelcomplaintsystem/commit/3c34b532f1c9b247515a3d8504f02a3da3f5ccdb)

- [App.tsx](src/App.tsx) connected student complaint submission and tracking with the warden dashboard, [digital register](src/components/DigitalRegisterView.tsx) and [TV display](src/components/TvDisplayView.tsx).
- Added the Firebase services, [Firestore access rules](firestore.rules) and initial [GitHub Pages build](docs/index.html).
