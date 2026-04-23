import { GaiaClient } from "./gaia-client.js";
import { AffordancesDialog } from "./affordances-dialog.js";

const MODULE_ID = "ofm-items";
const DEFAULT_GAIA_BASE = "https://api.gaia.fantasymaps.org";

function ofmFlags(scene) {
    const f = scene?.flags ?? {};
    const n = f.ofm ?? {};
    return {
        world: n.world ?? f.ofmWorld ?? null,
        bbox: n.bbox ?? f.ofmBbox ?? null,
        context: n.context ?? null
    };
}

function resolvePerspective() {
    const controlled = canvas?.tokens?.controlled?.[0];
    if (controlled?.actor?.name) return controlled.actor.name;
    const character = game.user?.character;
    if (character?.name) return character.name;
    return game.settings.get(MODULE_ID, "DEFAULT_PERSPECTIVE") || "Human adult";
}

function resolveContext(scene) {
    const sceneCtx = ofmFlags(scene).context;
    if (sceneCtx) return sceneCtx;
    return game.settings.get(MODULE_ID, "DEFAULT_CONTEXT") || "generic";
}

function getClient() {
    const base = game.settings.get(MODULE_ID, "GAIA_BASE_URL") || DEFAULT_GAIA_BASE;
    return new GaiaClient(base);
}

function resolveFromToken(token) {
    const doc = token.document ?? token;
    const scene = doc.parent ?? canvas.scene;
    const flags = ofmFlags(scene);
    const objectId =
        doc.flags?.ofm?.objectId ??
        doc.actor?.flags?.ofm?.objectId ??
        doc.flags?.[MODULE_ID]?.objectId ??
        null;
    return {
        world: flags.world,
        objectId,
        perspective: resolvePerspective(),
        context: resolveContext(scene),
        source: { type: "token", tokenId: doc.id }
    };
}

function resolveFromGhost(payload) {
    return {
        world: payload.world,
        objectId: payload.id,
        perspective: resolvePerspective(),
        context: resolveContext(payload.scene),
        source: { type: "ghost", ghostId: payload.id, attrs: payload.attrs }
    };
}

async function openAffordances(params) {
    if (!params.world) {
        ui.notifications.warn(game.i18n.localize("ofm-items.errors.noWorld"));
        return;
    }
    if (!params.objectId) {
        ui.notifications.warn(game.i18n.localize("ofm-items.errors.noObjectId"));
        return;
    }
    const dialog = new AffordancesDialog(params, getClient());
    dialog.render(true);
    await dialog.load();
    return dialog;
}

function registerSettings() {
    game.settings.register(MODULE_ID, "GAIA_BASE_URL", {
        name: "Gaia Base URL",
        hint: "HTTPS endpoint of the Gaia world server.",
        scope: "world",
        config: true,
        type: String,
        default: DEFAULT_GAIA_BASE
    });
    game.settings.register(MODULE_ID, "DEFAULT_PERSPECTIVE", {
        name: "Default Perspective",
        hint: "Fallback when no actor is controlled or assigned to the user.",
        scope: "world",
        config: true,
        type: String,
        default: "Human adult"
    });
    game.settings.register(MODULE_ID, "DEFAULT_CONTEXT", {
        name: "Default Context",
        hint: "Fallback when a scene has no flags.ofm.context set.",
        scope: "world",
        config: true,
        type: String,
        default: "generic"
    });
}

function addTokenHUDButton(hud, html) {
    if (!game.user.isGM && !game.settings.get(MODULE_ID, "GAIA_BASE_URL")) return;
    const root = html[0] ?? html;
    const col = root.querySelector(".col.left") ?? root.querySelector(".left");
    if (!col) return;

    const btn = document.createElement("div");
    btn.className = "control-icon ofm-items-hud-btn";
    btn.title = game.i18n.localize("ofm-items.hud.tooltip");
    btn.innerHTML = '<i class="fas fa-hand-sparkles"></i>';
    btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const token = hud.object;
        if (!token) return;
        const params = resolveFromToken(token);
        await openAffordances(params);
    });
    col.appendChild(btn);
}

function wireGhostClickIntegration() {
    const sw = game.modules.get("ofm-shared-world");
    if (!sw?.active) return;
    Hooks.on("ofmSharedWorldGhostClick", async (payload) => {
        const params = resolveFromGhost(payload);
        await openAffordances(params);
    });
}

Hooks.once("init", () => registerSettings());

Hooks.once("ready", () => {
    wireGhostClickIntegration();

    const mod = game.modules.get(MODULE_ID);
    if (mod) {
        mod.api = {
            GaiaClient,
            getClient,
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
