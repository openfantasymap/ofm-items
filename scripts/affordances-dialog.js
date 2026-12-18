// The affordances window: what an object is, and what can be done with it here.
// ApplicationV2 (Foundry v12 and v13).

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const TYPES = ["physical", "social", "economic", "informational", "military", "symbolic", "temporal"];
const L = (k, d) => (d ? game.i18n.format(`OFMITEMS.${k}`, d) : game.i18n.localize(`OFMITEMS.${k}`));

function describeInspect(payload) {
    if (payload == null) return "";
    if (typeof payload === "string") return payload;
    const text = payload.description ?? payload.summary ?? payload.text ?? payload.narrative ?? null;
    if (text) return text;
    try { return JSON.stringify(payload, null, 2); } catch (_) { return String(payload); }
}

export function errorText(err) {
    const code = err?.code ?? "server";
    const key = `OFMITEMS.Error.${code}`;
    let url = err?.url ?? "";
    try { url = new URL(url).origin; } catch (_) { /* keep it */ }
    return game.i18n.has(key) ? game.i18n.format(key, { url, status: err?.status ?? "" }) : String(err?.message ?? err);
}

export class AffordancesDialog extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: "ofm-items-affordances-{id}",
        classes: ["ofm-items", "ofm-items-affordances"],
        window: { title: "OFMITEMS.Dialog.title", icon: "fas fa-hand-sparkles", resizable: true },
        position: { width: 540, height: "auto" },
        actions: {
            use: AffordancesDialog.#onUse,
            retry: AffordancesDialog.#onRetry
        }
    };

    static PARTS = { main: { template: "modules/ofm-items/templates/affordances.hbs" } };

    constructor(params, client, options = {}) {
        super(options);
        this.params = params;
        this.client = client;
        this.view = { loading: true };
    }

    async _prepareContext() {
        const s = this.view;
        const items = (s.influence?.items ?? []).map((item, i) => ({
            index: i,
            source: item.source,
            type: TYPES.includes(item.influence_type) ? item.influence_type : "other",
            typeLabel: TYPES.includes(item.influence_type) ? L(`Type.${item.influence_type}`) : (item.influence_type ?? ""),
            intensity: typeof item.intensity === "number" ? item.intensity.toFixed(2) : "",
            propagation: Array.isArray(item.propagation_mechanism) ? item.propagation_mechanism.join(", ") : "",
            affected: Array.isArray(item.affected_entities) ? item.affected_entities.join(", ") : ""
        }));
        const bothFailed = !s.loading && s.inspectError && s.influenceError;
        return {
            params: this.params,
            loading: s.loading,
            error: s.error,
            down: bothFailed ? s.inspectError : null,
            inspectText: describeInspect(s.inspect),
            inspectError: bothFailed ? null : s.inspectError,
            influenceSummary: s.influence?.summary ?? "",
            influenceError: bothFailed ? null : s.influenceError,
            items,
            hasItems: items.length > 0,
            empty: !s.loading && !bothFailed && !items.length && !describeInspect(s.inspect)
        };
    }

    async load() {
        const { world, objectId, perspective, context } = this.params;
        if (!world || !objectId) {
            this.view = { loading: false, error: L("Error.missingTarget") };
            return this.render({ force: true });
        }
        this.view = { loading: true };
        await this.render({ force: true });
        const [inspect, influence] = await Promise.allSettled([
            this.client.inspect(world, objectId, { perspective, context }),
            this.client.influenceInspector(world, { target: objectId })
        ]);
        this.view = {
            loading: false,
            inspect: inspect.status === "fulfilled" ? inspect.value : null,
            inspectError: inspect.status === "rejected" ? errorText(inspect.reason) : null,
            influence: influence.status === "fulfilled" ? influence.value : null,
            influenceError: influence.status === "rejected" ? errorText(influence.reason) : null
        };
        return this.render();
    }

    static #onUse(event, target) {
        const item = this.view.influence?.items?.[Number(target.dataset.index)];
        if (!item) return;
        Hooks.callAll("ofmItemsAffordanceUse", {
            world: this.params.world,
            objectId: this.params.objectId,
            perspective: this.params.perspective,
            context: this.params.context,
            actorId: this.params.actorId ?? null,
            tokenId: this.params.source?.tokenId ?? null,
            sceneId: this.params.sceneId ?? null,
            userId: game.user.id,
            item
        });
        ui.notifications.info(L("Dialog.used", { source: item.source ?? "" }));
    }

    static #onRetry() {
        this.load();
    }
}
