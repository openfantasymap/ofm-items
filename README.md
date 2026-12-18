![](https://img.shields.io/badge/Foundry-v12--v13-informational)

# FantasyMaps Items — Affordances

_"Given this object and where we are, what can I do with it?"_

A thin Foundry client for the [Gaia world server](https://api.gaia.fantasymaps.org/openapi.json). When you click an object — either a local Foundry token or a live ghost from [`ofm-shared-world`](https://github.com/openfantasymap/ofm-shared-world) — the module resolves the triple `{world, perspective, context}` from the scene + your character + the module settings, asks Gaia for the object's description and its influence breakdown, and shows the result as a clickable list of affordances.

## Entry points

| Trigger | Source |
| --- | --- |
| **Token HUD button** (hand-sparkles icon) | `renderTokenHUD` adds it in the left column of tokens tied to a world object (`flags.ofm.objectId`) |
| **Ghost click** | If `ofm-shared-world` is active and a ghost has `attrs.interactive = true`, clicking it opens the same dialog via `ofmSharedWorldGhostClick` |
| **Macro** | `game.modules.get("ofm-items").api.open({ world, objectId, perspective, context })` |

## Resolution rules

- `world` ← `scene.flags.ofm-map-canvas.world` (Map Canvas 2), else `scene.flags.ofm.world` or the legacy `scene.flags.ofmWorld`.
- `objectId`:
  - Token: `token.flags.ofm.objectId` → `actor.flags.ofm.objectId` → `token.flags.ofm-items.objectId`.
  - Ghost: the geomqtt `id` from the payload.
- `perspective`: currently-controlled token's actor name → your user's assigned character → the `DEFAULT_PERSPECTIVE` setting (default `"Human adult"`).
- `context`: `scene.flags.ofm.context` → `DEFAULT_CONTEXT` setting (default `"generic"`).

## API calls

On open, the dialog fires two Gaia requests in parallel:

- `GET /{world}/inspect?obj=<id>&perspective=<>&context=<>` — free-form description.
- `POST /{world}/tools/influence_inspector` body `{ target, radius_m }` — list of `InfluenceItem`s (one affordance per influence channel).

Each affordance row is clickable and fires the hook:

```js
Hooks.on("ofmItemsAffordanceUse", ({ world, objectId, perspective, context, item }) => {
    // item = InfluenceItem from the Gaia schema
    // do something with it (chat card, automation, further Gaia call, …)
});
```

This module doesn't implement any *effect* — other OFM modules (or your macros) pick the hook up and decide how the affordance plays out.

## Settings

| Setting | Purpose |
| --- | --- |
| Gaia Base URL | HTTPS endpoint of the Gaia world server (default `https://api.gaia.fantasymaps.org`) |
| Default Perspective | Fallback when no actor is controlled |
| Default Context | Fallback when the scene has no `flags.ofm.context` |

## Public API

`game.modules.get("ofm-items").api`:

| Member | |
| --- | --- |
| `GaiaClient` | Class — constructor takes a base URL |
| `getClient()` | Returns a `GaiaClient` bound to the configured base URL |
| `open(params)` | Opens the affordance dialog; `params = { world, objectId, perspective, context }` |
| `resolveFromToken(token)` / `resolveFromGhost(payload)` | Helpers for the two entry points |
| `inspect`, `influenceInspector`, `nearby`, `worldSettings` | Thin passthroughs to the Gaia endpoints |

## Compatibility

- Foundry **v12 – v13** (the dialog is an ApplicationV2).
- When Gaia does not answer, the dialog says so (with Try again) instead of showing raw HTTP errors. English and Italian.
- `ofmItemsAffordanceUse` carries `actorId`, `tokenId`, `sceneId` and `userId` with the item, so Tabula (or a macro) can log who used what.
- Optional runtime integration with `ofm-shared-world`; works standalone without it.
