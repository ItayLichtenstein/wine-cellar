# Security

## Reporting a vulnerability

Please do not describe a vulnerability in a public issue. Report it privately through GitHub:
open the **Security** tab of this repository and press **Report a vulnerability**.
Include the steps to reproduce and what an attacker could reach.

This is a personal portfolio project, so there is no bug bounty, but every report is read and answered.

## How the app is protected

Authorization is enforced in Postgres with Row Level Security and checked by pgTAP tests on every change.
The full checklist is in [`docs/security.md`](docs/security.md) (in Hebrew).
