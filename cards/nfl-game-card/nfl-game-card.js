/*
 * NFL Game Card for Home Assistant
 * A game-day card for one team, driven by a Team Tracker sensor (HACS: vasqued2/ha-teamtracker).
 * It changes with the game: countdown before kickoff, live score and field position
 * during the game, and the result afterwards.
 */

const CARD_VERSION = "0.3.0";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const hasValue = (v) => v !== null && v !== undefined && v !== "";

function hexColor(c) {
  if (!c) return null;
  let s = String(c).trim();
  if (!s.startsWith("#")) s = `#${s}`;
  return /^#[0-9a-f]{6}$/i.test(s) ? s : null;
}

// Black or white text, whichever reads better on the given background.
function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? "#111111" : "#ffffff";
}

// Team Tracker gives win probability as a fraction (0.78) or a percentage (78).
function percent(v) {
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return null;
  return clamp(n <= 1 ? n * 100 : n, 0, 100);
}

function quarterLabel(q) {
  const n = parseInt(q, 10);
  if (!Number.isFinite(n)) return hasValue(q) ? String(q) : "";
  if (n <= 4) return `Q${n}`;
  return n === 5 ? "OT" : `${n - 4}OT`;
}

// "2nd & 6 at DEN 34" → { down: "2nd & 6", side: "DEN", yard: 34, toGo: 6 }
function parseSituation(text) {
  if (!text) return null;
  const s = String(text);
  const at = s.match(/\bat\s+(?:([A-Z]{2,4})\s+)?(\d{1,2})\b/);
  const dist = s.match(/&\s*(\d+|goal)/i) || s.match(/\band\s+(\d+|goal)/i);
  return {
    down: s.replace(/\s+at\s+.*$/, "").trim(),
    side: at ? at[1] || null : null,
    yard: at ? parseInt(at[2], 10) : null,
    toGo: dist ? (/goal/i.test(dist[1]) ? "goal" : parseInt(dist[1], 10)) : null,
  };
}

function countdown(ms) {
  if (ms <= 0) return "Kickoff";
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d >= 2) return `${d} days`;
  if (d === 1) return `1 day ${h} h`;
  if (h > 0) return `${h} h ${m} m`;
  return `${m} min`;
}

