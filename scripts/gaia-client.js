// A thin client for the Gaia world server. Errors carry a `code` the UI turns into words:
// down (no answer), timeout, not_found, server (any other HTTP error).

export class GaiaError extends Error {
    constructor(code, message, { status = null, url = "" } = {}) {
        super(message);
        this.name = "GaiaError";
        this.code = code;
        this.status = status;
        this.url = url;
    }
}

export class GaiaClient {
    constructor(baseUrl, { fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = 30000 } = {}) {
        this.base = String(baseUrl ?? "").trim().replace(/\/+$/, "");
        this.fetch = fetchImpl;
        this.timeoutMs = timeoutMs;
    }

    _url(world, path, query) {
        const qs = query ? `?${new URLSearchParams(query)}` : "";
        return `${this.base}/${encodeURIComponent(world)}${path}${qs}`;
    }

    async _request(url, init = {}) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
        let res;
        try {
            res = await this.fetch(url, { ...init, signal: ctrl.signal, headers: { accept: "application/json", ...(init.headers ?? {}) } });
        } catch (err) {
            if (ctrl.signal.aborted) throw new GaiaError("timeout", "Gaia took too long", { url });
            throw new GaiaError("down", `Gaia does not answer (${err?.message ?? err})`, { url });
        } finally {
            clearTimeout(timer);
        }
        if (!res.ok) {
            // a proxy in front of a stopped Gaia answers 502/503/504
            const code = res.status === 404 ? "not_found" : [502, 503, 504].includes(res.status) ? "down" : "server";
            throw new GaiaError(code, `Gaia ${res.status}`, { status: res.status, url });
        }
        try {
            return await res.json();
        } catch (_) {
            throw new GaiaError("server", "Gaia sent a reply that is not JSON", { status: res.status, url });
        }
    }

    _get(url) { return this._request(url); }

    _post(url, body) {
        return this._request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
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
