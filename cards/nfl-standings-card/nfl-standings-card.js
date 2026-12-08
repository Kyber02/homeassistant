/*
 * NFL Standings Card for Home Assistant
 * The whole league's standings, by division or by conference, from the Standings sensor
 * of the Sports Live (ESPN) integration (HACS: andrejkurlovic/ha-sports-live).
 */

const CARD_VERSION = "0.1.0";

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

const STYLES = `
  :host {
    --ns-tile: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    --ns-line: color-mix(in srgb, var(--primary-text-color) 11%, transparent);
    --ns-accent: var(--primary-color, #03a9f4);
  }
  ha-card { padding: 16px; container-type: inline-size; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .title { font-size: 1.15rem; font-weight: 700; color: var(--primary-text-color); }
  .title small { font-weight: 500; font-size: 0.85rem; color: var(--secondary-text-color); margin-left: 6px; }
  .seg { display: inline-flex; background: var(--ns-tile); border-radius: 999px; padding: 3px; gap: 2px; }
  .seg button {
    border: 0; background: none; color: var(--secondary-text-color); font: inherit; font-size: 0.8rem; font-weight: 600;
    padding: 4px 12px; border-radius: 999px; cursor: pointer;
  }
  .seg button[aria-pressed="true"] { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0,0,0,0.15); }
  .grid { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 14px; }
  @container (min-width: 620px) { .grid { grid-template-columns: 1fr 1fr; } }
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
  @container (max-width: 469px) { .grid:not(.div) .tm .nm, .grid.div .tm .nm { display: none; } }
  @container (min-width: 470px) { .tm .nk { display: none; } }
  @container (min-width: 620px) and (max-width: 819px) { .grid .tm .nm { display: none; } .grid .tm .nk { display: inline; } }
  @container (max-width: 299px) {
    th.hide-n, td.hide-n { display: none; }
    .seg { width: 100%; }
    .seg button { flex: 1; padding: 4px 6px; }
  }
  .tm .nk { overflow: hidden; text-overflow: ellipsis; }
`;

