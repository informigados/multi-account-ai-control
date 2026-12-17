# 🤝 Contributing Guide

Thank you for contributing to **Multi Account AI Control**.

## 🧭 Project Principles

- 🔒 Security first (no secret leakage)
- ✅ Quality enforced by tests and lint
- 🧩 Small, cohesive, review-friendly changes
- 📝 Documentation updated alongside code

## 🛠️ Quick Setup

1. Install Node.js 24 LTS and run `npm ci` from the repository root.
2. Copy both environment templates and configure the application keys and seed credentials as described in [Local Setup](README.md#2-configure-environment).
3. Prepare the database.
   - `npm run db:generate`
   - `npm run db:migrate`
   - `npm run db:seed`
4. Start the app.
   - `npm run dev`

## Windows desktop build and release

On Windows x64, install the Visual Studio C++ Build Tools and Windows SDK, the Rust MSVC toolchain, and `cargo-audit` (`cargo install cargo-audit --locked`). Install the npm dependencies and generate the Prisma client before packaging.

```powershell
npm ci
npm run db:generate
npm run desktop:preflight
npm run desktop:release
```

The release command checks production npm dependencies and the Windows Rust target, runs lint and the critical tests, builds the app, and verifies that the packaged runtime supports first launch and restart. Find the NSIS setup executable, SHA-256 checksum, and manifest under `releases/desktop/`.

The [Windows desktop release workflow](.github/workflows/windows-desktop.yml) checks installation, startup, and desktop shortcut creation and removal before publishing the installer. Its publish steps use the source at the matching `v<version>` tag. Include user-facing changes in the [README changelog](README.md#-changelog).

## 🌱 Contribution Flow

1. Create a branch from `main`.
2. Implement your change with tests.
3. Run local validation.
4. Open a PR with a clear description and checklist.

## 🧪 Required PR Checklist

- [ ] `npm run lint` passes with no errors
- [ ] `npm run typecheck` passes
- [ ] `npm run test:critical` passes
- [ ] `npm run build` passes
- [ ] Documentation updated (`README`, `CONTRIBUTING`, `SECURITY` when applicable)
- [ ] No secrets, tokens, or sensitive data committed

## 🧱 Code Standards

- Strict TypeScript with clear typing
- Server-side validation with Zod
- CSRF protection on mutable endpoints
- Consistent success/error feedback in UI
- No API contract breaking changes without migration and documentation

## 📝 Commit Messages (recommended)

Suggested format:

- `feat: ...`
- `fix: ...`
- `refactor: ...`
- `test: ...`
- `documentation: ...`
- `chore: ...`

Examples:

- `feat: add cursor pagination to providers API`
- `fix: harden backup restore validation`
- `documentation: update API reference for imports history endpoint`

## 🔍 Pull Request Content

Include the following in each PR:

- Change objective
- Exact scope of what was modified
- Risks and expected impact
- Validation evidence (lint/test/build)
- Screenshots/GIFs for visual changes

## 🚫 PRs We Do Not Accept

- Critical-flow code without tests
- Security-related changes without impact review
- API-breaking changes without migration/documentation
- Versioned sensitive data
