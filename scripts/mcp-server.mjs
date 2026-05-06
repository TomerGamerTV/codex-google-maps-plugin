import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runGoogleMapsAutomation } from "./google-maps-automation.mjs";

const server = new McpServer({
  name: "google-maps",
  version: "0.1.0"
});

const browserOptions = {
  profileDir: z.string().optional(),
  cdpPort: z.number().int().optional(),
  headless: z.boolean().optional(),
  captureError: z.boolean().optional(),
  screenshotDir: z.string().optional(),
  allowCreateList: z.boolean().optional()
};

function asText(result) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(result, null, 2)
      }
    ]
  };
}

function asError(error) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: error.stack || error.message || String(error)
      }
    ]
  };
}

function registerAutomationTool(name, config, action) {
  server.registerTool(name, config, async (input) => {
    try {
      return asText(await runGoogleMapsAutomation(action, input));
    } catch (error) {
      return asError(error);
    }
  });
}

registerAutomationTool(
  "check_browser",
  {
    title: "Check Google Maps browser automation",
    description: "Open Google Maps locally and close it without changing account data.",
    inputSchema: {
      profileDir: z.string().optional(),
      cdpPort: z.number().int().optional(),
      useRealChrome: z.boolean().optional(),
      headless: z.boolean().optional()
    }
  },
  "checkBrowser"
);

registerAutomationTool(
  "open_for_sign_in",
  {
    title: "Open Google Maps for sign-in",
    description: "Open a persistent local Chrome or Edge profile on Google Maps so the user can sign in without API keys.",
    inputSchema: {
      profileDir: z.string().optional(),
      cdpPort: z.number().int().optional()
    }
  },
  "openForSignIn"
);

registerAutomationTool(
  "open_search",
  {
    title: "Open Google Maps search",
    description: "Open a no-key Google Maps URL search for a place, address, coordinates, or Google Maps URL.",
    inputSchema: {
      query: z.string().optional(),
      place: z.string().optional(),
      profileDir: z.string().optional(),
      cdpPort: z.number().int().optional(),
      headless: z.boolean().optional()
    }
  },
  "openSearch"
);

registerAutomationTool(
  "create_list",
  {
    title: "Create Google Maps list",
    description: "Create a Google Maps saved list through the signed-in browser UI. Google Maps creates lists while saving a place, so a seed place is used.",
    inputSchema: {
      listName: z.string(),
      seedPlace: z.string().optional(),
      ...browserOptions
    }
  },
  "createList"
);

registerAutomationTool(
  "add_place_to_list",
  {
    title: "Add place to Google Maps list",
    description: "Search for a place or open a Google Maps URL, click Save, then select or create a saved list.",
    inputSchema: {
      listName: z.string(),
      place: z.string(),
      ...browserOptions
    }
  },
  "addPlaceToList"
);

registerAutomationTool(
  "remove_place_from_list",
  {
    title: "Remove place from Google Maps list",
    description: "Search for a place or open a Google Maps URL, click Save, then unselect the requested saved list.",
    inputSchema: {
      listName: z.string(),
      place: z.string(),
      ...browserOptions
    }
  },
  "removePlaceFromList"
);

registerAutomationTool(
  "batch_add_places_to_list",
  {
    title: "Batch add places to Google Maps list",
    description: "Add many places to a saved list. Defaults to dry-run so the caller can preview before account changes.",
    inputSchema: {
      listName: z.string(),
      places: z.array(z.string()).min(1),
      dryRun: z.boolean().optional(),
      failFast: z.boolean().optional(),
      ...browserOptions
    }
  },
  "batchAddPlacesToList"
);

registerAutomationTool(
  "open_saved_lists",
  {
    title: "Open Google Maps saved lists",
    description: "Open the user's Google Maps saved-lists page in the local signed-in browser.",
    inputSchema: {
      profileDir: z.string().optional(),
      cdpPort: z.number().int().optional(),
      headless: z.boolean().optional()
    }
  },
  "openSavedLists"
);

registerAutomationTool(
  "audit_visible_saved_lists",
  {
    title: "Audit visible Google Maps saved lists",
    description: "Open the saved-lists page and return visible text for review, dedupe planning, and manual cleanup guidance.",
    inputSchema: {
      profileDir: z.string().optional(),
      cdpPort: z.number().int().optional(),
      headless: z.boolean().optional()
    }
  },
  "auditVisibleSavedLists"
);

const transport = new StdioServerTransport();
await server.connect(transport);