const STYLES = `
  :host {
    --ng-tile: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    --ng-line: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
    --ng-live: var(--error-color, #db4437);
    --ng-win: var(--success-color, #43a047);
    --ng-loss: var(--secondary-text-color, #727272);
    --ng-accent: var(--warning-color, #ffa000);
  }
  ha-card { padding: 18px; overflow: hidden; container-type: inline-size; }
  ha-card.celebrate { animation: celebrate 1s ease-in-out 6; animation-delay: var(--celebrate-delay, 0s); }
  @keyframes celebrate {
    50% { box-shadow: inset 0 0 0 4px var(--team-c1), 0 0 0 3px var(--team-c2), 0 0 28px 4px var(--team-c1); }
  }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px;
    font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; white-space: nowrap;
  }
  .chip.live { background: var(--ng-live); color: #fff; }
  .chip.live .dot { width: 6px; height: 6px; border-radius: 50%; background: #fff; animation: pulse 1.4s ease-in-out infinite; }
  .chip.win { background: var(--ng-win); color: #fff; }
  .chip.loss, .chip.plain { background: var(--ng-tile); color: var(--primary-text-color); }
  .meta { font-size: 0.85rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .clock { font-size: 1.15rem; font-weight: 700; color: var(--ng-accent); font-variant-numeric: tabular-nums; white-space: nowrap; }

  .matchup { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; margin-top: 14px; }
  .side { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 4px; min-width: 0; cursor: pointer; }
  .side .name { font-weight: 600; color: var(--primary-text-color); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .side .sub { font-size: 0.8rem; color: var(--secondary-text-color); }
  .vs { font-size: 1.1rem; font-weight: 600; color: var(--secondary-text-color); }

  .badge {
    position: relative; flex-shrink: 0; width: 52px; height: 52px; border-radius: 14px; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.05rem; letter-spacing: 0.02em;
    background: var(--c1); color: var(--c1-text); border: 3px solid var(--c2);
  }
  .badge.sm { width: 40px; height: 40px; border-radius: 10px; font-size: 0.85rem; border-width: 2px; }
  .badge.logo { background: #f3f4f6; border: 1px solid var(--ng-line); }
  .badge img { position: absolute; inset: 4px; width: calc(100% - 8px); height: calc(100% - 8px); object-fit: contain; }
  .badge.logo span { visibility: hidden; }

  .countdown { margin-top: 14px; text-align: center; background: var(--ng-tile); border-radius: 14px; padding: 12px; }
  .countdown .big { font-size: 2rem; font-weight: 800; line-height: 1.1; color: var(--ng-accent); font-variant-numeric: tabular-nums; }
  .countdown .when { margin-top: 2px; font-size: 0.85rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 64px), 1fr)); gap: 8px; margin-top: 10px; }
  .tile { background: var(--ng-tile); border-radius: 10px; padding: 8px 10px; min-width: 0; }
  .tile .l { font-size: 0.75rem; color: var(--secondary-text-color); }
  .tile .v { font-weight: 600; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .rows { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
  .row { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; cursor: pointer; }
  .row .who { min-width: 0; }
  .row .name { font-weight: 600; color: var(--primary-text-color); display: flex; align-items: center; gap: 6px; min-width: 0; }
  .row .name .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row.trail .name { font-weight: 500; color: var(--secondary-text-color); }
  .row .sub { font-size: 0.78rem; color: var(--secondary-text-color); display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .row .score { font-size: 2.4rem; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; color: var(--primary-text-color); }
  .row.trail .score { color: var(--secondary-text-color); }
  .ball { width: 16px; height: 11px; flex-shrink: 0; }
  .tos { display: inline-flex; gap: 3px; }
  .tos i { width: 6px; height: 6px; border-radius: 50%; background: var(--ng-accent); }
  .tos i.used { background: var(--ng-line); }

  .situation { margin-top: 12px; background: var(--ng-tile); border-radius: 12px; padding: 10px 12px; }
  .situation .dd { font-weight: 600; color: var(--primary-text-color); }
  .situation .play { margin-top: 3px; font-size: 0.85rem; line-height: 1.35; color: var(--secondary-text-color); }

  .field { position: relative; height: 28px; margin-top: 10px; border-radius: 7px; overflow: hidden; background: #2e6b3f; }
  .field .ez { position: absolute; top: 0; bottom: 0; width: 8%; }
  .field .ez.l { left: 0; background: var(--team-c1); }
  .field .ez.r { right: 0; background: var(--opp-c1); }
  .field .lines { position: absolute; left: 8%; right: 8%; top: 0; bottom: 0;
    background: repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), rgba(255,255,255,0.28) calc(10% - 1px) 10%); }
  .field .los { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: #4ea1ff; }
  .field .fd { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: #ffd400; }
  .field .fb { position: absolute; top: 7px; width: 20px; height: 14px; margin-left: -10px; border-radius: 50%;
    background: #8b4513; border: 2px solid #fff; box-sizing: border-box; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 0.72rem; color: var(--secondary-text-color); }
  .legend span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
  .legend i { width: 10px; height: 3px; }
  .legend b { font-weight: inherit; }

  .prob { margin-top: 12px; }
  .prob .row-l { display: flex; justify-content: space-between; gap: 8px; font-size: 0.78rem; white-space: nowrap; color: var(--secondary-text-color); margin-bottom: 5px; }
  .prob .bar { display: flex; height: 6px; border-radius: 3px; overflow: hidden; background: var(--ng-line); }

  .final { margin-top: 14px; display: flex; align-items: center; justify-content: center; gap: clamp(6px, 4cqi, 14px); min-width: 0; }
  .final .num { font-size: clamp(2.2rem, 18cqi, 3rem); font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; color: var(--primary-text-color); }
  .final .num.lost { color: var(--secondary-text-color); }
  .final .dash { font-size: 1.5rem; color: var(--secondary-text-color); }
  .foot { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--ng-line); font-size: 0.85rem;
    color: var(--secondary-text-color); display: flex; justify-content: space-between; gap: 8px; }
  .foot > span:last-child { text-align: right; }
  .nowrap { white-space: nowrap; }

  /* Wide cards put the details beside the score instead of under it. */
  @container (min-width: 560px) {
    .body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0 22px; align-items: start; }
    .body > .pb > :first-child { margin-top: 14px; }
  }

  /* Compact layout: two team lines and a one-line summary. */
  .compact .rows { margin-top: 10px; gap: 6px; }
  .compact .row .score { font-size: 1.7rem; }
  .mini { margin-top: 10px; font-size: 0.85rem; color: var(--secondary-text-color);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini b { color: var(--ng-accent); font-variant-numeric: tabular-nums; }

  /* Narrow cards, e.g. half width on a phone. */
  @container (max-width: 250px) {
    .final .badge { display: none; }
    .prob .wp { display: none; }
    .legend .long { display: none; }
    .countdown .big { font-size: 1.7rem; }
    .foot { flex-direction: column; gap: 2px; }
    .foot > span:last-child { text-align: left; }
    .row { grid-template-columns: 30px minmax(0, 1fr) auto; gap: 8px; }
    .row .badge.sm { width: 30px; height: 30px; border-radius: 8px; font-size: 0.68rem; }
    .row .score { font-size: 2rem; }
    .row .sub .rec { display: none; }
    .tile { padding: 6px 8px; }
    .tile .v { white-space: normal; overflow-wrap: anywhere; }
  }
  @container (min-width: 251px) { .legend .short { display: none; } }

  .empty { display: flex; align-items: center; gap: 14px; margin-top: 12px; }
  .empty .t { font-weight: 600; color: var(--primary-text-color); }
  .empty .s { font-size: 0.85rem; color: var(--secondary-text-color); }
  .warning { color: var(--error-color, #db4437); }

  @keyframes pulse { 50% { opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) {
    ha-card.celebrate, .chip.live .dot { animation: none; }
  }
`;

