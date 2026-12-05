var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { DurableObject } from "cloudflare:workers";

// src/actions.ts
var ORIGIN = "https://wsaf-sim.matt-is.gay";
async function call(ctx, method, path, body, extra = {}) {
  const started = Date.now();
  const headers = { "cf-connecting-ip": ctx.ip, "x-forwarded-for": ctx.ip, "origin": ORIGIN, "accept": "application/json", ...extra };
  if (body !== void 0) headers["content-type"] = "application/json";
  if (ctx.cookie) headers.cookie = ctx.cookie;
  const response = await ctx.app.fetch(`${ORIGIN}${path}`, { method, headers, body: body === void 0 ? void 0 : JSON.stringify(body), redirect: "manual" });
  const set = response.headers.getSetCookie?.() ?? [];
  if (set.length) {
    ctx.cookie = mergeCookies(ctx.cookie, set);
    ctx.setCookie(ctx.cookie);
  }
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text.slice(0, 300);
  }
  return { status: response.status, json, ms: Date.now() - started };
}
__name(call, "call");
function mergeCookies(current, set) {
  const jar = /* @__PURE__ */ new Map();
  for (const part of (current ?? "").split("; ").filter(Boolean)) {
    const i = part.indexOf("=");
    jar.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const line of set) {
    const [pair] = line.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}
__name(mergeCookies, "mergeCookies");
async function latestCode(store, email, since) {
  const listed = await store.list({ prefix: `sim/mail/${email.toLowerCase()}/` });
  const newest = listed.objects.map((o) => o.key).sort().at(-1);
  if (!newest || Number(newest.split("/").at(-1).slice(0, 14)) < since) return void 0;
  const mail = await store.get(newest).then((o) => o?.json());
  return mail?.text?.match(/\b(\d{6})\b/)?.[1];
}
__name(latestCode, "latestCode");
var TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
async function signIn(ctx, email) {
  const since = Date.now();
  const asked = await call(ctx, "POST", "/api/core/sign-in/email", { address: email }, { "cf-turnstile-response": TEST_TOKEN });
  if (asked.status >= 300) return { status: asked.status, ms: asked.ms, detail: JSON.stringify(asked.json).slice(0, 300) };
  for (let i = 0; i < 40; i++) {
    const code = await latestCode(ctx.store, email, since);
    if (code) {
      const used = await call(ctx, "POST", "/api/core/sign-in/code", { address: email, code });
      return { status: used.status, ms: asked.ms + used.ms, waited: Date.now() - since, detail: used.status >= 300 ? JSON.stringify(used.json).slice(0, 300) : void 0 };
    }
    await new Promise((r) => setTimeout(r, 3e3));
  }
  return { status: 0, ms: asked.ms, detail: "no sign-in email arrived" };
}
__name(signIn, "signIn");
var fail = /* @__PURE__ */ __name((r) => JSON.stringify(r.json).slice(0, 300), "fail");
var randomId = /* @__PURE__ */ __name((prefix) => `${prefix}_${Array.from({ length: 26 }, () => "abcdefghijklmnopqrstuvwxyz234567"[Math.floor(Math.random() * 32)]).join("")}`, "randomId");
async function book(ctx, a) {
  const perf = String(a.args?.performanceId);
  const quantity = Number(a.args?.quantity ?? 1);
  const page = await call(ctx, "GET", `/api/box-office/book/performances/${perf}`);
  if (page.status >= 300) return { status: page.status, ms: page.ms, detail: `page ${fail(page)}` };
  const band = (page.json?.bands ?? []).find((b) => b.kind !== "wheelchair" && b.types?.length) ?? page.json?.bands?.[0];
  const type = band?.types?.[0];
  if (!band || !type) return { status: 409, ms: page.ms, detail: `nothing to book ${JSON.stringify(page.json).slice(0, 200)}` };
  const basket = await call(ctx, "POST", "/api/box-office/baskets", { performanceId: perf, lines: [{ bandId: band.bandId, ticketTypeId: type.ticketTypeId, quantity }] }, { "cf-turnstile-response": TEST_TOKEN, "idempotency-key": crypto.randomUUID() });
  if (basket.status >= 300) return { status: basket.status, ms: page.ms + basket.ms, detail: `basket ${fail(basket)}` };
  const done = await call(ctx, "POST", `/api/box-office/baskets/${basket.json.orderId}/checkout`, { expectedTotalMinor: basket.json.totalMinor, email: a.email, name: String(a.args?.name ?? "Guest") }, { "x-basket-token": basket.json.token, "idempotency-key": crypto.randomUUID() });
  const ms = page.ms + basket.ms + done.ms;
  if (done.status >= 300 || done.json?.state !== "confirmed") return { status: done.status >= 300 ? done.status : 422, ms, detail: `checkout ${fail(done)}` };
  await ctx.store.put(`sim/tickets/${perf}/${a.person}.json`, JSON.stringify({ reference: done.json.reference, codes: done.json.doorCodes, quantity }));
  return { status: done.status, ms };
}
__name(book, "book");
async function arrive(ctx, a) {
  const perf = String(a.args?.performanceId);
  const ticket = await ctx.store.get(`sim/tickets/${perf}/${a.person}.json`).then((o) => o?.json());
  if (!ticket) return { status: 204, ms: 0, detail: "no ticket" };
  for (const code of ticket.codes) await ctx.store.put(`sim/arrivals/${perf}/${Date.now()}-${a.person}-${code.slice(-6)}.json`, JSON.stringify({ code, person: a.person }));
  return { status: 200, ms: 0 };
}
__name(arrive, "arrive");
async function doorSweep(ctx, a) {
  const perf = String(a.args?.performanceId);
  const listed = await ctx.store.list({ prefix: `sim/arrivals/${perf}/` });
  let ms = 0;
  const results = {};
  for (const o of listed.objects) {
    const arrival = await ctx.store.get(o.key).then((x) => x?.json());
    if (!arrival) continue;
    const r = await call(ctx, "POST", `/api/box-office/performances/${perf}/scan`, { code: arrival.code, deviceLabel: String(a.args?.device ?? "Door") }, { "idempotency-key": crypto.randomUUID() });
    ms += r.ms;
    const outcome = r.status >= 300 ? `http-${r.status}` : String(r.json?.result ?? r.json?.outcome ?? "ok");
    results[outcome] = (results[outcome] ?? 0) + 1;
    if (r.status >= 300) return { status: r.status, ms, detail: `scan ${fail(r)}` };
    await ctx.store.put(`sim/scanned/${perf}/${o.key.split("/").at(-1)}`, JSON.stringify({ ...arrival, result: r.json }));
    await ctx.store.delete(o.key);
  }
  return { status: 200, ms, detail: Object.keys(results).length ? JSON.stringify(results) : void 0 };
}
__name(doorSweep, "doorSweep");
var HANDLERS = {
  "book": book,
  "arrive": arrive,
  "door-sweep": doorSweep,
  // A tally counter at a walk-up venue, sent as the door app sends its taps.
  "headcount": /* @__PURE__ */ __name(async (ctx, a) => {
    const r = await call(ctx, "POST", `/api/box-office/performances/${a.args?.performanceId}/headcount/taps`, { deviceLabel: String(a.args?.device ?? "Tally"), items: [{ kind: String(a.args?.direction ?? "in"), id: randomId("hct"), quantity: Number(a.args?.quantity ?? 1), at: Date.now() }] }, { "idempotency-key": crypto.randomUUID() });
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? fail(r) : void 0 };
  }, "headcount"),
  "plan-add": /* @__PURE__ */ __name(async (ctx, a) => {
    const r = await call(ctx, "PUT", `/api/festival/plan/${a.args?.performanceId}`, {}, { "idempotency-key": crypto.randomUUID() });
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? fail(r) : void 0 };
  }, "plan-add"),
  // Takes up to `count` open shifts, preferring the person's own venue and duty.
  "crew-sign-up": /* @__PURE__ */ __name(async (ctx, a) => {
    const open = await call(ctx, "GET", "/api/front-of-house/open-shifts");
    if (open.status >= 300) return { status: open.status, ms: open.ms, detail: `open ${fail(open)}` };
    const want = String(a.args?.duty ?? "");
    const venue = String(a.args?.venue ?? "");
    const shifts = open.json?.shifts ?? [];
    const free = shifts.filter((s) => s.eligible && !s.overlaps && s.placesFree > 0);
    const score = /* @__PURE__ */ __name((s) => (s.dutyName === want ? 2 : 0) + (venue && String(s.title).startsWith(venue) ? 1 : 0) + Math.random(), "score");
    let ms = open.ms;
    let taken = 0;
    for (const s of free.sort((x, y) => score(y) - score(x)).slice(0, Number(a.args?.count ?? 2) * 2)) {
      if (taken >= Number(a.args?.count ?? 2)) break;
      const r = await call(ctx, "POST", `/api/front-of-house/shifts/${s.id}/sign-up`, {}, { "idempotency-key": crypto.randomUUID() });
      ms += r.ms;
      if (r.status < 300) taken++;
    }
    return { status: taken ? 200 : 409, ms, detail: `took ${taken} of ${free.length} open` };
  }, "crew-sign-up"),
  "sign-in": /* @__PURE__ */ __name((ctx, a) => signIn(ctx, a.email), "sign-in"),
  "browse": /* @__PURE__ */ __name(async (ctx, a) => {
    const r = await call(ctx, "GET", String(a.args?.path ?? "/"));
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? String(a.args?.path) : void 0 };
  }, "browse"),
  "api": /* @__PURE__ */ __name(async (ctx, a) => {
    const r = await call(ctx, String(a.args?.method ?? "GET"), String(a.args?.path), a.args?.body);
    return { status: r.status, ms: r.ms, detail: r.status >= 300 ? JSON.stringify(r.json).slice(0, 300) : void 0 };
  }, "api")
};

