export class GaiaClient {
    constructor(baseUrl) {
        this.base = String(baseUrl ?? "").replace(/\/+$/, "");
    }

    _url(world, path, query) {
        const qs = query ? `?${new URLSearchParams(query)}` : "";
        return `${this.base}/${encodeURIComponent(world)}${path}${qs}`;
    }

    async _get(url) {
        const res = await fetch(url, { headers: { accept: "application/json" } });
        if (!res.ok) throw new Error(`Gaia ${res.status} ${url}`);
        return res.json();
    }

    async _post(url, body) {
        const res = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error(`Gaia ${res.status} ${url}`);
        return res.json();
    }

    // GET /{world}/inspect?obj=&perspective=&context=
    async inspect(world, objectId, { perspective = "Human adult", context = "generic" } = {}) {
        return this._get(this._url(world, "/inspect", { obj: objectId, perspective, context }));
    }

    // POST /{world}/tools/influence_inspector
    async influenceInspector(world, { target, radius_m = 250, channels, faction_id, time_context, facts } = {}) {
        const body = { target, radius_m };
        if (channels?.length) body.channels = channels;
        if (faction_id) body.faction_id = faction_id;
        if (time_context) body.time_context = time_context;
        if (facts?.length) body.facts = facts;
        return this._post(this._url(world, "/tools/influence_inspector"), body);
    }

    // GET /{world}/world/settings
    async worldSettings(world) {
        return this._get(this._url(world, "/world/settings"));
    }

    // GET /{world}/context?x=&y=&radius=&bearing=&fov=&tod=
    async nearby(world, { x, y, radius = 2500, bearing = 0, fov = 120, tod = "12:00", describe = false } = {}) {
        return this._get(this._url(world, "/context", {
            x, y, radius, bearing, fov, tod,
            describe: describe ? "true" : "false"
        }));
    }
}