const BALL = `<svg class="ball" viewBox="0 0 16 11" role="img" aria-label="Has the ball"><ellipse cx="8" cy="5.5" rx="7.5" ry="5" fill="#8b4513"/><path d="M4.5 5.5h7M6 4v3M8 4v3M10 4v3" stroke="#fff" stroke-width="1"/></svg>`;

class NflGameCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    // A logo that fails to load falls back to the coloured badge underneath it.
    this.shadowRoot.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (img?.tagName === "IMG" && img.parentElement?.classList.contains("badge")) {
          img.parentElement.classList.remove("logo");
          img.remove();
        }
      },
      true,
    );
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error('Set "entity" to a Team Tracker sensor, e.g. sensor.chiefs');
    }
    this._config = {
      show_logos: true,
      show_field: true,
      show_last_play: true,
      show_win_probability: true,
      show_odds: true,
      celebrate: true,
      layout: "full",
      ...config,
    };
    this._sig = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._config?.entity];
    const sig = s ? `${s.state}|${s.last_updated}` : "-";
    if (sig === this._sig) return;
    this._sig = sig;
    this._checkScore(s);
    this._render();
  }

  connectedCallback() {
    // Keep the kickoff countdown current, without redrawing the card.
    if (!this._timer) this._timer = setInterval(() => this._tick(), 30000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._timer = null;
  }

  _tick() {
    const s = this._hass?.states[this._config?.entity];
    const el = this.shadowRoot.querySelector("[data-countdown]");
    if (!s || s.state !== "PRE" || !el) return;
    const kickoff = Date.parse(s.attributes.date);
    if (!Number.isNaN(kickoff)) el.textContent = countdown(kickoff - Date.now());
  }

  getCardSize() {
    return this._config?.layout === "compact" ? 3 : 5;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const tt = reg.find((e) => e.platform === "teamtracker");
    return { entity: tt?.entity_id || "sensor.chiefs", layout: "full" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "teamtracker" } } },
        {
          name: "layout",
          default: "full",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "full", label: "Full: everything, side by side when the card is wide" },
                { value: "compact", label: "Compact: score lines and a one-line summary" },
              ],
            },
          },
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "show_logos", default: true, selector: { boolean: {} } },
            { name: "show_field", default: true, selector: { boolean: {} } },
            { name: "show_last_play", default: true, selector: { boolean: {} } },
            { name: "show_win_probability", default: true, selector: { boolean: {} } },
            { name: "show_odds", default: true, selector: { boolean: {} } },
            { name: "celebrate", default: true, selector: { boolean: {} } },
          ],
        },
      ],
      computeLabel: (s) =>
        ({
          entity: "Team Tracker sensor",
          layout: "Layout",
          show_logos: "Team logos",
          show_field: "Field position",
          show_last_play: "Last play",
          show_win_probability: "Win probability",
          show_odds: "Betting odds",
          celebrate: "Flash the card when your team scores",
        })[s.name],
    };
  }

  // Flash the card when your team's score goes up during a game.
  _checkScore(s) {
    if (!s) return;
    const score = parseInt(s.attributes.team_score, 10);
    const prev = this._lastScore;
    this._lastScore = Number.isFinite(score) ? score : prev;
    if (this._config.celebrate && s.state === "IN" && Number.isFinite(prev) && Number.isFinite(score) && score > prev) {
      this._celebrateUntil = Date.now() + 6000;
    }
  }

  _team(a, prefix) {
    const colors = Array.isArray(a[`${prefix}_colors`]) ? a[`${prefix}_colors`] : [];
    const c1 = hexColor(colors[0]) || (prefix === "team" ? "#3a3f4b" : "#5a606c");
    let c2 = hexColor(colors[1]) || c1;
    if (c2.toLowerCase() === c1.toLowerCase()) c2 = "transparent";
    return {
      abbr: a[`${prefix}_abbr`] || "",
      name: a[`${prefix}_name`] || a[`${prefix}_abbr`] || "",
      record: a[`${prefix}_record`],
      rank: a[`${prefix}_rank`],
      logo: a[`${prefix}_logo`],
      id: a[`${prefix}_id`],
      score: a[`${prefix}_score`],
      timeouts: a[`${prefix}_timeouts`],
      winner: a[`${prefix}_winner`],
      prob: percent(a[`${prefix}_win_probability`]),
      homeaway: a[`${prefix}_homeaway`],
      url: a[`${prefix}_url`],
      c1,
      c2,
    };
  }

  _badge(t, small = false) {
    const logo = this._config.show_logos && t.logo;
    return `
      <div class="badge ${small ? "sm" : ""} ${logo ? "logo" : ""}"
           style="--c1:${t.c1};--c1-text:${textOn(t.c1)};--c2:${t.c2}">
        <span>${esc(t.abbr)}</span>${logo ? `<img src="${esc(t.logo)}" alt="${esc(t.name)}">` : ""}
      </div>`;
  }

  _when(dateStr) {
    const t = Date.parse(dateStr);
    if (Number.isNaN(t)) return "";
    const locale = this._hass.locale || {};
    const lang = locale.language || undefined;
    const opts = { weekday: "short", hour: "numeric", minute: "2-digit" };
    if (locale.time_format === "12") opts.hour12 = true;
    if (locale.time_format === "24") opts.hour12 = false;
    const sameWeek = Math.abs(t - Date.now()) < 6 * 86400000;
    if (!sameWeek) Object.assign(opts, { month: "short", day: "numeric" });
    try {
      return new Date(t).toLocaleString(lang, opts);
    } catch (_) {
      return new Date(t).toLocaleString(undefined, opts);
    }
  }

  _timeouts(n) {
    const left = parseInt(n, 10);
    if (!Number.isFinite(left)) return "";
    const dots = [0, 1, 2].map((i) => `<i class="${i < left ? "" : "used"}"></i>`).join("");
    return `<span class="tos" title="${left} timeout${left === 1 ? "" : "s"} left" aria-label="${left} timeouts left">${dots}</span>`;
  }

  _pre(a, team, opp) {
    const kickoff = Date.parse(a.date);
    const big = Number.isNaN(kickoff) ? a.kickoff_in || "Soon" : countdown(kickoff - Date.now());
    const when = this._when(a.date);
    const place = hasValue(a.venue) ? a.venue : a.location;
    const tiles = [];
    if (this._config.show_odds && hasValue(a.odds)) tiles.push(["Spread", a.odds]);
    if (this._config.show_odds && hasValue(a.overunder)) tiles.push(["Over/under", a.overunder]);
    const head = `
      <div class="head">
        <span class="chip plain">${team.homeaway === "away" ? "Away" : "Home"}</span>
        ${hasValue(a.tv_network) ? `<span class="meta">${esc(a.tv_network)}</span>` : ""}
      </div>`;
    if (this._compact) {
      const line = [when, place].filter(hasValue).map(esc).join(" · ");
      return `${head}
        <div class="rows">${this._scoreRow(team, opp, false, false)}${this._scoreRow(opp, team, false, false)}</div>
        <div class="mini" title="${esc(place || "")}"><b data-countdown>${esc(big)}</b>${line ? ` · ${line}` : ""}</div>`;
    }
    return `${head}
      <div class="body"><div class="pa">
      <div class="matchup">
        <div class="side" data-action="more-info">${this._badge(team)}<div class="name">${esc(team.name)}</div>${hasValue(team.record) ? `<div class="sub">${esc(team.record)}</div>` : ""}</div>
        <div class="vs">${team.homeaway === "away" ? "at" : "vs"}</div>
        <div class="side" data-action="more-info">${this._badge(opp)}<div class="name">${esc(opp.name)}</div>${hasValue(opp.record) ? `<div class="sub">${esc(opp.record)}</div>` : ""}</div>
      </div>
      </div><div class="pb">
      <div class="countdown">
        <div class="big" data-countdown>${esc(big)}</div>
        ${when ? `<div class="when">${esc(when)}</div>` : ""}
        ${hasValue(place) ? `<div class="when" title="${esc(place)}">${esc(place)}</div>` : ""}
      </div>
      ${tiles.length ? `<div class="tiles">${tiles.map(([l, v]) => `<div class="tile"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div></div>`).join("")}</div>` : ""}
      </div></div>`;
  }

  _scoreRow(t, other, hasBall, showScore = true) {
    const lead = !showScore || !(parseInt(t.score, 10) < parseInt(other.score, 10));
    return `
      <div class="row ${lead ? "" : "trail"}" data-action="more-info">
        ${this._badge(t, true)}
        <div class="who">
          <div class="name"><span class="nm">${esc(t.name)}</span>${hasBall ? BALL : ""}</div>
          <div class="sub">${hasValue(t.record) ? `<span class="rec">${esc(t.record)}</span>` : ""}${this._timeouts(t.timeouts)}</div>
        </div>
        ${showScore ? `<div class="score">${hasValue(t.score) ? esc(t.score) : "0"}</div>` : ""}
      </div>`;
  }

  _field(a, team, opp) {
    const sit = parseSituation(a.down_distance_text);
    if (!sit || sit.yard == null) return "";
    const has = String(a.possession ?? "");
    const teamBall = has && has === String(team.id ?? "");
    const oppBall = has && has === String(opp.id ?? "");
    if (!teamBall && !oppBall) return "";
    // Yards from your team's goal line (your end zone is on the left).
    let fromLeft;
    if (!sit.side || sit.yard === 50) fromLeft = 50;
    else if (sit.side === team.abbr) fromLeft = sit.yard;
    else if (sit.side === opp.abbr) fromLeft = 100 - sit.yard;
    else return "";
    const dir = teamBall ? 1 : -1;
    let fd = null;
    if (sit.toGo === "goal") fd = teamBall ? 100 : 0;
    else if (Number.isFinite(sit.toGo)) fd = clamp(fromLeft + dir * sit.toGo, 0, 100);
    const pos = (y) => (8 + (y / 100) * 84).toFixed(2);
    const label = `Ball on the ${sit.side ? `${sit.side} ` : ""}${sit.yard}`;
    return `
      <div class="field" role="img" aria-label="${esc(label)}">
        <div class="ez l"></div><div class="ez r"></div><div class="lines"></div>
        <div class="los" style="left:${pos(fromLeft)}%"></div>
        ${fd != null ? `<div class="fd" style="left:${pos(fd)}%"></div>` : ""}
        <div class="fb" style="left:${pos(fromLeft)}%"></div>
      </div>
      <div class="legend">
        <span><i style="background:#4ea1ff"></i><b class="long">Line of scrimmage</b><b class="short">Scrimmage</b></span>
        ${fd != null ? `<span><i style="background:#ffd400"></i>First down</span>` : ""}
      </div>`;
  }

  _in(a, team, opp) {
    const has = String(a.possession ?? "");
    const teamBall = has && has === String(team.id ?? "");
    const oppBall = has && has === String(opp.id ?? "");
    const q = quarterLabel(a.quarter);
    const clock = [q, a.clock].filter(hasValue).join(" · ");
    const sit = parseSituation(a.down_distance_text);
    const situation =
      sit?.down || (this._config.show_last_play && hasValue(a.last_play))
        ? `<div class="situation">
             ${sit?.down ? `<div class="dd">${esc(a.down_distance_text)}</div>` : ""}
             ${this._config.show_last_play && hasValue(a.last_play) ? `<div class="play">${esc(a.last_play)}</div>` : ""}
           </div>`
        : "";
    const prob =
      this._config.show_win_probability && team.prob != null
        ? `<div class="prob">
             <div class="row-l"><span>${esc(team.abbr)} ${Math.round(team.prob)}%</span><span class="wp">Win probability</span><span>${esc(opp.abbr)} ${Math.round(100 - team.prob)}%</span></div>
             <div class="bar"><div style="width:${team.prob}%;background:${team.c1}"></div><div style="width:${100 - team.prob}%;background:${opp.c1}"></div></div>
           </div>`
        : "";
    const head = `
      <div class="head">
        <span class="chip live"><span class="dot"></span>Live</span>
        <span class="clock">${esc(clock)}</span>
      </div>`;
    const rows = `
      <div class="rows">
        ${this._scoreRow(team, opp, teamBall)}
        ${this._scoreRow(opp, team, oppBall)}
      </div>`;
    if (this._compact) {
      const bits = [];
      if (sit?.down) bits.push(esc(a.down_distance_text));
      if (this._config.show_win_probability && team.prob != null) bits.push(`${esc(team.abbr)} ${Math.round(team.prob)}% to win`);
      return `${head}${rows}${bits.length ? `<div class="mini">${bits.join(" · ")}</div>` : ""}`;
    }
    const extra = `${situation}${this._config.show_field ? this._field(a, team, opp) : ""}${prob}`;
    return `${head}<div class="body"><div class="pa">${rows}</div>${extra.trim() ? `<div class="pb">${extra}</div>` : ""}</div>`;
  }

  _post(a, team, opp) {
    const ts = parseInt(team.score, 10);
    const os = parseInt(opp.score, 10);
    let result = "Final";
    let cls = "plain";
    if (team.winner === true || team.winner === "true" || (Number.isFinite(ts) && ts > os)) [result, cls] = ["Win", "win"];
    else if (opp.winner === true || opp.winner === "true" || (Number.isFinite(ts) && ts < os)) [result, cls] = ["Loss", "loss"];
    else if (Number.isFinite(ts) && ts === os) result = "Tie";
    const head = `
      <div class="head">
        <span class="chip ${cls}">${result}</span>
        <span class="meta">Final${a.quarter > 4 ? "/OT" : ""}</span>
      </div>`;
    if (this._compact) {
      const line = [this._when(a.date), a.venue].filter(hasValue).join(" · ");
      return `${head}
        <div class="rows">${this._scoreRow(team, opp, false)}${this._scoreRow(opp, team, false)}</div>
        ${line ? `<div class="mini">${esc(line)}</div>` : ""}`;
    }
    return `${head}
      <div class="final" data-action="more-info">
        ${this._badge(team, true)}
        <span class="num ${cls === "loss" ? "lost" : ""}">${esc(team.score ?? "–")}</span>
        <span class="dash">–</span>
        <span class="num ${cls === "win" ? "lost" : ""}">${esc(opp.score ?? "–")}</span>
        ${this._badge(opp, true)}
      </div>
      <div class="foot">
        <span>${team.homeaway === "away" ? "at" : "vs"} ${esc(opp.name)}${hasValue(team.record) ? ` · <span class="nowrap">Record ${esc(team.record)}</span>` : ""}</span>
        <span>${esc([this._when(a.date), a.venue].filter(Boolean).join(" · "))}</span>
      </div>`;
  }

  _empty(team, title, sub) {
    return `
      <div class="empty" data-action="more-info">
        ${this._badge(team)}
        <div><div class="t">${esc(title)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ""}</div>
      </div>`;
  }

  _render() {
    if (!this._config || !this._hass) return;
    const s = this._hass.states[this._config.entity];
    let body;
    let team = null;
    this._compact = this._config.layout === "compact";
    if (!s) {
      body = `<div class="warning">Entity not found: ${esc(this._config.entity)}</div>`;
    } else {
      const a = s.attributes;
      team = this._team(a, "team");
      const opp = this._team(a, "opponent");
      switch (s.state) {
        case "PRE":
          body = this._pre(a, team, opp);
          break;
        case "IN":
          body = this._in(a, team, opp);
          break;
        case "POST":
          body = this._post(a, team, opp);
          break;
        case "BYE":
          body = this._empty(team, "Bye week", `No ${team.name ? `${team.name} ` : ""}game this week.`);
          break;
        default:
          body = this._empty(
            team,
            s.state === "unavailable" ? "Unavailable" : "No game scheduled",
            s.state === "unavailable" ? "The Team Tracker sensor isn't reporting." : "The next game hasn't been published yet.",
          );
      }
    }
    const now = Date.now();
    const celebrating = this._celebrateUntil && now < this._celebrateUntil;
    // A redraw in the middle of the flash carries on where it was, rather than starting over.
    const delay = celebrating ? `--celebrate-delay:${(this._celebrateUntil - 6000 - now) / 1000}s;` : "";
    const c2 = team && team.c2 !== "transparent" ? team.c2 : team?.c1 || "transparent";
    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card class="${celebrating ? "celebrate" : ""} ${this._compact ? "compact" : ""}"
               style="${delay}--team-c1:${team?.c1 || "transparent"};--team-c2:${c2};--opp-c1:${s ? this._team(s.attributes, "opponent").c1 : "transparent"}">
        ${body}
      </ha-card>`;
    clearTimeout(this._celebrateTimer);
    if (celebrating) {
      this._celebrateTimer = setTimeout(() => {
        this.shadowRoot.querySelector("ha-card")?.classList.remove("celebrate");
      }, this._celebrateUntil - now + 50);
    }
  }

  _onClick(ev) {
    const el = ev.target.closest("[data-action]");
    if (!el || !this._config) return;
    if (el.dataset.action === "more-info") {
      this.dispatchEvent(
        new CustomEvent("hass-more-info", { detail: { entityId: this._config.entity }, bubbles: true, composed: true }),
      );
    }
  }
}

if (!customElements.get("nfl-game-card")) {
  customElements.define("nfl-game-card", NflGameCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "nfl-game-card",
    name: "NFL Game Card",
    description: "Countdown, live score and field position, and result for your team's game (Team Tracker).",
    preview: true,
  });
  console.info(`%c NFL-GAME-CARD %c v${CARD_VERSION} `, "color:#fff;background:#c8102e;font-weight:700", "color:#c8102e");
} else {
  // Another copy (e.g. the bundle and a single-card file both added as resources) got here first.
  console.warn(`nfl-game-card v${CARD_VERSION} was not loaded: another copy of nfl-game-card is already registered. Add the cards as one resource only.`);
}
