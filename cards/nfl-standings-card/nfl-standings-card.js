/*
 * NFL Standings Card for Home Assistant
 * The whole league's standings, by division or by conference, from the Standings sensor
 * of the Sports Live (ESPN) integration (HACS: andrejkurlovic/ha-sports-live).
 */

const CARD_VERSION = "0.2.1";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const known = (v) => v !== null && v !== undefined && v !== "" && v !== "N/A";

// ESPN's standings list each conference, not its divisions, so the divisions are fixed here.
const DIVISIONS = {
  AFC: { East: ["BUF", "MIA", "NE", "NYJ"], North: ["BAL", "CIN", "CLE", "PIT"], South: ["HOU", "IND", "JAX", "TEN"], West: ["DEN", "KC", "LV", "LAC"] },
  NFC: { East: ["DAL", "NYG", "PHI", "WSH"], North: ["CHI", "DET", "GB", "MIN"], South: ["ATL", "CAR", "NO", "TB"], West: ["ARI", "LAR", "SF", "SEA"] },
};
const ALIASES = { WAS: "WSH", JAC: "JAX", LA: "LAR", OAK: "LV", SD: "LAC" };
const PLAYOFF_SPOTS = 7;
const DIVISION_NAMES = Object.entries(DIVISIONS).flatMap(([c, d]) => Object.keys(d).map((n) => `${c} ${n}`));
const divisionMembers = (name) => {
  const [c, n] = String(name).split(" ");
  return DIVISIONS[c]?.[n] || [];
};

const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/^\./, "0."));
  return Number.isFinite(n) ? n : null;
};

