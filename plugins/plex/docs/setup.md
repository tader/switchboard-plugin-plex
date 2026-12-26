---
title: Connecting Plex
services: [plex]
---

# Connecting Plex

Use Switchboard with isolated device pairing. For Plex account access only, leave the server list empty and clear both optional network permissions. Switchboard signs in at `https://plex.tv`. The plugin receives the account UUID, username, email, avatar URL and any selected server name. Switchboard keeps the pairing code, client identifier and tokens.

## Choosing a media server

An administrator can enter up to 16 exact public HTTPS origins in **Approved HTTPS servers**. Include any nonstandard port and omit paths and trailing slashes. The separate **internet** and **local** grants let users choose other public HTTPS servers or local network servers. Prefer HTTPS. A local HTTP server receives credentials and media data in plain text.

In **Connections**, choose **Sign in with Plex**, **Sign in with a code** or **Plex token**. Select the appropriate **Server access** option. For a device code, open [Plex Link](https://plex.tv/link) and enter the displayed code.

For automatic discovery, leave **Server URL** empty. Switchboard checks eligible Plex servers from your account using the token supplied in the registry. Owned servers and direct, secure addresses have priority. If no server responds, the connection uses your account only. Reconnect and specify a server URL if needed.

Only enter a manual server URL you trust. When Plex supplies no matching server token, Switchboard uses your account token for this address. Requests to other public HTTPS subdomains of `plex.tv` and `plex.direct` require both the internet grant and your separate approval to send your account token. Leave this option off unless needed.

## Upgrading

Keep existing connections and back up your data directory and encryption key. Approve access on the upgraded instance. For offline migration, use the device UUID from `plugin-data/plex/client-id` in the old data directory. Keep the existing method (`plex`, `link` or `token`) and server URL, or `https://plex.tv` for account-only access. Select the matching network mode. Switchboard retains the account and server tokens separately. Extra subdomains remain disabled until you approve them when reconnecting.
