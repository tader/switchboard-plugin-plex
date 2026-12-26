# Plex

Plex accounts and Plex Media Servers.

Maintained independently from [Switchboard](https://github.com/tader/switchboard).

## Installation

Open **Plugins → Community** in Switchboard and install **Plex**. Alternatively use **Install from GitHub** with repository `tader/switchboard-plugin-plex` and path `plugins/plex`. Review account and server access before approving installation.

Read [Connecting Plex](plugins/plex/docs/setup.md) for network permissions, pairing, automatic discovery and migrating existing connections. Back up your instance before upgrading. Each new connection gets its own client identifier. Migrated connections can retain the original installation identifier.

## Development

Use Node.js 24 or newer. Run `npm ci`, `npm run check` and `npm test`. Run `SWITCHBOARD_CORE=../switchboard node scripts/upgrade.mjs` to rehearse all three sign-in methods, using local Git history, synthetic account and server tokens, and a temporary Switchboard database.

## Releases

Release-please opens version and changelog pull requests from Conventional Commits. Merge the release PR to publish its tag and GitHub release. Plugin manifests are updated with their package versions. Family repositories maintain an independent version for each plugin.