function confOf(name, abbrs) {
  const n = String(name || "").toLowerCase();
  if (n.includes("american") || n === "afc") return "AFC";
  if (n.includes("national") || n === "nfc") return "NFC";
  // Fall back to the teams in the group.
  const afc = new Set(Object.values(DIVISIONS.AFC).flat());
  const hits = abbrs.filter((a) => afc.has(a)).length;
  return hits >= abbrs.length / 2 ? "AFC" : "NFC";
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
    --ns-tile: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    --ns-line: color-mix(in srgb, var(--primary-text-color) 11%, transparent);
    --ns-accent: var(--primary-color, #03a9f4);
  }
  ha-card { padding: 16px; container-type: inline-size; box-sizing: border-box; height: 100%; display: flex; flex-direction: column; }
  /* The tables scroll inside the card when it has a fixed height (a resized card, or max_height). */
  .scroll { flex: 1 1 auto; min-height: 0; }
  .scroll.capped { overflow-y: auto; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .title { font-size: 1.15rem; font-weight: 700; color: var(--primary-text-color); }
  .title small { font-weight: 500; font-size: 0.85rem; color: var(--secondary-text-color); margin-left: 6px; }
  .seg { display: inline-flex; background: var(--ns-tile); border-radius: 999px; padding: 3px; gap: 2px; }
  .seg button {
    border: 0; background: none; color: var(--secondary-text-color); font: inherit; font-size: 0.8rem; font-weight: 600;
    padding: 4px 12px; border-radius: 999px; cursor: pointer;
  }
  .seg button[aria-pressed="true"] { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0,0,0,0.15); }
  .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  select {
    font: inherit; font-size: 0.8rem; font-weight: 600; color: var(--primary-text-color); background: var(--ns-tile);
    border: 0; border-radius: 999px; padding: 6px 12px; cursor: pointer; max-width: 100%;
  }
  select option { color: #111; background: #fff; }
  .grid { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 14px; }
  @container (min-width: 620px) { .grid:not(.one) { grid-template-columns: 1fr 1fr; } }
  @container (min-width: 1000px) { .grid.div { grid-template-columns: repeat(4, 1fr); } .grid.div .tm .nm { display: none; } .grid.div .tm .nk { display: inline; } }
  .group h3 { margin: 0 0 4px; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--secondary-text-color); }
  table { width: 100%; border-collapse: collapse; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
  th { font-size: 0.72rem; font-weight: 600; color: var(--secondary-text-color); text-align: right; padding: 4px 4px; }
  th.team { text-align: left; }
  td { padding: 5px 4px; text-align: right; color: var(--primary-text-color); border-top: 1px solid var(--ns-line); white-space: nowrap; }
  td.rk { width: 1.4em; text-align: center; color: var(--secondary-text-color); font-size: 0.78rem; }
  td.team { text-align: left; max-width: 0; width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .tm { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .tm .nm { overflow: hidden; text-overflow: ellipsis; }
  .logo { width: 22px; height: 22px; flex-shrink: 0; object-fit: contain; box-sizing: border-box; padding: 2px; border-radius: 5px; background: #f3f4f6; }
  .chip {
    flex-shrink: 0; min-width: 30px; height: 20px; border-radius: 5px; padding: 0 4px; box-sizing: border-box;
    display: inline-flex; align-items: center; justify-content: center; font-size: 0.68rem; font-weight: 800;
    background: var(--ns-tile); color: var(--primary-text-color);
  }
  tr.mine td { background: color-mix(in srgb, var(--ns-accent) 14%, transparent); font-weight: 600; }
  tr.mine td:first-child { border-radius: 6px 0 0 6px; } tr.mine td:last-child { border-radius: 0 6px 6px 0; }
  tr.cut td { border-top: 2px dashed color-mix(in srgb, var(--ns-accent) 70%, transparent); }
  .w { color: var(--success-color, #43a047); } .l { color: var(--error-color, #db4437); }
  .muted { color: var(--secondary-text-color); }
  .note { margin-top: 10px; font-size: 0.75rem; color: var(--secondary-text-color); }
  .warning { color: var(--error-color, #db4437); }
  tr[data-more] { cursor: pointer; }
  /* Full names when there's room, nicknames when narrow, and fewer columns on the narrowest cards. */
  @container (max-width: 469px) { .tm .nm { display: none; } }
  @container (min-width: 470px) { .tm .nk { display: none; } }
  @container (min-width: 620px) and (max-width: 819px) { .grid:not(.one) .tm .nm { display: none; } .grid:not(.one) .tm .nk { display: inline; } }
  @container (max-width: 299px) {
    th.hide-n, td.hide-n { display: none; }
    .seg, select { width: 100%; }
    .seg button { flex: 1; padding: 4px 2px; }
    .seg .lg { display: none; }
    .tm .nm, .tm .nk { display: none; }
  }
  .tm .nk { overflow: hidden; text-overflow: ellipsis; }
  tr.gap td { border-top: 0; padding: 0; text-align: center; color: var(--secondary-text-color); line-height: 1; }

  /* layout: compact. Short rows (rank, team, record, streak), several groups side by side. */
  ha-card.compact .grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, max(170px, 22%)), 1fr)); gap: 12px 18px; }
  ha-card.compact .grid.one { grid-template-columns: 1fr; }
  .cl.long { columns: 170px 4; column-gap: 18px; }
  .cr { display: grid; grid-template-columns: 1.5em auto minmax(0, 1fr) auto 2.4em; align-items: center; gap: 6px;
    padding: 3px 4px; border-top: 1px solid var(--ns-line); font-size: 0.86rem; font-variant-numeric: tabular-nums;
    break-inside: avoid; cursor: pointer; color: var(--primary-text-color); }
  .cr .rk { text-align: center; color: var(--secondary-text-color); font-size: 0.76rem; }
  .cr .ab { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cr .sk { text-align: right; font-size: 0.76rem; }
  .cr .cf { font-size: 0.7rem; color: var(--secondary-text-color); }
  .cr.mine { background: color-mix(in srgb, var(--ns-accent) 14%, transparent); border-radius: 6px; font-weight: 600; }
  .cr.cut { border-top: 2px dashed color-mix(in srgb, var(--ns-accent) 70%, transparent); }
  .cr.gap { display: block; border-top: 0; padding: 0 4px; line-height: 1; color: var(--secondary-text-color); cursor: default; }
  .cr .logo { width: 20px; height: 20px; } .cr .chip { display: none; }
  @container (max-width: 199px) { .cr { grid-template-columns: 1.5em auto minmax(0, 1fr) auto; } .cr .sk { display: none; } }
  @container (min-width: 300px) { .seg .sh { display: none; } }
`;

class NflStandingsCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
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
    if (!config || !config.entity) throw new Error('Set "entity" to a Sports Live NFL standings sensor');
    const view = ["division", "conference", "league"].includes(config.view) ? config.view : "division";
    const conference = ["AFC", "NFC"].includes(String(config.conference).toUpperCase()) ? String(config.conference).toUpperCase() : "both";
    const division = DIVISION_NAMES.find((d) => d.toLowerCase() === String(config.division || "").trim().toLowerCase()) || "all";
    const controls = config.show_controls ?? config.show_toggle ?? true;
    this._config = {
      show_logos: true,
      layout: "table",
      ...config,
      show_controls: controls !== false,
      view,
      conference,
      division,
      team: config.team ? String(config.team).toUpperCase() : "",
    };
    // What's on screen; the buttons and dropdown change these without touching the saved config.
    this._view = view;
    this._division = division;
    this._conference = conference;
    this._sig = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._config?.entity];
    const sig = s ? s.last_updated : "-";
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() {
    if (this._config?.layout === "compact") return this._view === "division" && this._division !== "all" ? 3 : 7;
    if (this._view === "division" && this._division !== "all") return 4;
    if (this._view === "conference" && this._conference !== "both") return 9;
    return this._view === "league" ? 17 : 14;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 4, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const s = reg.find((e) => e.platform === "sports_live" && /standings/.test(e.entity_id));
    return { entity: s?.entity_id || "sensor.sports_live_standings_nfl", team: "KC", layout: "table" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "sports_live" } } },
        { name: "team", selector: { text: {} } },
        {
          name: "view",
          default: "division",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "division", label: "Division" },
                { value: "conference", label: "Conference (playoff seeds)" },
                { value: "league", label: "League (all 32 teams)" },
              ],
            },
          },
        },
        {
          name: "division",
          default: "all",
          selector: { select: { mode: "dropdown", options: [{ value: "all", label: "All divisions" }, ...DIVISION_NAMES.map((d) => ({ value: d, label: d }))] } },
        },
        {
          name: "conference",
          default: "both",
          selector: { select: { mode: "dropdown", options: [{ value: "both", label: "Both" }, { value: "AFC", label: "AFC" }, { value: "NFC", label: "NFC" }] } },
        },
        {
          type: "grid",
          name: "",
          schema: [
            {
              name: "layout",
              default: "table",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "table", label: "Table: full names and every column" },
                    { value: "compact", label: "Compact: short rows, groups side by side" },
                  ],
                },
              },
            },
            { name: "max_rows", selector: { number: { min: 1, max: 32, step: 1, mode: "box" } } },
            { name: "max_height", selector: { number: { min: 120, max: 2000, step: 10, mode: "box", unit_of_measurement: "px" } } },
          ],
        },
        { type: "grid", name: "", schema: [{ name: "show_logos", default: true, selector: { boolean: {} } }, { name: "show_controls", default: true, selector: { boolean: {} } }] },
      ],
      computeLabel: (s) =>
        ({
          entity: "Sports Live standings sensor",
          team: "Your team's abbreviation (highlighted), e.g. KC",
          view: "Show first",
          division: "Division (for the division view)",
          conference: "Conference (for the conference view)",
          layout: "Layout",
          max_rows: "Teams per table (your team is always shown)",
          max_height: "Maximum height (scrolls past it)",
          show_logos: "Team logos",
          show_controls: "Let me switch views on the card",
        })[s.name],
    };
  }

  // Every team as { abbr, name, logo, w, l, t, pct, streak, seed, conf }.
  _teams(groups) {
    const teams = [];
    for (const g of groups) {
      const rows = Array.isArray(g.standings) ? g.standings : [];
      const abbrs = rows.map((r) => ALIASES[r.team_abbrev] || r.team_abbrev);
      const conf = confOf(g.name, abbrs);
      rows.forEach((r, i) => {
        const abbr = ALIASES[r.team_abbrev] || r.team_abbrev || "";
        const w = num(r.wins) ?? 0;
        const l = num(r.losses) ?? 0;
        const t = num(r.draws) ?? 0;
        const games = w + l + t;
        teams.push({
          abbr,
          name: r.team_name || abbr,
          logo: r.team_logo,
          w,
          l,
          t,
          pct: num(r.win_pct) ?? (games ? (w + t / 2) / games : 0),
          streak: known(r.streak) ? String(r.streak) : "",
          seed: num(r.playoff_seed),
          order: i,
          conf,
        });
      });
    }
    return teams;
  }

  _sort(list) {
    return [...list].sort((a, b) => {
      if (a.seed != null && b.seed != null && a.seed !== b.seed) return a.seed - b.seed;
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.w !== a.w) return b.w - a.w;
      return a.order - b.order;
    });
  }

  // Which rows to show: the first max_rows, plus your team if it's further down.
  _limit(list) {
    const max = parseInt(this._config.max_rows, 10);
    const keep = list.map((t, i) => !(max > 0) || i < max || (this._config.team && t.abbr === this._config.team));
    // A "⋯" row before a shown row that follows hidden ones, and at the end if the last rows are hidden.
    return { keep, gapBefore: (i) => keep[i] && i > 0 && !keep[i - 1], gapAfter: !keep[keep.length - 1] };
  }

  _compact(title, list, { seeds = false, conf = false } = {}) {
    const { keep, gapBefore, gapAfter } = this._limit(list);
    const rows = list
      .map((t, i) => {
        if (!keep[i]) return "";
        const mine = this._config.team && t.abbr === this._config.team;
        const cut = seeds && i === PLAYOFF_SPOTS;
        const logo = this._config.show_logos && t.logo ? `<img class="logo" src="${esc(t.logo)}" alt="" data-abbr="">` : "";
        const sk = t.streak ? `<span class="sk ${/^W/i.test(t.streak) ? "w" : /^L/i.test(t.streak) ? "l" : "muted"}">${esc(t.streak)}</span>` : `<span class="sk"></span>`;
        return `${gapBefore(i) ? `<div class="cr gap">⋯</div>` : ""}<div class="cr ${mine ? "mine" : ""} ${cut ? "cut" : ""}" data-more title="${esc(t.name)}">
          <span class="rk">${seeds ? (t.seed ?? i + 1) : i + 1}</span>${logo || "<span></span>"}
          <span class="ab">${esc(t.abbr)}${conf ? ` <span class="cf">${esc(t.conf)}</span>` : ""}</span>
          <span>${t.w}-${t.l}${t.t > 0 ? `-${t.t}` : ""}</span>${sk}
        </div>`;
      })
      .join("") + (gapAfter ? `<div class="cr gap">⋯</div>` : "");
    return `<section class="group"><h3>${esc(title)}</h3><div class="cl ${keep.filter(Boolean).length > 8 ? "long" : ""}">${rows}</div></section>`;
  }

  _table(title, list, opts = {}) {
    if (this._config.layout === "compact") return this._compact(title, list, opts);
    const { seeds = false, conf = false } = opts;
    const { keep, gapBefore, gapAfter } = this._limit(list);
    const ties = list.some((t) => t.t > 0);
    const cols = 5 + (conf ? 1 : 0) + (ties ? 1 : 0);
    const rows = list
      .map((t, i) => {
        if (!keep[i]) return "";
        const mine = this._config.team && t.abbr === this._config.team;
        const cut = seeds && i === PLAYOFF_SPOTS;
        const logo = this._config.show_logos && t.logo
          ? `<img class="logo" src="${esc(t.logo)}" alt="" data-abbr="${esc(t.abbr)}">`
          : `<span class="chip">${esc(t.abbr)}</span>`;
        const streak = t.streak
          ? `<span class="${/^W/i.test(t.streak) ? "w" : /^L/i.test(t.streak) ? "l" : "muted"}">${esc(t.streak)}</span>`
          : "";
        const pct = t.pct.toFixed(3).replace(/^0/, "");
        return `${gapBefore(i) ? `<tr class="gap"><td colspan="${cols}">⋯</td></tr>` : ""}<tr class="${mine ? "mine" : ""} ${cut ? "cut" : ""}" data-more>
          <td class="rk">${seeds ? (t.seed ?? i + 1) : i + 1}</td>
          <td class="team"><div class="tm">${logo}<span class="nm">${esc(t.name)}</span><span class="nk">${esc(String(t.name).split(" ").pop())}</span></div></td>
          ${conf ? `<td class="hide-n muted cf">${esc(t.conf)}</td>` : ""}
          <td>${t.w}</td><td>${t.l}</td>${ties ? `<td>${t.t}</td>` : ""}
          <td class="hide-n">${pct}</td>
          <td class="hide-n">${streak}</td>
        </tr>`;
      })
      .join("");
    return `<section class="group">
      <h3>${esc(title)}</h3>
      <table>
        <thead><tr><th></th><th class="team">Team</th>${conf ? '<th class="hide-n">CONF</th>' : ""}<th>W</th><th>L</th>${ties ? "<th>T</th>" : ""}<th class="hide-n">PCT</th><th class="hide-n">STRK</th></tr></thead>
        <tbody>${rows}${gapAfter ? `<tr class="gap"><td colspan="${cols}">⋯</td></tr>` : ""}</tbody>
      </table>
    </section>`;
  }

  _render() {
    if (!this._config || !this._hass) return;
    const s = this._hass.states[this._config.entity];
    let body;
    let season = "";
    if (!s) {
      body = `<div class="warning">Entity not found: ${esc(this._config.entity)}</div>`;
    } else {
      const groups = Array.isArray(s.attributes.standings_groups) ? s.attributes.standings_groups : [];
      season = known(s.attributes.season) ? s.attributes.season : "";
      const teams = this._teams(groups);
      if (!teams.length) {
        body = `<div class="note">No standings yet. Sports Live updates them every few minutes.</div>`;
      } else if (this._view === "league") {
        const list = [...teams].sort((a, b) => b.pct - a.pct || b.w - a.w || (a.seed ?? 99) - (b.seed ?? 99) || a.order - b.order);
        body = `<div class="grid one">${this._table("NFL", list, { conf: true })}</div>`;
      } else if (this._view === "conference") {
        const confs = this._conference === "both" ? ["AFC", "NFC"] : [this._conference];
        body = `<div class="grid ${confs.length === 1 ? "one" : ""}">${confs
          .map((c) => this._table(c, this._sort(teams.filter((t) => t.conf === c)), { seeds: true }))
          .join("")}</div>
          ${this._config.layout === "compact" ? "" : `<div class="note">Seeds 1–${PLAYOFF_SPOTS} make the playoffs; the dashed line is the cut-off.</div>`}`;
      } else {
        const names = this._division === "all" ? DIVISION_NAMES : [this._division];
        const tables = [];
        for (const name of names) {
          const list = this._sort(teams.filter((t) => divisionMembers(name).includes(t.abbr)));
          if (list.length) tables.push(this._table(name, list));
        }
        if (this._division === "all") {
          // Any team the division list doesn't know (e.g. a renamed abbreviation) is still shown.
          const placed = new Set(DIVISION_NAMES.flatMap(divisionMembers));
          const other = teams.filter((t) => !placed.has(t.abbr));
          if (other.length) tables.push(this._table("Other", this._sort(other)));
        }
        body = `<div class="grid ${names.length === 1 ? "one" : "div"}">${tables.join("")}</div>`;
      }
    }
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card class="${this._config.layout === "compact" ? "compact" : ""}">
        <div class="head"><div class="title">${esc(this._config.title || "NFL standings")}${season ? `<small>${esc(season)}</small>` : ""}</div></div>
        ${this._config.show_controls && s ? this._controls() : ""}
        <div class="scroll ${capped(this._config) ? "capped" : ""}" style="${maxHeight(this._config.max_height)}">${body}</div>
      </ha-card>`;
  }

  _controls() {
    const btn = (v, label, short) =>
      `<button type="button" data-view="${v}" aria-pressed="${this._view === v}" aria-label="${label}"><span class="lg">${label}</span><span class="sh">${short}</span></button>`;
    let pick = "";
    if (this._view === "division") {
      const opts = [["all", "All divisions"], ...DIVISION_NAMES.map((d) => [d, d])];
      pick = `<select data-pick="division" aria-label="Division">${opts
        .map(([v, l]) => `<option value="${esc(v)}" ${v === this._division ? "selected" : ""}>${esc(l)}</option>`)
        .join("")}</select>`;
    } else if (this._view === "conference") {
      pick = `<select data-pick="conference" aria-label="Conference">${[["both", "AFC and NFC"], ["AFC", "AFC"], ["NFC", "NFC"]]
        .map(([v, l]) => `<option value="${v}" ${v === this._conference ? "selected" : ""}>${l}</option>`)
        .join("")}</select>`;
    }
    return `<div class="controls">
      <div class="seg" role="group" aria-label="Standings view">${btn("division", "Division", "Div")}${btn("conference", "Conference", "Conf")}${btn("league", "League", "NFL")}</div>
      ${pick}
    </div>`;
  }

  _onClick(ev) {
    const btn = ev.target.closest("button[data-view]");
    if (btn) {
      this._view = btn.dataset.view;
      this._render();
      return;
    }
    if (ev.target.closest("select")) return;
    if (ev.target.closest("[data-more]") && this._config) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }));
    }
  }

  _onChange(ev) {
    const sel = ev.target.closest("select[data-pick]");
    if (!sel) return;
    if (sel.dataset.pick === "division") this._division = sel.value;
    else this._conference = sel.value;
    this._render();
  }
}

if (!customElements.get("nfl-standings-card")) {
  customElements.define("nfl-standings-card", NflStandingsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "nfl-standings-card",
    name: "NFL Standings Card",
    description: "NFL standings for one division, a conference or the whole league (Sports Live).",
    preview: true,
  });
  console.info(`%c NFL-STANDINGS-CARD %c v${CARD_VERSION} `, "color:#fff;background:#013369;font-weight:700", "color:#013369");
} else {
  // Another copy (e.g. the bundle and a single-card file both added as resources) got here first.
  console.warn(`nfl-standings-card v${CARD_VERSION} was not loaded: another copy of nfl-standings-card is already registered. Add the cards as one resource only.`);
}
