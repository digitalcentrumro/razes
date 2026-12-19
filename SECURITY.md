# Security

## Reporting a vulnerability

Please report security problems privately to **contact@digitalcentrum.ro**, not in a public issue. Include what you found, how to reproduce it and which version you used. We answer within a few working days and credit you in the release notes if you wish.

## What Răzeș does

- Runs on the commons' own computer or server: no data is sent to the developers or to third parties.
- The only outside requests, both optional: the leaked-password check (k-anonymity, `api.pwnedpasswords.com`; `PASSWORD_BREACH_CHECK=off`) and the "new version" check (`api.github.com`; `RAZES_UPDATE_CHECK=off`).
- Passwords of at least 10 characters, checked against known leaks; optional two-step sign-in (authenticator app); sign-in rate limits; sessions signed with a key generated per installation.
- Registration closes after the first account: new accounts come from invitation links.
- A strict Content Security Policy (scripts only with a per-request nonce), no framing, `noindex` on every page.
- On a local network the connection is plain http; for access from the internet, put Răzeș behind https (see `docs/deployment`).

## Supported versions

Security fixes go into the latest release. Update with the newest installer or image (see `docs/deployment`).
