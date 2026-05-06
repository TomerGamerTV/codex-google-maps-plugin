---
name: google-maps-lists
description: Manage Google Maps saved lists, list planning, place lookup, and saved-location workflows through user-authorized Google Maps access.
---

# Google Maps Lists

Use this skill when the user asks Codex to manage Google Maps saved places or lists, including creating lists, adding places to lists, removing places, auditing list contents, deduplicating saved places, or planning batches of locations.

## Supported User Goals

- Create a new Google Maps saved list with a clear name and optional description.
- Add one or more locations to an existing saved list.
- Find places by name, address, coordinates, URL, or rough description before saving them.
- Disambiguate multiple matching locations before changing the user's account.
- Remove locations from a saved list when the user explicitly asks.
- Compare saved lists, detect likely duplicates, and propose cleanup steps.
- Prepare trip, food, errands, work, or neighborhood lists from free-form user input.
- Batch-add places only after a dry-run preview unless the user explicitly requested immediate changes.

## Operating Rules

- Treat Google Maps saved lists as user account data. Do not create, delete, rename, or mutate list items unless the user requested that change.
- Before saving an ambiguous place, confirm the exact candidate using details such as address, city, country, rating, category, or Google Maps URL.
- Prefer stable Google Maps place identifiers or canonical Google Maps URLs over plain names when tracking intended locations.
- If the user provides a Google Maps URL, use it as the primary source for the place identity.
- If only a place name is provided, resolve it with an available Places-capable tool before attempting to save it.
- Batch operations should present a concise preview when the result could affect many saved items.
- Keep private list names and saved locations out of logs, generated files, and responses unless needed to complete the requested action.

## Local Integration Strategy

Prefer a local browser automation workflow when the user wants to avoid API registration, billing, or Google Cloud setup.

Use the best available option in this order:

1. A local browser automation session already authenticated as the user in Google Maps.
2. Google Maps URLs for no-key search, directions, map, and place-page navigation.
3. A dedicated Google Maps app connector or MCP server if the user later chooses to install or build one.
4. A user-approved export/import or manual workflow when direct account mutation is unavailable.

Google Maps Platform Places APIs can help resolve locations, Place IDs, addresses, and Google Maps links, but they require Google Cloud setup for most production use and should not be treated as sufficient account access for editing a user's personal saved lists.

## Workflow

1. Identify the intended operation: create list, add places, remove places, rename list, audit list, or plan changes.
2. Check whether a local authenticated browser session for Google Maps is available.
3. Resolve each place to a stable identity using Google Maps URLs, visible Maps search results, Place IDs, or addresses.
4. Ask a targeted clarification only for ambiguous list names, ambiguous places, destructive changes, or missing account access.
5. Apply the requested changes through the authenticated tool.
6. Report exactly what changed and call out any skipped or unresolved places.

## Available Local Tools

- `open_for_sign_in`: open the persistent Chrome/Edge profile for Google sign-in.
- `check_browser`: verify Google Maps opens without mutating account data.
- `open_search`: open a Maps search or URL.
- `create_list`: create a saved list by saving a seed place.
- `add_place_to_list`: save one place to a list.
- `remove_place_from_list`: remove one place from a list.
- `batch_add_places_to_list`: preview or run a batch add.
- `open_saved_lists`: open the user's saved lists page.
- `audit_visible_saved_lists`: return visible saved-list page text for planning.

## Clarification Triggers

- More than one likely place matches the user's description.
- The destination list name does not exist or multiple lists have similar names.
- The user asks to delete a list, clear a list, remove many items, or perform a broad cleanup.
- No authenticated Google Maps account access is available.

## Starter Examples

- "Create a list called Tokyo ramen and add these places."
- "Add this Google Maps URL to my Favorites."
- "Make a new list for my Prague trip and save the museums from this itinerary."
- "Find duplicates in my Want to go list."
- "Remove closed places from my lunch spots list."
