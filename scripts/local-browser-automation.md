# Local Browser Automation Plan

This plugin should manage Google Maps lists locally without requiring Google Cloud, API keys, billing, or separate registration.

## Preferred Mechanism

Use a persistent local browser profile that is already signed in to the user's Google account, then automate the Google Maps web UI.

Default profile path:

`~/.codex-google-maps-profile`

First run:

1. Run `npm run maps -- openForSignIn`.
2. Sign in to Google Maps in the Chrome or Edge window that opens.
3. Leave that profile signed in for future plugin calls.
4. Run list operations only after the signed-in profile is ready.

If Google shows "This browser or app may not be secure", close that browser and rerun the current version of `openForSignIn`. The plugin now launches real local Chrome/Edge with remote debugging instead of Playwright's bundled Chromium for visible signed-in workflows.

Core operations:

- Open `https://www.google.com/maps/search/?api=1&query=<encoded query>` for no-key place lookup.
- Prefer a user-provided Google Maps URL when available.
- Use the Maps side panel to click `Save`, select an existing list, or create a new list.
- Navigate to `Saved` / list pages for auditing and removals.
- Confirm ambiguous search results before saving.

## Why Not the Maps API

Google Maps URLs do not require an API key and can launch searches, directions, maps, and place views, but they do not mutate saved lists.

The Places APIs are useful for location lookup, but they are not personal Google Maps account APIs and do not provide saved-list management by themselves.

## Implementation Notes

- Browser automation should be slow and observable enough to survive UI changes.
- Prefer accessible labels and visible text over brittle CSS class names.
- Keep a dry-run mode for batch operations.
- For destructive operations, require explicit user confirmation.
- Record successful changes in the final response, not in persistent local logs.
