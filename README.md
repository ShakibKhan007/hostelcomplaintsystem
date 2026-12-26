# HostelCare

**Hostel complaint and maintenance management for students, wardens and staff**

[Open HostelCare](https://myhostelcare.github.io/) · [TV monitor](https://myhostelcare.github.io/#tv) · [Source code](https://github.com/ShakibKhan007/hostelcomplaintsystem) · [Change history](https://github.com/ShakibKhan007/hostelcomplaintsystem/blob/main/change.md)

HostelCare gives residents a way to report a problem and follow the repair. Each hostel block has its own complaint queue, student roster and maintenance register. Wardens can assign work, record progress and display open tickets on a reception TV.

> **For evaluators** — The live site and the bundled Firebase configuration connect to an existing hostel system. Use a separate Firebase project with sample accounts and fictional complaints for a demonstration. See [Local setup](#local-setup) before signing in.

[User guide](#user-guide) · [Architecture](#architecture) · [Local setup](#local-setup) · [Verification](#verification) · [Storage monitor](#storage-monitor) · [Deployment](#deployment)

## User guide

| Role | Sign in | Main tasks |
| --- | --- | --- |
| Student | Choose **Student** and continue with Google. | Join a block, submit a complaint with an optional photo and follow its progress. |
| Chief warden | Choose **Warden / Staff** and use an authorized account. | Manage a block, review join requests, manage staff, assign repairs and export the register. |
| Staff member | Choose **Warden / Staff** and use an account authorized for the block. | Review the block's tickets and update assignments, priorities and resolution notes. |

### From report to repair

1. **Join a block.** A warden shares an invite link or join code. The student completes their profile and requests approval. A join code identifies the block. It does not grant staff access.
2. **Report the problem.** An approved student enters a short title, description, category and priority. A useful title is *Leaking tap under the washbasin*. Leave names and contact details out of titles because they appear on the TV.
3. **Assign the repair.** The ticket starts as **New**. A warden or authorized staff member can record the assignee, change the priority and update the status. The available statuses are **New**, **Pending**, **In Progress** and **Resolved**.
4. **Follow up.** The student can see updates, the assignee and resolution notes. Marking a ticket **Resolved** removes it from the active TV queue. It remains in the digital register until deleted.

The three priorities are **High**, **Medium** and **Low**. Categories include plumbing, electrical, cleaning, food, furniture, maintenance, water supply, Wi-Fi and other issues.

### Rename a block

As Chief Warden, go to **Dashboard → Assigned Block → Rename** or **Settings → Hostel Block → Rename**. Enter a name of up to 128 characters on one line and select **Save name**. Use **Cancel** or Escape to discard the edit. The block name saves separately from the rest of the profile.

Students and staff see the new name without rejoining. The join code, membership, permissions and complaint history stay the same. **Rotate** changes the join code separately.

### Photos and exports

Students can attach a JPG, PNG or WebP image up to 20 MB. The browser converts it to a JPEG of at most **100,000 bytes (100 KB)** before submission. If compression cannot meet the limit, choose a smaller image. The encoded image takes more space in Firestore than the JPEG file itself.

Wardens can select **Register → Export CSV** to open a copy in a spreadsheet. Firestore holds the live records. Editing a downloaded CSV does not change any complaint. Keep exports private.

### TV monitor

Open [TV Monitor](https://myhostelcare.github.io/#tv) with an authorized warden or staff account. The screen sorts open tickets by priority and shows each ticket's **title, room, category, priority, status and submission date**.

**Reading the counters** — Pending work includes both New and Pending tickets. A high-priority ticket can also be pending or in progress. The card labeled “Resolved Today” currently counts all resolved tickets in the loaded list, so it cannot be used as a daily total.

The display omits profile details, photos, full descriptions and notes. It filters recognizable email addresses and phone numbers, but names or other details typed into titles can still appear. Place the screen where displaying room numbers is appropriate. Use the monitor's exit control to sign out.

## Architecture

The interface uses React 19, TypeScript, Vite 6, Tailwind CSS 4, Motion and Lucide. GitHub Pages serves the built files. The browser uses the Firebase SDK for authentication and live Firestore updates. A separate Node.js process produces the storage report.

```text
GitHub Pages  →  Browser  →  Firebase Authentication
                    ↕
             Cloud Firestore  ←  Storage reporter  ←  Google Cloud Monitoring
```

### Where the data lives

| Firestore path | Purpose |
| --- | --- |
| `users/{uid}` | Resident or warden profile, block membership and approval information. |
| `blocks/{blockId}` and `hostels/{hostelCode}` | Block records and the join codes used to locate them. |
| `block_names/{blockId}` | Current display name after a rename. Members can read this name without reading the private registration. |
| `join_requests/{requestId}` | Student requests awaiting review and their outcomes. |
| `staff/{staffId}` and `email_roles/{emailId}` | Staff membership and account role records. |
| `complaints/{complaintId}` | Ticket details, room, student reference, block, status, assignment and notes. |
| `complaint_photos/{complaintId}` | Encoded JPEG and ownership information for a ticket with a photo. |
| `complaint_limits/{uid}` | Per-account submission timing. |
| `warden_metrics/storage` | Latest shared storage report and measurement time. |

New complaints use fields such as `student`, `studentId`, `room`, `title`, `desc`, `blockId`, `priority`, `status` and `createdAt`. Staff updates can add `assignedTo` and `wardenNotes`. For new attachments, `photoUrl` contains a reference of the form `firestore://complaint_photos/<complaintId>`. The app saves the ticket and its photo together in one batch.

### Access and privacy

- Firestore rules check account roles, ownership and block membership. Students can track their own tickets. Authorized wardens and active staff can work on their assigned block.
- The repository's rules limit submissions to one per account every ten seconds. They also check photo size, ownership and the link to the complaint.
- CSV export escapes spreadsheet formulas. Production HTML includes a Content Security Policy. Firebase App Check is optional and requires configuration.
- Sign-in can persist across browser restarts. There is no automatic idle logout. Sign out before leaving a shared device.

See the [security and migration guide](https://github.com/ShakibKhan007/hostelcomplaintsystem/blob/main/SECURITY.md) before deploying rules, configuring chief warden access or migrating legacy photos.

## Local setup

Use **Node.js 24.x** with npm and Git. The rules tests also require the Firebase CLI and Java 21 or later.

### 1. Get the source

```sh
git clone https://github.com/ShakibKhan007/hostelcomplaintsystem.git
cd hostelcomplaintsystem
npm ci
```

### 2. Connect an isolated Firebase project

1. Register a web app in a separate Firebase project. Enable Google sign-in for students. Enable email and password sign-in if your wardens use that method. Authorize the development host you intend to use, such as `127.0.0.1`.
2. Create a Firestore database with restricted access. Copy `.env.example` to `.env.local` and fill in **all** the `VITE_FIREBASE_*` settings for the test project. Set `VITE_FIREBASE_DATABASE_ID` to the exact database ID, including `(default)` if applicable. Blank values fall back to the bundled settings.
3. In your test copy of `firebase.json`, match the Firestore database ID and replace the original Firebase Auth domain in both `connect-src` and `frame-src`. Review and test `firestore.rules` before deploying them to the intended database.
4. Follow the [chief warden setup instructions](https://github.com/ShakibKhan007/hostelcomplaintsystem/blob/main/SECURITY.md#chief-warden-master-code) privately. Keep the shared master code, administrator credentials and service account keys out of Git and browser variables.

### 3. Start the app

```sh
npm run dev
```

Open [the local portal](http://127.0.0.1:3000/) or use the address Vite prints. There are no one-click evaluator logins. For a walkthrough, create a test block as chief warden, join it with a separate test student account and approve the request.

## Verification

| Command | What it checks |
| --- | --- |
| `npm run lint` | TypeScript type checking without emitting files. |
| `npm test` | Complaint uploads, TV display behavior, security helpers and storage calculations. |
| `npm run build` | Production build in `dist/`. |
| `npm run preview` | Local preview of the production build. |

Run the Firestore and Storage access tests against local emulators from the repository root.

```sh
firebase emulators:exec --project demo-hostelcare --only firestore,storage --config firebase.emulators.json "npm run test:rules"
```

**Suggested walkthrough** — Submit a sample plumbing issue with a photo. Verify the ticket appears in the correct block, assign it, then mark it **In Progress**. Check the student view and TV. Resolve it and confirm it leaves the active queue while remaining in the register.

## Storage monitor

Open **Settings → Firebase storage** as a warden. The two numbers answer different questions.

| Reading | How to interpret it |
| --- | --- |
| Shared usage | The latest Google Cloud Monitoring reading for data and indexes across eligible databases. The current installation uses a shared 1 GiB capacity. The reading can lag behind recent uploads. |
| Block estimate | A planning calculation using 5 KB per complaint and a 100 KB JPEG per attachment, plus encoding overhead. Actual photos vary in size. |

The dashboard warns at **80%** and shows a critical alert at **95%**. Cached readings and measurements older than **20 minutes** are flagged. If the shared reading is smaller than the stored photo data, treat the free-space and remaining-ticket figures as uncertain.

The current installation runs the storage reporter every five minutes through Windows Task Scheduler. The PC must be awake, online and signed in. If the timestamp stops advancing, check the **HostelCare Storage Reporter** task, its Firebase login and network connectivity.

The reporter reads `firebase-applet-config.json` directly. Browser environment overrides do not change its target. Verify the project and database before running it on a trusted host. The following commands install its dependencies and preview a reading without publishing it.

```sh
npm ci --prefix scripts/storage --ignore-scripts
npm run storage:preview
```

See the [reporter guide](https://github.com/ShakibKhan007/hostelcomplaintsystem/blob/main/scripts/storage/README.md) for permissions and scheduling. Run only one publisher per installation.

## Deployment

Deploy the reviewed Firestore rules before releasing the rename controls. The first rename creates the shared name and updates the chief's profile, the active invite and the registration when present in a single transaction. Existing blocks use their saved profile names until the first rename. No student or complaint migration is required.

Run `npm run build:pages` with the intended release configuration to generate `docs/`. Check that the build points to the correct Firebase project before publishing.

| Website | Publishing location |
| --- | --- |
| [myhostelcare.github.io](https://myhostelcare.github.io/) | Publish the **contents** of `docs/`, including `.nojekyll`, at the root of the [website repository](https://github.com/myhostelcare/myhostelcare.github.io). |
| [Original project site](https://shakibkhan007.github.io/hostelcomplaintsystem/) | Publish the `docs/` folder on the `main` branch of the [source repository](https://github.com/ShakibKhan007/hostelcomplaintsystem). |

Each site has its own publishing step. Keep the relative Vite base and the `#tv` route so both addresses work. Check each host in Firebase Authentication's authorized domains and verify sign-in after release.

GitHub Pages serves static files. Deploy reviewed Firebase rules separately. The full HTTP headers in `firebase.json` apply to Firebase Hosting and the local preview. GitHub Pages receives the policies embedded in the built HTML.
