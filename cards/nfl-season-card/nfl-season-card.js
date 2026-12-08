/*
 * NFL Season Card for Home Assistant
 * Your team's season at a glance: record, division place, playoff seed, recent results and
 * the games ahead. Uses the Sports Live (ESPN) integration (HACS: andrejkurlovic/ha-sports-live):
 * a team schedule sensor, plus the standings sensor if you have it.
 */

const CARD_VERSION = "0.2.0";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const known = (v) => v !== null && v !== undefined && v !== "" && v !== "N/A";

const DIVISIONS = {
  "AFC East": ["BUF", "MIA", "NE", "NYJ"], "AFC North": ["BAL", "CIN", "CLE", "PIT"],
  "AFC South": ["HOU", "IND", "JAX", "TEN"], "AFC West": ["DEN", "KC", "LV", "LAC"],
  "NFC East": ["DAL", "NYG", "PHI", "WSH"], "NFC North": ["CHI", "DET", "GB", "MIN"],
  "NFC South": ["ATL", "CAR", "NO", "TB"], "NFC West": ["ARI", "LAR", "SF", "SEA"],
};
const ALIASES = { WAS: "WSH", JAC: "JAX", LA: "LAR", OAK: "LV", SD: "LAC" };
const norm = (a) => ALIASES[a] || a || "";
const divisionOf = (abbr) => Object.keys(DIVISIONS).find((d) => DIVISIONS[d].includes(abbr)) || "";

const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/^\./, "0."));
  return Number.isFinite(n) ? n : null;
};

const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

