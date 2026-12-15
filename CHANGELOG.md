# Changelog

## 0.1.4 (2026-12-15)

- The version in `package.json` on `main` now matches the version on npm. The publish workflow no longer sets the version at publish time; it checks that the release tag matches `package.json` and stops if they differ.
- README: a worked example (daily Slack digest of unsolved conversations) with sample output.
- No changes to the node or credential.

## 0.1.3 (2026-12-13)

- First version live on npm, published from GitHub Actions through npm trusted publishing with provenance. No code changes from 0.1.1.

## 0.1.2 (2026-12-13)

- Published from GitHub Actions through npm trusted publishing (OIDC), with provenance. No code changes from 0.1.1.

## 0.1.1 (2026-12-13)

First release on npm.

- Read conversations (sessions) with transcripts, appointments, leads and analytics with a Peeve personal token.
- Get Many operations page through results, with Return All or a Limit, and Peeve's filters.
- Waits and retries on rate limits and brief outages; every error carries Peeve's request ID.
- Usable as an AI agent tool.

Appointment: Get and the Analytics Overview, Report, Churn and Page Stats operations answer "not available on the Peeve API yet" until Peeve ships those endpoints.

0.1.0 was tagged but never published.
