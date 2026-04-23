const INFLUENCE_LABELS = {
    physical: "Physical",
    social: "Social",
    economic: "Economic",
    informational: "Informational",
    military: "Military",
    symbolic: "Symbolic",
    temporal: "Temporal"
};

function describeInspect(payload) {
    if (payload == null) return "";
    if (typeof payload === "string") return payload;
    // try common keys first
    const text = payload.description
        ?? payload.summary
        ?? payload.text
        ?? payload.narrative
        ?? null;
    if (text) return text;
    // fall back to pretty JSON
    try { return JSON.stringify(payload, null, 2); }
    catch (_) { return String(payload); }
}

export class AffordancesDialog extends Application {

    static get defaultOptions() {
        return foundry.utils.mergeObject(super.defaultOptions, {
            id: "ofm-items-affordances",
            title: "Affordances",
            template: "modules/ofm-items/templates/affordances.html",
            classes: ["ofm-items", "ofm-items-affordances"],
            width: 540,
            height: "auto",
            resizable: true
        });
    }

    constructor(params, client, options = {}) {
        super(options);
        this.params = params;
        this.client = client;
        this.state = { loading: true };
    }

    getData() {
        const p = this.params;
        const s = this.state;
        const items = (s.influence?.items ?? []).map((item, i) => ({
            index: i,
            source: item.source,
            type: item.influence_type,
            typeLabel: INFLUENCE_LABELS[item.influence_type] ?? item.influence_type,
            intensity: typeof item.intensity === "number" ? item.intensity.toFixed(2) : "",
            propagation: Array.isArray(item.propagation_mechanism) ? item.propagation_mechanism.join(", ") : "",
            affected: Array.isArray(item.affected_entities) ? item.affected_entities.join(", ") : "",
            raw: item
        }));
        return {
            params: p,
            loading: s.loading,
            error: s.error,
            inspectText: describeInspect(s.inspect),
            inspectError: s.inspectError,
            influenceSummary: s.influence?.summary ?? "",
            influenceError: s.influenceError,
            items,
            hasItems: items.length > 0
        };
    }

    async load() {
        const { world, objectId, perspective, context } = this.params;
        if (!world || !objectId) {
            this.state = { loading: false, error: game.i18n.localize("ofm-items.errors.missingTarget") };
            return this.render(false);
        }
        this.state = { loading: true };
        this.render(false);

        const [inspect, influence] = await Promise.allSettled([
            this.client.inspect(world, objectId, { perspective, context }),
            this.client.influenceInspector(world, { target: objectId })
        ]);

        this.state = {
            loading: false,
            inspect: inspect.status === "fulfilled" ? inspect.value : null,
            inspectError: inspect.status === "rejected" ? String(inspect.reason?.message ?? inspect.reason) : null,
            influence: influence.status === "fulfilled" ? influence.value : null,
            influenceError: influence.status === "rejected" ? String(influence.reason?.message ?? influence.reason) : null
        };
        this.render(false);
    }

    activateListeners(html) {
        super.activateListeners(html);
        const root = html[0] ?? html;
        root.querySelectorAll(".ofm-items-affordance").forEach((el) => {
            el.addEventListener("click", () => {
                const i = Number(el.dataset.index);
                const item = this.state.influence?.items?.[i];
                if (!item) return;
                Hooks.callAll("ofmItemsAffordanceUse", {
                    world: this.params.world,
                    objectId: this.params.objectId,
                    perspective: this.params.perspective,
                    context: this.params.context,
                    item
                });
            });
        });
    }
}
