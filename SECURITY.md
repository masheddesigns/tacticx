# Security Policy

## Supported Versions

The following versions of **TacticX** are currently supported with security updates:

| Version | Supported          |
| ------- | ------------------ |
| 2.6.x   | :white_check_mark: |
| 2.5.x   | :white_check_mark: |
| < 2.5   | :x:                |

## Reporting a Vulnerability

If you discover a security vulnerability in **TacticX** (including the FastAPI backend, prediction/ingestion pipelines, or React/Vite frontend), please **do not** open a public GitHub issue.

Instead, report it privately using one of the following:

1. **GitHub Private Vulnerability Reporting:** Submit a report via the **Security → Advisories → Report a vulnerability** tab on `https://github.com/masheddesigns/tacticx/security/advisories/new`.
2. **Direct Maintainer Contact:** Reach out directly to `@masheddesigns` on GitHub if private advisories are unavailable.

### What to Include
- A clear description of the vulnerability and potential impact
- Step-by-step instructions or a proof-of-concept to reproduce the issue
- Affected file paths, API endpoints, or configuration details

### What to Expect
- **Acknowledgment:** Within **48 hours** of your report
- **Triage & Assessment:** Within **5 business days**, we will confirm whether the issue is accepted or declined and share a remediation plan
- **Fix & Disclosure:** Accepted issues are patched on `main` and released in the next `2.6.x` update; we will credit you in the release notes unless you prefer to remain anonymous

## Scope & Out-of-Scope
- **In Scope:** Backend API routes, database/SQLite handling, environment/secret handling, authentication/access controls, and frontend XSS/CSRF/CSP issues.
- **Out of Scope:** Third-party upstream sports data providers (e.g., ESPN/FotMob public endpoints), rate-limiting on local development servers, or issues requiring physical access to a developer machine.