class NflStandingsCard extends HTMLElement {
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
    if (!config || !config.entity) throw new Error('Set "entity" to a Sports Live NFL standings sensor');
    const view = config.view === "conference" ? "conference" : "division";
    const conference = ["AFC", "NFC"].includes(String(config.conference).toUpperCase()) ? String(config.conference).toUpperCase() : "both";
    this._config = { show_logos: true, show_toggle: true, ...config, view, conference, team: config.team ? String(config.team).toUpperCase() : "" };
    this._view = view;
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
    return this._view === "conference" ? 12 : 14;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const s = reg.find((e) => e.platform === "sports_live" && /standings/.test(e.entity_id));
    return { entity: s?.entity_id || "sensor.sports_live_standings_nfl", team: "KC" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "sports_live" } } },
        { name: "team", selector: { text: {} } },
        {
          name: "view",
          selector: { select: { mode: "dropdown", options: [{ value: "division", label: "Divisions" }, { value: "conference", label: "Conferences (playoff seeds)" }] } },
        },
        {
          name: "conference",
          selector: { select: { mode: "dropdown", options: [{ value: "both", label: "Both" }, { value: "AFC", label: "AFC" }, { value: "NFC", label: "NFC" }] } },
        },
        { type: "grid", name: "", schema: [{ name: "show_logos", selector: { boolean: {} } }, { name: "show_toggle", selector: { boolean: {} } }] },
      ],
      computeLabel: (s) =>
        ({
          entity: "Sports Live standings sensor",
          team: "Your team's abbreviation (highlighted), e.g. KC",
          view: "Show",
          conference: "Conference",
          show_logos: "Team logos",
          show_toggle: "Divisions / conferences switch",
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

  _table(title, list, { seeds = false } = {}) {
    const ties = list.some((t) => t.t > 0);
    const rows = list
      .map((t, i) => {
        const mine = this._config.team && t.abbr === this._config.team;
        const cut = seeds && i === PLAYOFF_SPOTS;
        const logo = this._config.show_logos && t.logo
          ? `<img class="logo" src="${esc(t.logo)}" alt="" data-abbr="${esc(t.abbr)}">`
          : `<span class="chip">${esc(t.abbr)}</span>`;
        const streak = t.streak
          ? `<span class="${/^W/i.test(t.streak) ? "w" : /^L/i.test(t.streak) ? "l" : "muted"}">${esc(t.streak)}</span>`
          : "";
        const pct = t.pct.toFixed(3).replace(/^0/, "");
        return `<tr class="${mine ? "mine" : ""} ${cut ? "cut" : ""}" data-more>
          <td class="rk">${seeds ? (t.seed ?? i + 1) : i + 1}</td>
          <td class="team"><div class="tm">${logo}<span class="nm">${esc(t.name)}</span><span class="nk">${esc(String(t.name).split(" ").pop())}</span></div></td>
          <td>${t.w}</td><td>${t.l}</td>${ties ? `<td>${t.t}</td>` : ""}
          <td class="hide-n">${pct}</td>
          <td class="hide-n">${streak}</td>
        </tr>`;
      })
      .join("");
    return `<section class="group">
      <h3>${esc(title)}</h3>
      <table>
        <thead><tr><th></th><th class="team">Team</th><th>W</th><th>L</th>${ties ? "<th>T</th>" : ""}<th class="hide-n">PCT</th><th class="hide-n">STRK</th></tr></thead>
        <tbody>${rows}</tbody>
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
      const confs = this._config.conference === "both" ? ["AFC", "NFC"] : [this._config.conference];
      if (!teams.length) {
        body = `<div class="note">No standings yet. Sports Live updates them every few minutes.</div>`;
      } else if (this._view === "conference") {
        body = `<div class="grid">${confs
          .map((c) => this._table(c, this._sort(teams.filter((t) => t.conf === c)), { seeds: true }))
          .join("")}</div>
          <div class="note">Seeds 1–${PLAYOFF_SPOTS} make the playoffs; the dashed line is the cut-off.</div>`;
      } else {
        const tables = [];
        for (const c of confs) {
          for (const [div, members] of Object.entries(DIVISIONS[c])) {
            const list = this._sort(teams.filter((t) => members.includes(t.abbr)));
            if (list.length) tables.push(this._table(`${c} ${div}`, list));
          }
        }
        // Any team the division list doesn't know (e.g. a renamed abbreviation) is still shown.
        const placed = new Set(Object.values(DIVISIONS).flatMap((d) => Object.values(d).flat()));
        const other = teams.filter((t) => !placed.has(t.abbr) && confs.includes(t.conf));
        if (other.length) tables.push(this._table("Other", this._sort(other)));
        body = `<div class="grid div">${tables.join("")}</div>`;
      }
    }
    const toggle = this._config.show_toggle && s
      ? `<div class="seg" role="group" aria-label="Group by">
           <button type="button" data-view="division" aria-pressed="${this._view === "division"}">Divisions</button>
           <button type="button" data-view="conference" aria-pressed="${this._view === "conference"}">Conferences</button>
         </div>`
      : "";
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card>
        <div class="head"><div class="title">${esc(this._config.title || "NFL standings")}${season ? `<small>${esc(season)}</small>` : ""}</div>${toggle}</div>
        ${body}
      </ha-card>`;
  }

  _onClick(ev) {
    const btn = ev.target.closest("button[data-view]");
    if (btn) {
      this._view = btn.dataset.view;
      this._render();
      return;
    }
    if (ev.target.closest("[data-more]") && this._config) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }));
    }
  }
}

if (!customElements.get("nfl-standings-card")) {
  customElements.define("nfl-standings-card", NflStandingsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "nfl-standings-card",
    name: "NFL Standings Card",
    description: "The whole NFL's standings by division or conference (Sports Live).",
    preview: true,
  });
  console.info(`%c NFL-STANDINGS-CARD %c v${CARD_VERSION} `, "color:#fff;background:#013369;font-weight:700", "color:#013369");
}