function hexColor(c) {
  if (!known(c)) return null;
  const s = String(c).trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s}` : null;
}

function gameTime(m) {
  const t = Date.parse(known(m.date_iso) ? String(m.date_iso) : "");
  if (!Number.isNaN(t)) return t;
  const x = String(m.date || "").match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  return x ? new Date(+x[3], +x[2] - 1, +x[1], +x[4], +x[5]).getTime() : NaN;
}

const STYLES = `
  :host {
    --se-tile: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    --se-line: color-mix(in srgb, var(--primary-text-color) 11%, transparent);
    --se-win: var(--success-color, #43a047);
    --se-loss: var(--error-color, #db4437);
  }
  ha-card { padding: 16px; container-type: inline-size; cursor: pointer; }
  .top { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
  .team { font-size: 0.8rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--secondary-text-color); }
  .rec { font-size: 2.6rem; font-weight: 800; line-height: 1.05; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
  .place { font-size: 0.88rem; color: var(--secondary-text-color); }
  .place b { color: var(--primary-text-color); font-weight: 600; }
  .seed { text-align: right; flex-shrink: 0; }
  .seed .n { font-size: 1.5rem; font-weight: 800; line-height: 1.1; color: var(--team-c1, var(--primary-color, #03a9f4)); }
  .seed .l { font-size: 0.75rem; color: var(--secondary-text-color); }
  .seed.out .n { color: var(--secondary-text-color); }
  .form { margin-top: 14px; }
  .form .lbl, h3 { margin: 0 0 6px; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--secondary-text-color); }
  .bars { display: flex; gap: 5px; }
  .bar { flex: 1; min-width: 0; text-align: center; }
  .bar i { display: block; height: 6px; border-radius: 3px; background: var(--se-line); }
  .bar.w i { background: var(--se-win); } .bar.l i { background: var(--se-loss); } .bar.t i { background: var(--secondary-text-color); }
  .bar span { display: block; margin-top: 4px; font-size: 0.7rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .live { margin-top: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 10px;
    background: color-mix(in srgb, var(--se-loss) 12%, transparent); font-weight: 600; color: var(--primary-text-color); }
  .live .c { font-size: 0.8rem; color: var(--se-loss); font-weight: 700; white-space: nowrap; }
  .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--se-loss); margin-right: 6px; vertical-align: middle; animation: pulse 1.4s ease-in-out infinite; }
  .list { margin-top: 14px; }
  .g { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; padding: 8px 0; border-top: 1px solid var(--se-line); font-size: 0.9rem; align-items: baseline; }
  .g:first-of-type { border-top: 0; }
  .g .opp { color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .g .opp .ha { color: var(--secondary-text-color); margin-right: 4px; }
  .g .when { color: var(--secondary-text-color); white-space: nowrap; text-align: right; font-size: 0.85rem; }
  .g .res { font-weight: 700; margin-right: 6px; }
  .g .res.w { color: var(--se-win); } .g .res.l { color: var(--se-loss); }
  .note { margin-top: 10px; font-size: 0.85rem; color: var(--secondary-text-color); }
  .warning { color: var(--error-color, #db4437); }
  @keyframes pulse { 50% { opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
  /* Wide cards: summary, recent form and schedule side by side. */
  @container (min-width: 600px) {
    .wrap:not(.compact) { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.3fr); gap: 0 24px; align-items: start; }
    .wrap:not(.compact) > .b > :first-child, .wrap:not(.compact) > .c > :first-child { margin-top: 0; }
  }
  /* layout: compact. */
  .compact .rec { font-size: 1.9rem; }
  .compact .form { margin-top: 10px; }
  .compact .bar span { display: none; }
  .compact .live { margin-top: 10px; padding: 6px 10px; }
  .mini { margin-top: 10px; font-size: 0.85rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini b { color: var(--primary-text-color); font-weight: 600; }
  @container (max-width: 280px) { .rec { font-size: 2.1rem; } .bar span { display: none; } }
  @container (max-width: 340px) {
    .g { grid-template-columns: minmax(0, 1fr); gap: 1px; }
    .g .when { text-align: left; white-space: normal; }
    .seed .n { font-size: 1.25rem; }
  }
`;

class NflSeasonCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.addEventListener("click", () => {
      if (!this._config) return;
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }));
    });
  }

  setConfig(config) {
    if (!config || !config.entity) throw new Error('Set "entity" to a Sports Live team schedule sensor');
    const n = (v, d) => (Number.isFinite(parseInt(v, 10)) ? Math.max(0, parseInt(v, 10)) : d);
    this._config = {
      ...config,
      team: config.team ? norm(String(config.team).toUpperCase()) : "",
      recent: n(config.recent, 5),
      upcoming: n(config.upcoming, 3),
      layout: config.layout === "compact" ? "compact" : "full",
    };
    this._sig = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._config?.entity];
    const st = hass.states[this._standingsId()];
    const sig = `${s?.last_updated}|${st?.last_updated}`;
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() {
    return this._config?.layout === "compact" ? 3 : 6;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const s = reg.find((e) => e.platform === "sports_live" && /_schedule$/.test(e.entity_id) && !/(full|all)_schedule$/.test(e.entity_id));
    return { entity: s?.entity_id || "sensor.sports_live_schedule_nfl_kansas_city_chiefs", layout: "full" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "sports_live" } } },
        { name: "standings_entity", selector: { entity: { domain: "sensor", integration: "sports_live" } } },
        { name: "team", selector: { text: {} } },
        {
          name: "layout",
          default: "full",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "full", label: "Full: side by side when the card is wide" },
                { value: "compact", label: "Compact: record, recent form and the next game" },
              ],
            },
          },
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "recent", default: 5, selector: { number: { min: 0, max: 10, mode: "box" } } },
            { name: "upcoming", default: 3, selector: { number: { min: 0, max: 10, mode: "box" } } },
          ],
        },
      ],
      computeLabel: (s) =>
        ({
          entity: "Sports Live team schedule sensor",
          standings_entity: "Sports Live standings sensor (optional; found automatically)",
          team: "Team abbreviation (optional; found automatically), e.g. KC",
          layout: "Layout",
          recent: "Recent results to show",
          upcoming: "Upcoming games to show",
        })[s.name],
    };
  }

  // The standings sensor: as configured, or the first Sports Live standings sensor.
  _standingsId() {
    if (!this._config) return "";
    if (this._config.standings_entity) return this._config.standings_entity;
    if (this._autoStandings !== undefined) return this._autoStandings;
    const reg = Object.values(this._hass?.entities || {});
    const hit = reg.find((e) => e.platform === "sports_live" && /standings/.test(e.entity_id));
    const byAttr = Object.values(this._hass?.states || {}).find(
      (s) => s.entity_id.startsWith("sensor.") && Array.isArray(s.attributes?.standings_groups) && s.attributes.sport === "nfl",
    );
    this._autoStandings = hit?.entity_id || byAttr?.entity_id || "";
    return this._autoStandings;
  }

  // The team is the one abbreviation that's in every game on the schedule.
  _findTeam(matches) {
    if (this._config.team) return this._config.team;
    const counts = new Map();
    for (const m of matches) {
      for (const a of new Set([norm(m.home_abbrev), norm(m.away_abbrev)])) if (a) counts.set(a, (counts.get(a) || 0) + 1);
    }
    let best = "";
    let max = 0;
    for (const [a, c] of counts) if (c > max) [best, max] = [a, c];
    return best;
  }

  _standing(abbr) {
    const s = this._hass.states[this._standingsId()];
    const groups = Array.isArray(s?.attributes?.standings_groups) ? s.attributes.standings_groups : [];
    const all = [];
    for (const g of groups) {
      const conf = /american/i.test(g.name) || /^afc$/i.test(g.name) ? "AFC" : /national/i.test(g.name) || /^nfc$/i.test(g.name) ? "NFC" : "";
      (g.standings || []).forEach((r, i) => {
        const w = num(r.wins) ?? 0;
        const l = num(r.losses) ?? 0;
        const t = num(r.draws) ?? 0;
        all.push({
          abbr: norm(r.team_abbrev),
          w, l, t,
          pct: num(r.win_pct) ?? (w + l + t ? (w + t / 2) / (w + l + t) : 0),
          seed: num(r.playoff_seed),
          streak: known(r.streak) ? String(r.streak) : "",
          conf,
          order: i,
        });
      });
    }
    const me = all.find((r) => r.abbr === abbr);
    if (!me) return null;
    const div = divisionOf(abbr);
    const rivals = all
      .filter((r) => DIVISIONS[div]?.includes(r.abbr))
      .sort((a, b) => (a.seed != null && b.seed != null && a.seed !== b.seed ? a.seed - b.seed : b.pct - a.pct || a.order - b.order));
    return { ...me, div, divRank: rivals.findIndex((r) => r.abbr === abbr) + 1, conf: me.conf || div.slice(0, 3) };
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

  _render() {
    if (!this._config || !this._hass) return;
    const s = this._hass.states[this._config.entity];
    if (!s) {
      this._paint(`<div class="warning">Entity not found: ${esc(this._config.entity)}</div>`);
      return;
    }
    // Preseason games don't count towards the record or recent form.
    const matches = (Array.isArray(s.attributes.matches) ? s.attributes.matches : []).filter(
      (m) => m && m.home_abbrev && !/pre-?season/i.test(String(m.season_info || "")),
    );
    const abbr = this._findTeam(matches);
    const side = (m) => (norm(m.home_abbrev) === abbr ? "home" : "away");
    const other = (m) => (side(m) === "home" ? "away" : "home");
    const sorted = [...matches].sort((a, b) => gameTime(a) - gameTime(b));
    const done = sorted.filter((m) => m.state === "post");
    const live = sorted.find((m) => m.state === "in");
    const ahead = sorted.filter((m) => m.state === "pre");

    const result = (m) => {
      const a = parseInt(m[`${side(m)}_score`], 10);
      const b = parseInt(m[`${other(m)}_score`], 10);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
      return a > b ? "W" : a < b ? "L" : "T";
    };

    // Record: from standings, else the latest game's record, else counted from results.
    const st = this._standing(abbr);
    let w;
    let l;
    let t;
    if (st) [w, l, t] = [st.w, st.l, st.t];
    else {
      const latest = [...sorted].reverse().find((m) => known(m[`${side(m)}_record`]));
      const rec = latest ? String(latest[`${side(latest)}_record`]) : "";
      const parts = rec.split("-").map((x) => parseInt(x, 10));
      if (parts.length >= 2 && parts.every(Number.isFinite)) [w, l, t] = [parts[0], parts[1], parts[2] || 0];
      else {
        const rs = done.map(result);
        [w, l, t] = ["W", "L", "T"].map((x) => rs.filter((r) => r === x).length);
      }
    }
    const record = `${w}–${l}${t ? `–${t}` : ""}`;

    const anyGame = sorted[0];
    const teamName = this._config.title || (anyGame ? anyGame[`${side(anyGame)}_team`] : abbr) || abbr;
    const c1 = anyGame ? hexColor(anyGame[`${side(anyGame)}_color`]) : null;

    const placeBits = [];
    if (st?.divRank) placeBits.push(`<b>${ordinal(st.divRank)} in ${esc(st.div)}</b>`);
    else if (divisionOf(abbr)) placeBits.push(esc(divisionOf(abbr)));
    if (st?.streak) placeBits.push(esc(st.streak));
    const seed = st?.seed != null
      ? `<div class="seed ${st.seed > 7 ? "out" : ""}"><div class="n">#${st.seed}</div><div class="l">${esc(st.conf)} seed${st.seed > 7 ? " · out" : ""}</div></div>`
      : "";

    const recent = this._config.recent ? done.slice(-this._config.recent) : [];
    const form = recent.length
      ? `<div class="form"><div class="lbl">Last ${recent.length}</div><div class="bars" role="img" aria-label="${esc(recent.map((m) => result(m)).join(", "))}">
          ${recent
            .map((m) => {
              const r = result(m);
              const label = `${side(m) === "home" ? "vs" : "@"} ${norm(m[`${other(m)}_abbrev`])}`;
              return `<div class="bar ${r.toLowerCase()}" title="${esc(`${r} ${m[`${side(m)}_score`]}–${m[`${other(m)}_score`]} ${label}`)}"><i></i><span>${esc(label)}</span></div>`;
            })
            .join("")}
        </div></div>`
      : "";

    const liveRow = live
      ? `<div class="live"><span><span class="dot"></span>${esc(abbr)} ${esc(live[`${side(live)}_score`] ?? 0)} – ${esc(live[`${other(live)}_score`] ?? 0)} ${esc(norm(live[`${other(live)}_abbrev`]))}</span>
           <span class="c">${esc(known(live.clock) && parseInt(live.period, 10) ? `Q${Math.min(parseInt(live.period, 10), 4)}${parseInt(live.period, 10) > 4 ? " OT" : ""} · ${live.clock}` : live.status || "Live")}</span></div>`
      : "";

    const compact = this._config.layout === "compact";
    const next = this._config.upcoming ? ahead.slice(0, compact ? 1 : this._config.upcoming) : [];
    const oppName = (m) => String(m[`${other(m)}_team`] || m[`${other(m)}_abbrev`]).split(" ").pop();
    if (compact) {
      const m = next[0];
      const when = m && gameTime(m);
      const mini = m && !live
        ? `<div class="mini">Next <b>${side(m) === "home" ? "vs" : "at"} ${esc(oppName(m))}</b> · ${esc(Number.isFinite(when) ? this._when(when, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "TBD")}</div>`
        : "";
      this._paint(
        `<div class="wrap compact"><div class="top">
           <div><div class="team">${esc(teamName)}</div><div class="rec">${esc(record)}</div>${placeBits.length ? `<div class="place">${placeBits.join(" · ")}</div>` : ""}</div>
           ${seed}
         </div>${liveRow}${form}${mini}${!matches.length ? `<div class="note">No games on the schedule yet.</div>` : ""}</div>`,
        c1,
      );
      return;
    }
    const list = next.length
      ? `<div class="list"><h3>Coming up</h3>${next
          .map((m) => {
            const when = gameTime(m);
            const date = Number.isFinite(when)
              ? this._when(when, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
              : "TBD";
            const tv = known(m.broadcast) ? ` · ${esc(m.broadcast)}` : "";
            return `<div class="g"><span class="opp"><span class="ha">${side(m) === "home" ? "vs" : "at"}</span>${esc(oppName(m))}</span><span class="when">${esc(date)}${tv}</span></div>`;
          })
          .join("")}</div>`
      : !live && done.length
        ? `<div class="note">No more games scheduled this season.</div>`
        : "";

    const empty = !matches.length ? `<div class="note">No games on the schedule yet. Sports Live updates it every few minutes.</div>` : "";

    this._paint(
      `<div class="wrap"><div class="a"><div class="top">
         <div><div class="team">${esc(teamName)}</div><div class="rec">${esc(record)}</div>${placeBits.length ? `<div class="place">${placeBits.join(" · ")}</div>` : ""}</div>
         ${seed}
       </div>${empty}</div>
       ${liveRow || form ? `<div class="b">${liveRow}${form}</div>` : ""}${list ? `<div class="c">${list}</div>` : ""}</div>`,
      c1,
    );
  }

  _paint(body, c1) {
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card style="${c1 ? `--team-c1:${c1}` : ""}">${body}</ha-card>`;
  }
}

if (!customElements.get("nfl-season-card")) {
  customElements.define("nfl-season-card", NflSeasonCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "nfl-season-card",
    name: "NFL Season Card",
    description: "Your team's record, division place, playoff seed, recent results and next games (Sports Live).",
    preview: true,
  });
  console.info(`%c NFL-SEASON-CARD %c v${CARD_VERSION} `, "color:#fff;background:#013369;font-weight:700", "color:#013369");
} else {
  // Another copy (e.g. the bundle and a single-card file both added as resources) got here first.
  console.warn(`nfl-season-card v${CARD_VERSION} was not loaded: another copy of nfl-season-card is already registered. Add the cards as one resource only.`);
}
