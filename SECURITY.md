# 🔐 Security Policy

## 📌 Scope

This repository contains a local-first system that handles sensitive data (credentials, secrets, and audit traces). Security is a mandatory requirement.

## 🛡️ Supported Versions

| Version | Security support |
| --- | --- |
| `main` | ✅ Active |
| Legacy branches | ⚠️ Not guaranteed |

The current Windows download and its SHA-256 checksum are available on the [latest release page](https://github.com/informigados/multi-account-ai-control/releases/latest). The setup executable is unsigned. The checksum lets you compare the downloaded file with the artifact published on the release page.

## 🚨 Reporting a Vulnerability

If you discover a vulnerability:

1. **Do not open a public issue** with exploitable details.
2. Submit the report through [GitHub private vulnerability reporting](https://github.com/informigados/multi-account-ai-control/security/advisories/new).
3. Provide reproduction steps, impact, and possible mitigations.

## ⏱️ Response Process

- Initial triage: within 48-72 hours after report receipt
- Severity classification: based on impact and exploitability
- Fixing: prioritized by risk level
- Disclosure: coordinated after a patch is available

## ✅ Contributor Security Best Practices

- Never commit real secrets (`.env`, tokens, keys).
- Keep server-side validation with Zod.
- Preserve CSRF protection on mutable endpoints.
- Ensure sensitive data does not leak into logs/responses.
- Update security-related tests when touching critical flows.

## 🔒 Current Controls (summary)

- Password hashing with `bcrypt`
- `AES-256-GCM` encryption for secrets and backup artifacts
- HMAC-SHA256-signed sessions stored in HTTP-only cookies
- CSRF checks on protected state-changing routes
- Re-authentication required to reveal secrets
- Single-use recovery codes and expiring email reset links. Successful password recovery invalidates previous sessions.
- Audit logging for critical operations

The Windows desktop app runs its service on the local loopback interface and stores the database and keys in the current user's application data directory. Treat both as sensitive. Restoring an encrypted backup requires the original encryption key.
