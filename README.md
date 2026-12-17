<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/brand/logo-dark.svg">
  <img alt="Multi Account AI Control" src="apps/web/public/brand/logo.svg" width="234">
</picture>

---

A local-first dashboard for managing AI provider accounts with usage tracking, audit history, and encrypted backup and restore.

![Node.js 24 LTS for development](https://img.shields.io/badge/development-Node.js%2024%20LTS-339933?logo=node.js&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=000)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white)
[![Release](https://img.shields.io/github/v/release/informigados/multi-account-ai-control)](https://github.com/informigados/multi-account-ai-control/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

[Download the Windows x64 installer and SHA-256 checksum](https://github.com/informigados/multi-account-ai-control/releases/latest)

## ✨ Current Capabilities

- 🔐 Local authentication with secure `httpOnly` session cookies and CSRF protection
- 🧩 Full CRUD for Providers and Accounts
- 📊 Operational dashboard with risk metrics and quick usage updates
- 📝 Account notes + global audit trail
- 📦 Import (`JSON/CSV`), export (`JSON/CSV`), and encrypted backup
- ♻️ Backup restore with `dryRun` and explicit confirmation phrase
- ⏱️ Cursor pagination for heavy endpoints (accounts/logs/notes/usage/providers/imports)
- 🛡️ Re-authentication required to reveal secrets
- 🏷️ Account tags (up to 10 per account) for filtering and differentiation
- ☑️ Multi-select batch operations: archive, delete, and export selected accounts
- 🔄 Automatic refresh of recorded usage in the accounts list
- 🚨 In-app quota alerts when usage exceeds configurable threshold
- 📂 Account groups with CRUD and filter-by-group support
- 🖥️ Windows x64 desktop app (Tauri) with local session import
- 🌐 Language support: **Portuguese (Brazil) `pt-BR`**, **Portuguese (Portugal) `pt-PT`**, **English `en`**, **Spanish `es`**, and **Chinese (Simplified) `zh-CN`**

---

## 🖥️ Desktop vs Web — Feature Matrix

The system runs in two modes:

| Mode | How to run |
|---|---|
| **Web (dev/server)** | Run `npm run dev` locally or `npm run build` followed by `npm run start` |
| **Desktop (installable)** | Download the Windows x64 `-setup.exe` from [GitHub Releases](https://github.com/informigados/multi-account-ai-control/releases) |

### Install on Windows

1. Run the Windows x64 setup executable. It installs for your Windows user and adds a desktop shortcut.
2. Open **Multi Account AI Control** from the desktop or Start menu. At the sign-in screen, choose **Set up administrator**, enter an email address and password for `admin`, and save the recovery code before signing in.

Windows lists **INformigados** as the installed app's publisher. The installer includes Node.js and can download Microsoft Edge WebView2 Runtime when needed. The executable is unsigned. Compare its SHA-256 hash with `SHA256SUMS.txt` from the release.

The database and encryption keys are stored in `%LOCALAPPDATA%\com.multiaccountaicontrol.desktop`. Keep both when copying an installation or restoring its data.

See the [Windows build and release guide](CONTRIBUTING.md#windows-desktop-build-and-release) to build the installer from source.

### ✅ Works in both Web and Desktop

| Feature | Notes |
|---|---|
| Full CRUD (Providers, Accounts, Usage, Notes) | ✅ |
| Dashboard metrics, charts and filters | ✅ |
| Batch operations (select, archive, delete, export) | ✅ |
| Automatic refresh | Updates the accounts list from the workspace API |
| In-app quota alert banner | ✅ |
| Account groups / folders | ✅ |
| Import JSON/CSV (manual paste) | ✅ |
| Export JSON, CSV, and encrypted backups | ✅ |
| Automatic backup | Runs while the desktop app is open. In web mode, keep the signed-in Dashboard open. |
| Audit logs, notes, account detail workspace | ✅ |
| Multi-language UI | ✅ |
| Account recovery | Use a recovery code or request an email link by username or email when SMTP is configured |
| Idle-lock screen (configurable timeout) | ✅ |
| TOTP code manager | Available in Settings |

### 🔒 Desktop executable only

| Feature | Notes |
|---|---|
| Import local sessions | The Accounts page can detect sessions from Gemini CLI, Codex, Zed, Cursor, Windsurf, and GitHub Copilot through native connectors. Detection depends on the provider's local session format. |
| Native quota alerts | Uses Windows notifications when the app detects an account above its configured threshold and OS settings allow notifications. |

---

## ♻️ Backups

Use **Data** to export encrypted backups and restore them. Run a dry run first. A confirmed restore replaces the workspace data covered by the backup and preserves application user accounts. Restoring an encrypted export requires the original `APP_MASTER_KEY`.

Automatic encrypted backups run about every 24 hours while the desktop application is running. In web mode, keep the signed-in **Dashboard** open. Use **Data** to view and download saved backups. Keep exported files and the corresponding encryption key in secure storage.

## Usage monitoring

The dashboard and account details display the source and time of each reading. A reading becomes stale after 24 hours or when its recorded reset window ends. Imports without a timestamp retain their values and display an unknown measurement time. Configure alert categories under **Settings → Usage alert preferences**.

To read OpenAI project activity, create an account under the OpenAI provider and set its identifier to the API project ID (`proj_…`). As a workspace administrator, open the account and select **Fetch project usage** using an OpenAI organization admin key. The pilot reads completion requests and tokens for the last 24 complete hours. The application uses the key for that request and displays the activity separately from quota readings. [OpenAI Usage API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/completions/)

---

## 🔒 Authentication and Default Admin

The system includes a **protected default admin** user:

- Username is fixed as `admin`
- Cannot be deleted
- Username cannot be changed
- Its email, password, and interface language can be changed

You can still create and manage additional users from the **Settings** page (admin-only user management).

Open **Settings → Registration and account recovery** to generate a new recovery code using your current password. Administrators can also allow self-registration for operators and configure email recovery there. Open **Forgot password** on the sign-in screen to use the code or request a link at the address on file. On desktop, open the email link on the computer running the application.

## 🧱 Tech Stack

- Next.js 16 + React 19 + TypeScript
- Prisma + SQLite
- Tailwind CSS
- Zod (payload validation)
- AES-256-GCM (encryption)
- HMAC-SHA256 (session signing)
- bcryptjs (password hashing)

## ⚙️ Local Setup

### 1) Prerequisites

- Node.js 24 LTS
- npm 10+

### 2) Configure environment

From the project root:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
```

Windows PowerShell alternative:

```powershell
Copy-Item .env.example .env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Set the required values in both `.env` and `apps/web/.env.local`. The Prisma commands use the root file and the web app uses its workspace file. Keep the database paths from the examples for the default local setup.

- `APP_MASTER_KEY` (32-byte base64 or 64-char hex)
- `SESSION_SECRET` (at least 32 chars)

Optional (password reset by email):

- `APP_BASE_URL` (default: `http://localhost:3000`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

Set the administrator credentials in the root `.env` before running the seed:

- `DEFAULT_ADMIN_EMAIL` (required, e.g. `admin@example.com`)
- `DEFAULT_ADMIN_PASSWORD` (required for seed; must include uppercase, lowercase, number, and special character)
Optional seed settings:

- `SEED_ADMIN_LOCALE` (default: `pt_BR`; supported values: `pt_BR`, `pt_PT`, `en`, `es`, `zh_CN`)
- `SEED_UPDATE_ADMIN_PASSWORD` (default: `false`; set `true` to force updating existing system admin password hash on seed runs)
- `BCRYPT_SALT_ROUNDS` (default: `12`; valid range: `4` to `31`)

### 3) Install dependencies

```bash
npm ci
```

### 4) Prepare the database

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 5) (Optional) Reset protected admin credentials

```bash
npm run auth:bootstrap-admin -- --email admin@example.com --password "<your-new-password>"
```

### 6) Start development server

```bash
npm run dev
```

Open: `http://localhost:3000`

If port `3000` is busy, Next.js automatically starts on the next available port (for example, `3001`).

### 7) Troubleshooting (Turbopack cache warning)

If you see this warning:

`Turbopack's filesystem cache has been deleted because we previously detected an internal error in Turbopack.`

It means Next.js already cleaned a corrupted cache. You can also clean it manually:

```bash
rm -rf apps/web/.next apps/web/tsconfig.tsbuildinfo
npm run dev
```

Windows PowerShell:

```powershell
Remove-Item -Recurse -Force apps/web/.next, apps/web/tsconfig.tsbuildinfo -ErrorAction SilentlyContinue
npm run dev
```

## ✅ Quality Checks

```bash
npm run lint
npm run typecheck
npm run test:critical
npm run build
```

## 🧪 Main Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run start` — production start
- `npm run lint` — lint checks
- `npm run typecheck` — type checks
- `npm run test:critical` — critical test suite (unit + API integration)
- `npm run security:audit` — production npm dependency audit and Rust audit for Windows
- `npm run desktop:preflight` — checks the Windows desktop build prerequisites
- `npm run desktop:release` — audits, tests, and builds the Windows x64 installer, plus its checksum and manifest

## 🗂️ Project Structure

```text
multi-account-ai-control/
├─ apps/web
├─ prisma
├─ desktop
├─ scripts
├─ CONTRIBUTING.md
├─ SECURITY.md
└─ package.json
```

## 🤝 Contribution and Security

- Contribution guide: [CONTRIBUTING.md](CONTRIBUTING.md)
- Security policy: [SECURITY.md](SECURITY.md)

## 📝 Changelog

### v1.5.1 — 2026-12-17

- Added a copy button to recovery codes and clearer icons for common actions.
- Included an editable provider catalog with brand icons in fresh and upgraded installations.
- Added Help in all five supported languages, fixed external links in the Windows app, and enabled release checks from About.
- Updated the publisher website in the footer and author metadata.

### v1.5.0 — 2026-12-17

- Show the source, original timestamp, and freshness of usage readings. Stop generating synthetic readings during automatic refresh.
- Preview local sessions before import and preserve existing accounts when importing the same session again.
- Add actionable usage alerts, per-user category preferences, and deduplication of quota notifications across restarts.
- Add an OpenAI API project activity pilot for completion requests and tokens.
- Run encrypted desktop backups independently of the selected screen and verify database upgrades from v1.4.0.

### v1.4.0 — 2026-12-17

- Fixed desktop startup when stale installation resources contain a database without its matching encryption keys. Unpaired legacy files stay in place.
- Added administrator setup from the sign-in screen, optional operator self-registration, and one-time recovery codes. Successful recovery ends previous sessions.
- Added email recovery by username or email, including SMTP configuration in Settings.
- Set the Windows publisher to INformigados.

### v1.3.0 — 2026-12-17

- Published a Windows x64 installer with bundled Node.js, a desktop shortcut, and first-run administrator setup.
- Added the official light and dark logos, app icon, and favicon.
- Improved the mobile and tablet layouts for navigation, Accounts, and Data.
- Fixed expired-session redirects and audit pagination when filters change.
- Switched automatic backups to encrypted exports and excluded saved backup history from new backup payloads.
- Updated dependencies and added automated checks for packaged startup, authentication, and restart. The Windows release workflow also verifies installation, the desktop shortcut, and uninstall.

### v1.2.0 — 2026-04-15

- **Batch operations:** floating batch action bar for multi-select archive, delete, and export
- **Auto-refresh:** background quota polling (configurable interval, persisted per session)
- **Quota alerts:** in-app alert banner when any account exceeds the configured usage threshold
- **Account groups:** create/rename/delete groups and filter the accounts list by group
- **Sort persistence:** account list sort order saved to `localStorage` across sessions
- **Local import (desktop):** Detects sessions from Gemini CLI, Codex, Zed, and Cursor on Windows.
- **UX fixes:** Edit button now scrolls-to and highlights the form panel; archived accounts show an inline banner with a one-click Unarchive button; the archived filter is now a visible toggle button; JSON import has smart provider matching by slug/name

### v1.1.0 — 2026-04-14

- **Security:** Fixed edge-layer route protection (proxy.ts convention), removed sensitive fields from login response, added HSTS header, improved cookie security, hardened decryptSecret, fixed tag filter to prevent pagination corruption, fixed public paths for password reset
- **UX:** Mobile menu close button now accessible, sticky header, full i18n for idle lock screen, login auto-detects Accept-Language, proper loading skeletons for all routes
- **Visual:** Premium card hover elevations, animated usage progress bars, pulsing critical badges, page-entry animations, polished 404 page with gradient number, smooth theme transition

### v1.0.0 — 2026-04-12

- Initial release.

## 👥 Authors

- [Alex Brito](https://github.com/alexbritodev)
- [INformigados](https://github.com/informigados)

## 📄 License

This project is licensed under the [MIT License](LICENSE).