// src/index.ts
var minuteKey = /* @__PURE__ */ __name((ms) => new Date(ms).toISOString().slice(0, 16), "minuteKey");
var HANDOFFS = 6;
var Clock = class extends DurableObject {
  static {
    __name(this, "Clock");
  }
  sql = this.ctx.storage.sql;
  constructor(ctx, env) {
    super(ctx, env);
    this.sql.exec("CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS outcome (minute TEXT, body TEXT)");
  }
  get(k) {
    return this.sql.exec("SELECT v FROM state WHERE k = ?", k).toArray()[0]?.v ?? null;
  }
  set(k, v) {
    this.sql.exec("INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", k, v);
  }
  async control(command) {
    if (command === "start") {
      this.set("running", "1");
      if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(Date.now() + 1e3);
    }
    if (command === "pause") this.set("running", "0");
    const pending = this.sql.exec("SELECT count(*) n FROM outcome").toArray()[0]?.n;
    return { running: this.get("running") === "1", last: this.get("last"), pending };
  }
  async report(outcomes) {
    for (const o of outcomes) this.sql.exec("INSERT INTO outcome (minute, body) VALUES (?, ?)", minuteKey(o.at), JSON.stringify(o));
  }
  async alarm() {
    if (this.get("running") !== "1") return;
    const now = Date.now();
    await this.ctx.storage.setAlarm(Math.floor(now / 6e4) * 6e4 + 6e4 + 200);
    await this.flush(minuteKey(now - 3 * 6e4));
    const minute = minuteKey(now);
    if (this.get("last") === minute) return;
    this.set("last", minute);
    await this.handOut(minute);
  }
  // Outcomes are filed by the minute their action started, once that minute is well past.
  async flush(upTo) {
    const minutes = this.sql.exec("SELECT DISTINCT minute FROM outcome WHERE minute <= ?", upTo).toArray().map((r) => r.minute);
    for (const minute of minutes) {
      const rows = this.sql.exec("SELECT body FROM outcome WHERE minute = ?", minute).toArray().map((r) => JSON.parse(r.body));
      const key = `sim/results/${minute}.json`;
      const existing = await this.env.STORE.get(key).then((o) => o?.json());
      await this.env.STORE.put(key, JSON.stringify([...existing ?? [], ...rows]));
      this.sql.exec("DELETE FROM outcome WHERE minute = ?", minute);
    }
  }
  async handOut(minute) {
    const object = await this.env.STORE.get(`sim/timeline/${minute}.json`);
    if (!object) return;
    const byPerson = /* @__PURE__ */ new Map();
    for (const a of await object.json()) byPerson.set(a.person, [...byPerson.get(a.person) ?? [], a]);
    const queue = [...byPerson];
    const worker = /* @__PURE__ */ __name(async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [person, actions] = next;
        await this.env.PERSON.get(this.env.PERSON.idFromName(person)).enqueue(person, actions);
      }
    }, "worker");
    await Promise.all(Array.from({ length: HANDOFFS }, worker));
  }
};
var Person = class extends DurableObject {
  static {
    __name(this, "Person");
  }
  sql = this.ctx.storage.sql;
  constructor(ctx, env) {
    super(ctx, env);
    this.sql.exec("CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS queue (at INTEGER, body TEXT)");
  }
  async enqueue(person, actions) {
    this.sql.exec("INSERT INTO state (k, v) VALUES ('person', ?) ON CONFLICT (k) DO NOTHING", person);
    for (const a of actions) this.sql.exec("INSERT INTO queue (at, body) VALUES (?, ?)", a.at, JSON.stringify(a));
    await this.schedule();
  }
  async schedule() {
    const next = this.sql.exec("SELECT min(at) at FROM queue").toArray()[0]?.at;
    if (next != null) await this.ctx.storage.setAlarm(Math.max(next, Date.now()));
  }
  async alarm() {
    const due = this.sql.exec("SELECT rowid, body FROM queue WHERE at <= ? ORDER BY at", Date.now()).toArray();
    const outcomes = [];
    for (const row of due) {
      outcomes.push(await this.run(JSON.parse(row.body)));
      this.sql.exec("DELETE FROM queue WHERE rowid = ?", row.rowid);
    }
    if (outcomes.length) await this.env.CLOCK.get(this.env.CLOCK.idFromName("clock")).report(outcomes);
    await this.schedule();
  }
  async run(action) {
    const handler = HANDLERS[action.kind];
    const started = Date.now();
    const base = { at: started, late: started - action.at, person: action.person, kind: action.kind };
    if (!handler) return { ...base, ok: false, status: 0, ms: 0, detail: "no handler" };
    const ctx = {
      app: this.env.APP,
      store: this.env.STORE,
      ip: ipFor(action.person),
      cookie: this.sql.exec("SELECT v FROM state WHERE k = 'cookie'").toArray()[0]?.v ?? null,
      setCookie: /* @__PURE__ */ __name((c) => this.sql.exec("INSERT INTO state (k, v) VALUES ('cookie', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", c), "setCookie")
    };
    try {
      const r = await handler(ctx, action);
      const wanted = action.expect ?? "ok";
      const ok = wanted === "ok" ? r.status >= 200 && r.status < 400 : r.status >= 400 && r.status < 500;
      return { ...base, ok, status: r.status, ms: r.ms, waited: r.waited, detail: r.detail };
    } catch (error) {
      return { ...base, ok: false, status: 0, ms: Date.now() - started, detail: String(error).slice(0, 300) };
    }
  }
};
function ipFor(person) {
  let h = 2166136261;
  for (const c of person) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const n = h >>> 0;
  return `10.${n >>> 16 & 255}.${n >>> 8 & 255}.${n & 255}`;
}
__name(ipFor, "ipFor");
async function loadTimeline(env, url) {
  const marker = `sim/loaded/${encodeURIComponent(url)}`;
  if (await env.STORE.head(marker)) return;
  const actions = await (await fetch(url)).json();
  const byMinute = /* @__PURE__ */ new Map();
  for (const a of actions) {
    const key = minuteKey(a.at);
    byMinute.set(key, [...byMinute.get(key) ?? [], a]);
  }
  for (const [minute, list] of byMinute) {
    const existing = await env.STORE.get(`sim/timeline/${minute}.json`).then((o) => o?.json());
    await env.STORE.put(`sim/timeline/${minute}.json`, JSON.stringify([...existing ?? [], ...list]));
  }
  await env.STORE.put(marker, JSON.stringify({ actions: actions.length, minutes: byMinute.size, at: (/* @__PURE__ */ new Date()).toISOString() }));
}
__name(loadTimeline, "loadTimeline");
var index_default = {
  async scheduled(_controller, env) {
    const clock = env.CLOCK.get(env.CLOCK.idFromName("clock"));
    const control = await env.STORE.get("sim/control.json").then((o) => o?.json()).catch(() => void 0);
    for (const url of control?.load ?? []) await loadTimeline(env, url);
    const status = await clock.control(control?.running ? "start" : "pause");
    await env.STORE.put("sim/driver-status.json", JSON.stringify({ ...status, at: (/* @__PURE__ */ new Date()).toISOString() }));
  }
};
export {
  Clock,
  Person,
  index_default as default
};
//# sourceMappingURL=index.js.map
