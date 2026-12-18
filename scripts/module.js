import { GaiaClient, GaiaError } from "./gaia-client.js";
import { AffordancesDialog, errorText } from "./affordances-dialog.js";

const MODULE_ID = "ofm-items";
const DEFAULT_GAIA_BASE = "https://api.gaia.fantasymaps.org";
const L = (k, d) => (d ? game.i18n.format(`OFMITEMS.${k}`, d) : game.i18n.localize(`OFMITEMS.${k}`));

/** The scene's world: Map Canvas 2 flags, else the 1.x ones. */
function ofmFlags(scene) {
    const f = scene?.flags ?? {};
    const v2 = f["ofm-map-canvas"] ?? {};
    const n = f.ofm ?? {};
    return {
        world: v2.world ?? n.world ?? f.ofmWorld ?? null,
        bbox: v2.bbox ?? n.bbox ?? f.ofmBbox ?? null,
        context: n.context ?? v2.context ?? null
    };
}

function perspectiveActor() {
    return canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
}

function resolvePerspective() {
    return perspectiveActor()?.name || game.settings.get(MODULE_ID, "DEFAULT_PERSPECTIVE") || "Human adult";
}

function resolveContext(scene) {
    return ofmFlags(scene).context || game.settings.get(MODULE_ID, "DEFAULT_CONTEXT") || "generic";
}

function getClient() {
    const base = game.settings.get(MODULE_ID, "GAIA_BASE_URL") || DEFAULT_GAIA_BASE;
    return new GaiaClient(base);
}

function resolveFromToken(token) {
    const doc = token.document ?? token;
    const scene = doc.parent ?? canvas.scene;
    const objectId = doc.flags?.ofm?.objectId ?? doc.actor?.flags?.ofm?.objectId ?? doc.flags?.[MODULE_ID]?.objectId ?? null;
    return {
        world: ofmFlags(scene).world,
        objectId,
        perspective: resolvePerspective(),
        context: resolveContext(scene),
        actorId: perspectiveActor()?.id ?? null,
        sceneId: scene?.id ?? null,
        source: { type: "token", tokenId: doc.id }
    };
}

function resolveFromGhost(payload) {
    return {
        world: payload.world,
        objectId: payload.id,
        perspective: resolvePerspective(),
        context: resolveContext(payload.scene),
        actorId: perspectiveActor()?.id ?? null,
        sceneId: payload.scene?.id ?? null,
        source: { type: "ghost", ghostId: payload.id, attrs: payload.attrs }
    };
}

async function openAffordances(params) {
    if (!params.world) {
        ui.notifications.warn(L("Error.noWorld"));
        return null;
    }
    if (!params.objectId) {
        ui.notifications.warn(L("Error.noObjectId"));
        return null;
    }
    const dialog = new AffordancesDialog(params, getClient());
    await dialog.load();
    return dialog;
}

function registerSettings() {
    const reg = (key, data) => game.settings.register(MODULE_ID, key, {
        name: `OFMITEMS.Settings.${key}.Name`, hint: `OFMITEMS.Settings.${key}.Hint`, scope: "world", config: true, type: String, ...data
    });
    reg("GAIA_BASE_URL", { default: DEFAULT_GAIA_BASE });
    reg("DEFAULT_PERSPECTIVE", { default: "Human adult" });
    reg("DEFAULT_CONTEXT", { default: "generic" });
}

/** The Token HUD button, only on tokens that point at a world object. */
function addTokenHUDButton(hud, html) {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const token = hud.object;
    const params = token ? resolveFromToken(token) : null;
    if (!root || !params?.objectId || root.querySelector(".ofm-items-hud-btn")) return;
    const col = root.querySelector(".col.left") ?? root.querySelector(".left");
    if (!col) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon ofm-items-hud-btn";
    btn.dataset.tooltip = L("Hud.tooltip");
    btn.setAttribute("aria-label", L("Hud.tooltip"));
    btn.innerHTML = '<i class="fas fa-hand-sparkles"></i>';
    btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await openAffordances(resolveFromToken(token));
    });
    col.appendChild(btn);
}

Hooks.once("init", () => registerSettings());

Hooks.once("ready", () => {
    if (game.modules.get("ofm-shared-world")?.active) {
        Hooks.on("ofmSharedWorldGhostClick", (payload) => openAffordances(resolveFromGhost(payload)));
    }
    const mod = game.modules.get(MODULE_ID);
    if (mod) {
        mod.api = {
            GaiaClient,
            GaiaError,
            getClient,
            errorText,
            open: openAffordances,
            resolveFromToken,
            resolveFromGhost,
            inspect: (world, objectId, opts) => getClient().inspect(world, objectId, opts),
            influenceInspector: (world, opts) => getClient().influenceInspector(world, opts),
            nearby: (world, opts) => getClient().nearby(world, opts),
            worldSettings: (world) => getClient().worldSettings(world)
        };
    }
});

Hooks.on("renderTokenHUD", addTokenHUDButton);
