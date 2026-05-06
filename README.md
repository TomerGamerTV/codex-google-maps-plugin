# Codex Google Maps Plugin

Local Google Maps saved-list automation for Codex. It uses a real local Chrome or Edge profile and the Google Maps web UI, so it does not require Google Cloud, Maps API keys, billing setup, or a registered Google app.

## What It Can Do

- Open Google Maps in a persistent browser profile for sign-in.
- Create saved lists by saving a seed place.
- Add a place or Google Maps URL to a saved list.
- Remove a place from a saved list.
- Batch-add places with dry-run preview by default.
- Batch-add refuses to create a missing list by default, so a typo does not create duplicate saved lists.
- Open and audit the visible saved-lists page.
- Capture optional screenshots when UI automation fails.

## Limitations

Google does not provide a simple public API for managing a user's personal Google Maps saved lists. This plugin automates the visible web UI instead. That keeps setup free and local, but it can break when Google changes labels, dialogs, or page structure.

Destructive workflows such as deleting entire lists or renaming lists are intentionally not automated yet. Use `open_saved_lists` for those flows and confirm them manually in the browser.

## Requirements

- Node.js 20 or newer.
- Google Chrome or Microsoft Edge installed.
- A Google account signed in through the plugin browser profile.

## Setup

```powershell
npm install
npx playwright install chromium
```

Open the sign-in browser:

```powershell
npm run maps -- openForSignIn
```

Sign in to Google Maps in the Chrome or Edge window that opens. Keep that profile signed in for future calls.

The default profile path is:

```text
~/.codex-google-maps-profile
```

## CLI Examples

Create a list:

```powershell
npm run maps -- createList '{"listName":"Example List","seedPlace":"Googleplex","headless":false}'
```

Add a place:

```powershell
npm run maps -- addPlaceToList '{"listName":"Example List","place":"Eiffel Tower","headless":false}'
```

Preview a batch:

```powershell
npm run maps -- batchAddPlacesToList '{"listName":"Paris","places":["Eiffel Tower","Louvre Museum"],"dryRun":true}'
```

Run a batch:

```powershell
npm run maps -- batchAddPlacesToList '{"listName":"Paris","places":["Eiffel Tower","Louvre Museum"],"dryRun":false,"headless":false}'
```

Remove a place from a list:

```powershell
npm run maps -- removePlaceFromList '{"listName":"Paris","place":"Eiffel Tower","headless":false}'
```

## MCP Tools

The plugin exposes these MCP tools:

- `check_browser`
- `open_for_sign_in`
- `open_search`
- `create_list`
- `add_place_to_list`
- `remove_place_from_list`
- `batch_add_places_to_list`
- `open_saved_lists`
- `audit_visible_saved_lists`

## Privacy

This plugin runs locally. It does not use a Google Maps API key and does not send saved-list data to a server owned by this repository. Browser automation sees whatever is visible in your Google Maps page, so only run it in environments and Codex sessions you trust.
