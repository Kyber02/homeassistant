/*
 * NFL Scoreboard Card for Home Assistant
 * Every NFL game this week (live, upcoming and final) from the Matches sensor of the
 * Sports Live (ESPN) integration (HACS: andrejkurlovic/ha-sports-live).
 */

const CARD_VERSION = "0.2.1";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const known = (v) => v !== null && v !== undefined && v !== "" && v !== "N/A";

const DAY = 86400000;

function hexColor(c) {
  if (!known(c)) return null;
  const s = String(c).trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s}` : null;
}

function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#111111" : "#ffffff";
}

// An NFL week runs Thursday to Monday. It starts at 6 AM on Tuesday, local time,
// so Monday night's game stays on the board until the next morning.
function weekWindow(now = new Date()) {
  const start = new Date(now);
  start.setHours(6, 0, 0, 0);
  const back = (start.getDay() - 2 + 7) % 7; // days since Tuesday
  start.setDate(start.getDate() - back);
  if (start > now) start.setDate(start.getDate() - 7);
  return [start.getTime(), start.getTime() + 7 * DAY];
}

function gameTime(m) {
  const iso = known(m.date_iso) ? String(m.date_iso) : "";
  const t = Date.parse(iso);
  if (!Number.isNaN(t)) return t;
  // Fallback: Sports Live's local "DD/MM/YYYY HH:MM".
  const x = String(m.date || "").match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  return x ? new Date(+x[3], +x[2] - 1, +x[1], +x[4], +x[5]).getTime() : NaN;
}

function periodLabel(p) {
  const n = parseInt(p, 10);
  if (!Number.isFinite(n) || n < 1) return "";
  if (n <= 4) return `Q${n}`;
  return n === 5 ? "OT" : `${n - 4}OT`;
}

function maxHeight(v) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? `max-height:${n}px` : "";
}

// The body only becomes a scroll area when its height is capped: max_height, or a card resized
// to a fixed number of rows in a sections dashboard. Otherwise it's plain content, so swipes
// on a phone scroll the page.
function capped(config) {
  return !!maxHeight(config.max_height) || Number.isFinite(Number(config.grid_options?.rows));
}

const STYLES = `
  /* Fill the space the dashboard gives the card, e.g. a resized card in a sections view. */
  :host { display: block; height: 100%; }
  :host {
    --sb-tile: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    --sb-line: color-mix(in srgb, var(--primary-text-color) 11%, transparent);
    --sb-live: var(--error-color, #db4437);
    --sb-accent: var(--primary-color, #03a9f4);
  }
  ha-card { padding: 16px; container-type: inline-size; box-sizing: border-box; height: 100%; display: flex; flex-direction: column; }
  /* The games scroll inside the card when it has a fixed height (a resized card, or max_height). */
  .scroll { flex: 1 1 auto; min-height: 0; }
  .scroll.capped { overflow-y: auto; }
  .scroll > h3:first-child { margin-top: 10px; }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 2px 10px; flex-wrap: wrap; }
  .title { font-size: 1.15rem; font-weight: 700; color: var(--primary-text-color); }
  .sum { font-size: 0.82rem; color: var(--secondary-text-color); white-space: nowrap; }
  .sum b { color: var(--sb-live); }
  h3 { margin: 14px 0 6px; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--secondary-text-color); }
  .games { display: grid; grid-template-columns: 1fr; gap: 8px; }
  @container (min-width: 520px) { .games { grid-template-columns: 1fr 1fr; } }
  @container (min-width: 900px) { .games { grid-template-columns: repeat(3, 1fr); } }
  .game { background: var(--sb-tile); border-radius: 12px; padding: 8px 10px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; align-items: center; cursor: pointer; border: 2px solid transparent; }
  .game.mine { border-color: var(--sb-accent); }
  .game.live { border-color: color-mix(in srgb, var(--sb-live) 60%, transparent); }
  .game.mine.live { border-color: var(--sb-live); }
  .teams { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .t { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 8px; }
  .t .nm { font-weight: 600; color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .t .rec { font-size: 0.72rem; color: var(--secondary-text-color); margin-left: 4px; font-weight: 400; }
  .t .sc { font-size: 1.25rem; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--primary-text-color); min-width: 1.6em; text-align: right; }
  .t.lost .nm, .t.lost .sc { color: var(--secondary-text-color); font-weight: 500; }
  .logo { width: 24px; height: 24px; object-fit: contain; box-sizing: border-box; padding: 2px; border-radius: 5px; background: #f3f4f6; }
  .chip { width: 24px; height: 18px; border-radius: 4px; font-size: 0.58rem; font-weight: 800; display: flex; align-items: center; justify-content: center; background: var(--c, var(--sb-tile)); color: var(--ct, var(--primary-text-color)); box-shadow: inset 0 0 0 1px var(--sb-line); }
  .st { text-align: right; font-size: 0.78rem; color: var(--secondary-text-color); white-space: nowrap; display: flex; flex-direction: column; gap: 2px; align-items: flex-end; }
  .st .now { font-weight: 700; color: var(--sb-live); font-variant-numeric: tabular-nums; }
  .st .fin { font-weight: 600; color: var(--primary-text-color); }
  .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--sb-live); margin-right: 4px; vertical-align: middle; animation: pulse 1.4s ease-in-out infinite; }
  /* layout: list, one line per game. */
  .games.list { gap: 0 18px; }
  @container (min-width: 520px) { .games.list { grid-template-columns: 1fr; } }
  @container (min-width: 700px) { .games.list { grid-template-columns: 1fr 1fr; } }
  @container (min-width: 1100px) { .games.list { grid-template-columns: repeat(3, 1fr); } }
  .ln { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto; align-items: center; gap: 4px 8px; padding: 6px 4px; border-bottom: 1px solid var(--sb-line); cursor: pointer; }
  .ln.mine { background: color-mix(in srgb, var(--sb-accent) 10%, transparent); border-radius: 8px; }
  .ln .sd { display: flex; align-items: center; gap: 6px; min-width: 0; max-width: 7.5em; }
  .ln .sd:not(.h) { justify-self: end; width: 100%; }
  .ln .sd.h { flex-direction: row-reverse; }
  .ln .ab { font-weight: 700; color: var(--primary-text-color); }
  .ln .sd .sc { margin-left: auto; font-weight: 800; font-size: 1.05rem; font-variant-numeric: tabular-nums; color: var(--primary-text-color); }
  .ln .sd.h .sc { margin-left: 0; margin-right: auto; }
  .ln .sd.lost .ab, .ln .sd.lost .sc { color: var(--secondary-text-color); font-weight: 500; }
  .ln .at { font-size: 0.75rem; color: var(--secondary-text-color); }
  .ln .st { flex-direction: row; justify-content: flex-end; align-items: baseline; gap: 6px; }
  .ln .st > span + span { display: none; }
  @container (max-width: 299px) {
    .ln { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); }
    .ln .sd { max-width: none; }
    .ln .chip, .ln .logo { display: none; }
    .ln .st { grid-column: 1 / -1; justify-content: space-between; }
    .ln .st > span + span { display: inline; }
  }
  /* layout: ticker, one row of small tiles that scrolls sideways. */
  .games.ticker { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(172px, 1fr); grid-template-columns: none;
    overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 4px; margin-top: 10px; }
  .games.ticker .game { grid-template-columns: minmax(0, 1fr); scroll-snap-align: start; }
  .games.ticker .st { flex-direction: row; justify-content: space-between; align-items: baseline; text-align: left; border-top: 1px solid var(--sb-line); padding-top: 4px; }
  .games.ticker .t .rec { display: none; }
  .empty { margin-top: 12px; color: var(--secondary-text-color); font-size: 0.9rem; }
  .warning { color: var(--error-color, #db4437); }
  /* Narrow cards: the status goes under the teams so the names keep their room. */
  @container (max-width: 279px) {
    .game { grid-template-columns: minmax(0, 1fr); }
    .st { flex-direction: row; justify-content: space-between; align-items: baseline; text-align: left; border-top: 1px solid var(--sb-line); padding-top: 4px; }
    .t .rec { display: none; }
  }
  @keyframes pulse { 50% { opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
`;

class NflScoreboardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (img?.tagName === "IMG" && img.classList.contains("logo")) {
          img.replaceWith(Object.assign(document.createElement("span"), { className: "chip", textContent: img.dataset.abbr || "" }));
        }
      },
      true,
    );
  }

  setConfig(config) {
    if (!config || !config.entity) throw new Error('Set "entity" to a Sports Live NFL matches sensor');
    this._config = {
      show_logos: true,
      show_upcoming: true,
      show_final: true,
      show_records: true,
      layout: "grid",
      ...config,
      team: config.team ? String(config.team).toUpperCase() : "",
    };
    this._sig = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._config?.entity];
    // Also redraw when the week rolls over.
    const sig = `${s ? s.last_updated : "-"}|${weekWindow()[0]}`;
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() {
    return { list: 5, ticker: 3 }[this._config?.layout] || 8;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 4, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const s = reg.find((e) => e.platform === "sports_live" && /matches/.test(e.entity_id));
    return { entity: s?.entity_id || "sensor.sports_live_matches_nfl", team: "KC", layout: "grid" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "sports_live" } } },
        { name: "team", selector: { text: {} } },
        {
          type: "grid",
          name: "",
          schema: [
            {
              name: "layout",
              default: "grid",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "grid", label: "Grid: a tile per game" },
                    { value: "list", label: "List: a line per game" },
                    { value: "ticker", label: "Ticker: one row that scrolls sideways" },
                  ],
                },
              },
            },
            { name: "max_height", selector: { number: { min: 120, max: 2000, step: 10, mode: "box", unit_of_measurement: "px" } } },
          ],
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "show_upcoming", default: true, selector: { boolean: {} } },
            { name: "show_final", default: true, selector: { boolean: {} } },
            { name: "show_logos", default: true, selector: { boolean: {} } },
            { name: "show_records", default: true, selector: { boolean: {} } },
          ],
        },
      ],
      computeLabel: (s) =>
        ({
          entity: "Sports Live matches sensor",
          team: "Your team's abbreviation (shown first), e.g. KC",
          layout: "Layout",
          max_height: "Maximum height (scrolls past it)",
          show_upcoming: "Upcoming games",
          show_final: "Final scores",
          show_logos: "Team logos",
          show_records: "Team records",
        })[s.name],
    };
  }

  _when(t, opts) {
    const locale = this._hass.locale || {};
    const o = { ...opts };
    if (locale.time_format === "12") o.hour12 = true;
    if (locale.time_format === "24") o.hour12 = false;
    try {
      return new Date(t).toLocaleString(locale.language || undefined, o);
    } catch (_) {
      return new Date(t).toLocaleString(undefined, o);
    }
  }

  _side(m, side, state) {
    const abbr = m[`${side}_abbrev`] || "";
    const other = side === "home" ? "away" : "home";
    const sc = parseInt(m[`${side}_score`], 10);
    const osc = parseInt(m[`${other}_score`], 10);
    const lost = state === "post" && Number.isFinite(sc) && Number.isFinite(osc) && sc < osc;
    const c = hexColor(m[`${side}_color`]);
    const badge = this._config.show_logos && known(m[`${side}_logo`])
      ? `<img class="logo" src="${esc(m[`${side}_logo`])}" alt="" data-abbr="${esc(abbr)}">`
      : `<span class="chip" style="${c ? `--c:${c};--ct:${textOn(c)}` : ""}">${esc(abbr)}</span>`;
    const name = String(m[`${side}_team`] || abbr).split(" ").pop();
    const rec = this._config.show_records && known(m[`${side}_record`]) ? `<span class="rec">${esc(m[`${side}_record`])}</span>` : "";
    const score = state === "pre" ? "" : `<span class="sc">${known(m[`${side}_score`]) ? esc(m[`${side}_score`]) : "0"}</span>`;
    return `<div class="t ${lost ? "lost" : ""}">${badge}<span class="nm" title="${esc(m[`${side}_team`])}">${esc(name)}${rec}</span>${score}</div>`;
  }

  _status(m, t) {
    if (m.state === "in") {
      const st = String(m.status || "");
      let now;
      if (/half/i.test(st)) now = "Halftime";
      else if (/end of/i.test(String(m.status_detail || ""))) now = String(m.status_detail);
      else now = [periodLabel(m.period), known(m.clock) ? m.clock : ""].filter(Boolean).join(" · ") || "Live";
      return `<span class="now"><span class="dot"></span>${esc(now)}</span>${known(m.broadcast) ? `<span>${esc(m.broadcast)}</span>` : ""}`;
    }
    if (m.state === "post") {
      const ot = parseInt(m.period, 10) > 4 ? "/OT" : "";
      return `<span class="fin">Final${ot}</span>${Number.isFinite(t) ? `<span>${esc(this._when(t, { weekday: "short" }))}</span>` : ""}`;
    }
    const when = Number.isFinite(t) ? this._when(t, { weekday: "short", hour: "numeric", minute: "2-digit" }) : "TBD";
    return `<span class="fin">${esc(when)}</span>${known(m.broadcast) ? `<span>${esc(m.broadcast)}</span>` : ""}`;
  }

  _game(m) {
    const t = gameTime(m);
    const team = this._config.team;
    const mine = team && (m.home_abbrev === team || m.away_abbrev === team);
    const state = m.state;
    return `<div class="game ${mine ? "mine" : ""} ${state === "in" ? "live" : ""}" data-more>
      <div class="teams">${this._side(m, "away", state)}${this._side(m, "home", state)}</div>
      <div class="st">${this._status(m, t)}</div>
    </div>`;
  }

  // layout: list. Away team on the left, home team on the right, status at the end.
  _line(m) {
    const t = gameTime(m);
    const team = this._config.team;
    const mine = team && (m.home_abbrev === team || m.away_abbrev === team);
    const side = (sd) => {
      const abbr = m[`${sd}_abbrev`] || "";
      const other = sd === "home" ? "away" : "home";
      const sc = parseInt(m[`${sd}_score`], 10);
      const osc = parseInt(m[`${other}_score`], 10);
      const lost = m.state === "post" && Number.isFinite(sc) && Number.isFinite(osc) && sc < osc;
      const c = hexColor(m[`${sd}_color`]);
      const badge = this._config.show_logos && known(m[`${sd}_logo`])
        ? `<img class="logo" src="${esc(m[`${sd}_logo`])}" alt="" data-abbr="${esc(abbr)}">`
        : `<span class="chip" style="${c ? `--c:${c};--ct:${textOn(c)}` : ""}">${esc(abbr)}</span>`;
      const score = m.state === "pre" ? "" : `<span class="sc">${known(m[`${sd}_score`]) ? esc(m[`${sd}_score`]) : "0"}</span>`;
      return `<div class="sd ${sd === "home" ? "h" : ""} ${lost ? "lost" : ""}" title="${esc(m[`${sd}_team`] || abbr)}">${badge}<span class="ab">${esc(abbr)}</span>${score}</div>`;
    };
    return `<div class="ln ${mine ? "mine" : ""}" data-more>${side("away")}<span class="at">@</span>${side("home")}<div class="st">${this._status(m, t)}</div></div>`;
  }

  _render() {
    if (!this._config || !this._hass) return;
    const s = this._hass.states[this._config.entity];
    let body = "";
    let summary = "";
    if (!s) {
      body = `<div class="warning">Entity not found: ${esc(this._config.entity)}</div>`;
    } else {
      const all = Array.isArray(s.attributes.matches) ? s.attributes.matches : [];
      const [from, to] = weekWindow();
      const week = all.filter((m) => {
        const t = gameTime(m);
        return Number.isFinite(t) ? t >= from && t < to : m.state === "in";
      });
      const team = this._config.team;
      const isMine = (m) => (team && (m.home_abbrev === team || m.away_abbrev === team) ? 1 : 0);
      const mineFirst = (a, b) => isMine(b) - isMine(a) || gameTime(a) - gameTime(b);
      const live = week.filter((m) => m.state === "in").sort(mineFirst);
      const pre = week.filter((m) => m.state === "pre").sort((a, b) => gameTime(a) - gameTime(b));
      const post = week
        .filter((m) => m.state === "post")
        .sort((a, b) => isMine(b) - isMine(a) || gameTime(b) - gameTime(a));
      const parts = [];
      if (live.length) parts.push(`<b>${live.length} live</b>`);
      if (post.length) parts.push(`${post.length} final`);
      if (pre.length) parts.push(`${pre.length} to play`);
      summary = parts.join(" · ");

      const layout = this._config.layout;
      const draw = (m) => (layout === "list" ? this._line(m) : this._game(m));
      const section = (title, list) =>
        list.length ? `<h3>${esc(title)}</h3><div class="games ${layout === "list" ? "list" : ""}">${list.map(draw).join("")}</div>` : "";
      if (layout === "ticker") {
        const strip = [...live, ...(this._config.show_upcoming ? pre : []), ...(this._config.show_final ? post : [])];
        if (strip.length) body = `<div class="games ticker">${strip.map((m) => this._game(m)).join("")}</div>`;
      } else body += section("Live", live);
      if (layout === "list" && this._config.show_upcoming) body += section("Upcoming", pre);
      else if (layout !== "ticker" && this._config.show_upcoming && pre.length) {
        // One heading per day.
        const days = new Map();
        for (const m of pre) {
          const t = gameTime(m);
          const key = Number.isFinite(t) ? this._when(t, { weekday: "long", month: "short", day: "numeric" }) : "Date to be announced";
          if (!days.has(key)) days.set(key, []);
          days.get(key).push(m);
        }
        for (const [day, list] of days) body += section(day, list);
      }
      if (layout !== "ticker" && this._config.show_final) body += section("Final", post);
      if (!week.length) body = `<div class="empty">No NFL games this week.</div>`;
      else if (!body) body = `<div class="empty">No games to show.</div>`;
    }
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card>
        <div class="head"><div class="title">${esc(this._config.title || "Around the league")}</div><div class="sum">${summary}</div></div>
        <div class="scroll ${capped(this._config) ? "capped" : ""}" style="${maxHeight(this._config.max_height)}">${body}</div>
      </ha-card>`;
  }

  _onClick(ev) {
    if (ev.target.closest("[data-more]") && this._config) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }));
    }
  }
}

if (!customElements.get("nfl-scoreboard-card")) {
  customElements.define("nfl-scoreboard-card", NflScoreboardCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "nfl-scoreboard-card",
    name: "NFL Scoreboard Card",
    description: "Every NFL game this week: live, upcoming and final (Sports Live).",
    preview: true,
  });
  console.info(`%c NFL-SCOREBOARD-CARD %c v${CARD_VERSION} `, "color:#fff;background:#013369;font-weight:700", "color:#013369");
} else {
  // Another copy (e.g. the bundle and a single-card file both added as resources) got here first.
  console.warn(`nfl-scoreboard-card v${CARD_VERSION} was not loaded: another copy of nfl-scoreboard-card is already registered. Add the cards as one resource only.`);
}
