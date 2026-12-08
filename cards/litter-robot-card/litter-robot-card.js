/*
 * Litter-Robot Card for Home Assistant
 * A custom Lovelace card for Whisker Litter-Robot units (core `litterrobot` integration).
 *
 * Point it at the robot's vacuum entity; the card finds the robot's other entities
 * (waste drawer, litter level, pet weight, status, switches, buttons) automatically.
 */

const CARD_VERSION = "0.5.1";

// Litter-Robot status codes, as reported by the `status_code` sensor.
// tone: ok | busy | warn | error | off ; cycling: animate the globe
const STATUS_CODES = {
  rdy: { label: "Ready", tone: "ok" },
  ccp: { label: "Cleaning", tone: "busy", cycling: true },
  ccc: { label: "Clean cycle complete", tone: "ok" },
  ec: { label: "Emptying", tone: "busy", cycling: true },
  cd: { label: "Cat detected", tone: "busy" },
  cst: { label: "Waiting to clean", tone: "busy" },
  csi: { label: "Cat sensor interrupted", tone: "warn" },
  csf: { label: "Cat sensor fault", tone: "error" },
  scf: { label: "Cat sensor fault", tone: "error" },
  df1: { label: "Drawer almost full", tone: "warn" },
  df2: { label: "Drawer almost full", tone: "warn" },
  dfs: { label: "Drawer full", tone: "error" },
  sdf: { label: "Drawer full", tone: "error" },
  br: { label: "Bonnet removed", tone: "error" },
  p: { label: "Paused", tone: "warn" },
  off: { label: "Off", tone: "off" },
  offline: { label: "Offline", tone: "off" },
  pwru: { label: "Powering up", tone: "busy" },
  pwrd: { label: "Powering down", tone: "busy" },
  otf: { label: "Over-torque fault", tone: "error" },
  pd: { label: "Pinch detected", tone: "error" },
  spf: { label: "Pinch detected", tone: "error" },
  dhf: { label: "Position fault", tone: "error" },
  dpf: { label: "Position fault", tone: "error" },
  hpf: { label: "Position fault", tone: "error" },
};

// Fallback when there is no status_code sensor: map the vacuum entity's state.
const VACUUM_STATES = {
  docked: { label: "Ready", tone: "ok" },
  idle: { label: "Ready", tone: "ok" },
  cleaning: { label: "Cleaning", tone: "busy", cycling: true },
  returning: { label: "Cleaning", tone: "busy", cycling: true },
  paused: { label: "Paused", tone: "warn" },
  error: { label: "Error", tone: "error" },
  off: { label: "Off", tone: "off" },
};

// Related entities the card looks for on the same device.
// `keys` are matched against the entity's translation_key, then the entity_id suffix.
const ROLES = {
  waste: { domain: "sensor", keys: ["waste_drawer"], option: "waste_drawer_entity" },
  litter: { domain: "sensor", keys: ["litter_level"], option: "litter_level_entity" },
  weight: { domain: "sensor", keys: ["pet_weight"], option: "pet_weight_entity" },
  status: { domain: "sensor", keys: ["status_code"], option: "status_entity" },
  lastSeen: { domain: "sensor", keys: ["last_seen"], option: "last_seen_entity" },
  cycles: { domain: "sensor", keys: ["total_cycles", "cycle_count"], option: "total_cycles_entity" },
  sleeping: { domain: "binary_sensor", keys: ["sleeping"], option: "sleeping_entity" },
  sleepStart: { domain: "sensor", keys: ["sleep_mode_start_time"], option: "sleep_start_entity" },
  sleepEnd: { domain: "sensor", keys: ["sleep_mode_end_time"], option: "sleep_end_entity" },
  // A switch on the Litter-Robot 3; a "Globe light" select (off / on / auto) on the 4 and 5.
  nightLight: { domain: ["switch", "select"], keys: ["night_light_mode", "night_light", "globe_light"], option: "night_light_entity" },
  lockout: { domain: "switch", keys: ["panel_lockout"], option: "panel_lockout_entity" },
  reset: { domain: "button", keys: ["reset_waste_drawer", "reset"], option: "reset_entity" },
};

const UNAVAILABLE = ["unavailable", "unknown"];

const CAT_COLORS = ["#ff8a65", "#7986cb", "#4db6ac", "#ba68c8", "#f06292", "#a1887f", "#64b5f6", "#aed581"];

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function timeAgo(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

function median(values) {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

const titleCase = (s) => String(s).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const STYLES = `
  :host {
    --lr-ok: var(--success-color, #43a047);
    --lr-busy: var(--info-color, #039be5);
    --lr-warn: var(--warning-color, #ffa000);
    --lr-error: var(--error-color, #db4437);
    --lr-off: var(--disabled-text-color, #9e9e9e);
    --lr-sleep: #9575cd;
    --lr-tile: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  ha-card { padding: 16px; overflow: hidden; }
  .tone-ok { --tone: var(--lr-ok); }
  .tone-busy { --tone: var(--lr-busy); }
  .tone-warn { --tone: var(--lr-warn); }
  .tone-error { --tone: var(--lr-error); }
  .tone-off { --tone: var(--lr-off); }

  .header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .name {
    font-size: 1.15rem; font-weight: 500; color: var(--primary-text-color);
    cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;
  }
  .pill {
    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
    padding: 4px 10px; border-radius: 999px; font-size: 0.8rem; font-weight: 500;
    color: var(--tone); background: color-mix(in srgb, var(--tone) 15%, transparent);
    cursor: pointer; white-space: nowrap;
  }
  .title { min-width: 0; }
  .sleep {
    display: flex; align-items: center; gap: 4px; margin-top: 2px; cursor: pointer;
    font-size: 0.8rem; font-weight: 500; color: var(--lr-sleep); white-space: nowrap;
  }
  .sleep ha-icon { --mdc-icon-size: 16px; }
  .pill .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tone); }
  .pill.pulse .dot { animation: pulse 1.4s ease-in-out infinite; }

  .main { display: grid; grid-template-columns: 104px 1fr; gap: 16px; align-items: center; margin-top: 12px; }
  .main.no-art { grid-template-columns: 1fr; }
  .gauges { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .gauge { cursor: pointer; }
  .gauge .row { display: flex; justify-content: space-between; align-items: baseline; font-size: 0.85rem; color: var(--secondary-text-color); }
  .gauge .value { color: var(--primary-text-color); font-weight: 500; font-size: 0.95rem; }
  .gauge .hint { font-size: 0.72rem; color: var(--tone); margin-top: 3px; min-height: 0; }
  .bar { height: 8px; border-radius: 4px; margin-top: 5px; overflow: hidden; background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
  .bar > div { height: 100%; border-radius: 4px; background: var(--tone); transition: width 0.6s ease; }

  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); gap: 8px; margin-top: 16px; }
  .stat { background: var(--lr-tile); border-radius: 12px; padding: 8px 6px; text-align: center; cursor: pointer; min-width: 0; }
  .stat ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
  .stat .v { font-weight: 500; font-size: 0.95rem; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .stat .l { font-size: 0.72rem; color: var(--secondary-text-color); }

  .controls { display: flex; gap: 8px; margin-top: 12px; }
  button {
    flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px;
    padding: 10px 4px; border: none; border-radius: 12px; background: var(--lr-tile);
    color: var(--primary-text-color); font: inherit; font-size: 0.75rem; cursor: pointer;
    transition: background 0.2s, opacity 0.2s;
  }
  button ha-icon { --mdc-icon-size: 22px; }
  button.primary { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  button .mode { font-size: 0.68rem; opacity: 0.8; margin-top: -2px; }
  button.active { background: color-mix(in srgb, var(--primary-color) 20%, transparent); color: var(--primary-color); }
  button:disabled { opacity: 0.45; cursor: default; }
  button:not(:disabled):hover { filter: brightness(1.08); }
  .warning { padding: 8px; color: var(--lr-error); }

  /* Illustration */
  svg.robot { width: 104px; height: 104px; display: block; cursor: pointer; }
  .robot .body { fill: color-mix(in srgb, var(--primary-text-color) 14%, transparent); }
  .robot .shell { fill: color-mix(in srgb, var(--primary-text-color) 6%, var(--card-background-color, #fff)); stroke: color-mix(in srgb, var(--primary-text-color) 28%, transparent); stroke-width: 2; }
  .robot .opening { fill: color-mix(in srgb, var(--primary-text-color) 22%, transparent); }
  .robot .litter { fill: #c8ae7d; }
  .robot .drawer { fill: color-mix(in srgb, var(--primary-text-color) 22%, transparent); }
  .robot .drawer-fill { fill: var(--waste-tone); transition: width 0.6s ease; }
  .robot .led { fill: var(--tone); }
  .robot .globe { transform-box: view-box; transform-origin: 60px 50px; }
  .robot .globe.spin { animation: cycle 6s ease-in-out infinite; }
  .robot.pulse .led { animation: pulse 1.4s ease-in-out infinite; }

  /* Cats */
  .cats { margin-top: 16px; }
  .cats-head { display: flex; justify-content: space-between; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--secondary-text-color); padding: 0 4px 6px; }
  .cat { display: grid; grid-template-columns: 36px 1fr auto 44px; align-items: center; gap: 10px; padding: 6px 4px; border-radius: 12px; cursor: pointer; }
  .cat + .cat { border-top: 1px solid color-mix(in srgb, var(--primary-text-color) 8%, transparent); border-radius: 0; }
  .avatar {
    width: 36px; height: 36px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center;
    background: color-mix(in srgb, var(--cat-color) 22%, transparent); color: var(--cat-color); font-weight: 600; font-size: 1rem;
  }
  .avatar img { width: 100%; height: 100%; object-fit: cover; }
  .avatar ha-icon { --mdc-icon-size: 20px; }
  .cat .info { min-width: 0; }
  .cat-name { font-weight: 500; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cat .sub { font-size: 0.75rem; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cat-weight { font-size: 0.9rem; color: var(--primary-text-color); white-space: nowrap; }
  .visits { justify-self: end; min-width: 32px; padding: 4px 8px; border-radius: 999px; text-align: center; font-weight: 600; font-size: 0.9rem; background: var(--lr-tile); color: var(--primary-text-color); }
  .unmatched { font-size: 0.75rem; color: var(--secondary-text-color); padding: 6px 4px 0; }

  @keyframes cycle { 0% { transform: rotate(0); } 45% { transform: rotate(-200deg); } 55% { transform: rotate(-200deg); } 100% { transform: rotate(0); } }
  @keyframes pulse { 50% { opacity: 0.3; } }
  @media (prefers-reduced-motion: reduce) {
    .robot .globe.spin, .pill.pulse .dot, .robot.pulse .led { animation: none; }
  }
`;

class LitterRobotCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._uid = Math.random().toString(36).slice(2, 8);
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    // If a cat's photo fails to load, show their initial instead.
    this.shadowRoot.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (img?.tagName === "IMG" && img.dataset.initial != null) img.replaceWith(img.dataset.initial);
      },
      true,
    );
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error('Set "entity" to your Litter-Robot vacuum entity, e.g. vacuum.litter_robot_litter_box');
    }
    this._config = {
      show_illustration: true,
      show_stats: true,
      show_controls: true,
      show_cats: true,
      drawer_warning: 80,
      litter_warning: 20,
      visits_period: "today",
      ...config,
    };
    if (config.cats != null && config.cats !== false && config.cats !== "none") {
      if (!Array.isArray(config.cats)) throw new Error('"cats" must be a list, e.g. cats: [{ name: Milo, weight: 10 }]');
      config.cats.forEach((cat, i) => {
        if (!cat || !cat.name) throw new Error(`Cat #${i + 1} needs a "name"`);
      });
    }
    this._resolved = null;
    this._sig = null;
    this._visits = null;
    this._visitsKey = null;
    if (this._hass) this._update();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  connectedCallback() {
    // Keep the "last seen" time fresh.
    this._timer = setInterval(() => {
      this._render();
      this._loadVisits();
    }, 60000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  getCardSize() {
    return 5 + (this._hass && this._resolved ? this._cats().length : this._config?.cats?.length || 0);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  static getStubConfig(hass) {
    const reg = Object.values(hass?.entities || {});
    const lr = reg.find((e) => e.platform === "litterrobot" && e.entity_id.startsWith("vacuum."));
    const anyVac = Object.keys(hass?.states || {}).find((id) => id.startsWith("vacuum."));
    return { entity: lr?.entity_id || anyVac || "vacuum.litter_robot_litter_box" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "vacuum" } } },
        { name: "name", selector: { text: {} } },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "show_illustration", default: true, selector: { boolean: {} } },
            { name: "show_stats", default: true, selector: { boolean: {} } },
            { name: "show_controls", default: true, selector: { boolean: {} } },
            { name: "show_cats", default: true, selector: { boolean: {} } },
          ],
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "drawer_warning", selector: { number: { min: 1, max: 100, unit_of_measurement: "%", mode: "box" } } },
            { name: "litter_warning", selector: { number: { min: 0, max: 100, unit_of_measurement: "%", mode: "box" } } },
          ],
        },
        {
          name: "visits_period",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "today", label: "Today" },
                { value: "24", label: "Last 24 hours" },
                { value: "168", label: "Last 7 days" },
              ],
            },
          },
        },
        {
          name: "cats",
          selector: {
            object: {
              multiple: true,
              label_field: "name",
              description_field: "weight",
              fields: {
                name: { label: "Name", required: true, selector: { text: {} } },
                weight: { label: "Approximate weight", selector: { number: { min: 0, max: 60, step: 0.1, mode: "box" } } },
                weight_entity: { label: "Weight sensor (optional)", selector: { entity: { domain: "sensor" } } },
                visits_entity: { label: "Visits sensor (optional)", selector: { entity: { domain: "sensor" } } },
                image_entity: { label: "Photo entity (optional)", selector: { entity: { domain: "image" } } },
                min_weight: { label: "Min weight (optional)", selector: { number: { min: 0, max: 60, step: 0.1, mode: "box" } } },
                max_weight: { label: "Max weight (optional)", selector: { number: { min: 0, max: 60, step: 0.1, mode: "box" } } },
                picture: { label: "Picture URL (optional)", selector: { text: {} } },
                color: { label: "Colour (optional)", selector: { text: {} } },
              },
            },
          },
        },
      ],
      computeLabel: (s) =>
        ({
          entity: "Litter-Robot (vacuum entity)",
          name: "Name",
          show_illustration: "Show illustration",
          show_stats: "Show stats",
          show_controls: "Show controls",
          show_cats: "Show cats",
          drawer_warning: "Warn when drawer is above",
          litter_warning: "Warn when litter is below",
          visits_period: "Count visits over",
          cats: "Cats (leave empty to show every cat from Whisker)",
        })[s.name],
    };
  }

  // Find the robot's related entities (once, or when the entity registry changes).
  _resolve() {
    const hass = this._hass;
    const c = this._config;
    const reg = hass.entities || {};
    const devId = reg[c.entity]?.device_id;
    const devEnts = devId ? Object.values(reg).filter((e) => e.device_id === devId) : [];
    const base = c.entity.split(".")[1].replace(/_litter_box$/, "");
    const out = {};
    for (const [role, { domain, keys, option }] of Object.entries(ROLES)) {
      const override = c[option];
      if (override === false || override === "none") {
        out[role] = null;
        continue;
      }
      if (override) {
        out[role] = override;
        continue;
      }
      let found = null;
      search: for (const d of [].concat(domain)) {
        for (const k of keys) {
          const match = devEnts.find(
            (e) => e.entity_id.startsWith(`${d}.`) && (e.translation_key === k || e.entity_id.endsWith(`_${k}`)),
          );
          if (match) {
            found = match.entity_id;
            break search;
          }
          const guess = `${d}.${base}_${k}`;
          if (hass.states[guess]) {
            found = guess;
            break search;
          }
        }
      }
      out[role] = found;
    }
    return out;
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (!this._resolved || this._entitiesRef !== this._hass.entities || this._devicesRef !== this._hass.devices) {
      this._entitiesRef = this._hass.entities;
      this._devicesRef = this._hass.devices;
      this._resolved = this._resolve();
      this._pets = this._findPets();
      this._sig = null;
    }
    const catIds = this._cats().flatMap((c) => [c.weightEntity, c.visitsEntity, c.imageEntity]);
    const ids = [this._config.entity, ...Object.values(this._resolved), ...catIds].filter(Boolean);
    const sig = ids.map((id) => {
      const s = this._hass.states[id];
      return s ? `${s.state}|${s.last_updated}` : "-";
    }).join(",");
    if (sig !== this._sig) {
      this._sig = sig;
      this._render();
    }
    this._loadVisits();
  }

  // ---- Cats ---------------------------------------------------------------

  // The Litter-Robot integration creates a device for each pet on the Whisker account,
  // with a weight sensor, a visits-today sensor and, if the pet has a photo, an image entity.
  _findPets() {
    const hass = this._hass;
    const byDevice = {};
    for (const e of Object.values(hass.entities || {})) {
      if (e.platform !== "litterrobot" || !e.device_id) continue;
      (byDevice[e.device_id] ||= []).push(e);
    }
    const pets = [];
    for (const [deviceId, ents] of Object.entries(byDevice)) {
      const visits = ents.find((e) => e.translation_key === "visits_today" || e.entity_id.endsWith("_visits_today"));
      const image = ents.find((e) => e.entity_id.startsWith("image."));
      if (!visits && !image) continue;
      const weight = ents.find(
        (e) =>
          e.entity_id.startsWith("sensor.") &&
          e !== visits &&
          (hass.states[e.entity_id]?.attributes.device_class === "weight" || e.entity_id.endsWith("_weight")),
      );
      const device = hass.devices?.[deviceId];
      const name =
        device?.name_by_user ||
        device?.name ||
        hass.states[image?.entity_id]?.attributes.friendly_name ||
        (visits?.entity_id || "").split(".")[1].replace(/_visits_today$/, "").replace(/_/g, " ");
      pets.push({
        name: String(name).trim(),
        weight: weight?.entity_id,
        visits: visits?.entity_id,
        image: image?.entity_id,
      });
    }
    return pets.sort((a, b) => a.name.localeCompare(b.name));
  }

  _cats() {
    const c = this._config;
    if (c.cats === false || c.cats === "none" || c.show_cats === false) return [];
    const pets = this._pets || [];
    // Cats listed in the config, or else every pet the integration knows about.
    const list = Array.isArray(c.cats) && c.cats.length ? c.cats : pets.map((p) => ({ name: p.name }));
    const pick = (value, found) => (value === "none" || value === false ? null : value || found || null);
    return list.map((cat, idx) => {
      const pet = pets.find((p) => p.name.toLowerCase() === String(cat.name).trim().toLowerCase());
      const weightEntity = pick(cat.weight_entity, pet?.weight);
      const visitsEntity = pick(cat.visits_entity, pet?.visits);
      const imageEntity = pick(cat.image_entity, pet?.image);
      const ws = weightEntity ? this._hass.states[weightEntity] : undefined;
      const live = ws ? parseFloat(ws.state) : NaN;
      const min = cat.min_weight != null ? Number(cat.min_weight) : null;
      const max = cat.max_weight != null ? Number(cat.max_weight) : null;
      let ref = Number.isFinite(live) && live > 0 ? live : cat.weight != null ? Number(cat.weight) : null;
      if (ref == null && min != null && max != null) ref = (min + max) / 2;
      const imagePicture = imageEntity ? this._hass.states[imageEntity]?.attributes.entity_picture : null;
      return {
        ...cat,
        idx,
        min,
        max,
        ref,
        weightEntity,
        visitsEntity,
        imageEntity,
        weightState: ws,
        picture: cat.picture || imagePicture || null,
      };
    });
  }

  // Which cat a weight reading belongs to: -1 if none matches.
  _matchCat(w, cats) {
    const ranged = cats.find(
      (c) => (c.min != null || c.max != null) && (c.min == null || w >= c.min) && (c.max == null || w < c.max),
    );
    if (ranged) return ranged.idx;
    let best = -1;
    let bestDiff = Infinity;
    for (const c of cats) {
      if (c.min != null || c.max != null || c.ref == null) continue;
      const tolerance = c.tolerance ?? this._config.weight_tolerance ?? c.ref * 0.2;
      const diff = Math.abs(w - c.ref);
      if (diff <= tolerance && diff < bestDiff) {
        best = c.idx;
        bestDiff = diff;
      }
    }
    return best;
  }

  _isToday() {
    const p = this._config.visits_period;
    return p === "today" || p == null;
  }

  _periodStart() {
    if (this._isToday()) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    const tenMin = 600000;
    return Math.floor((Date.now() - Number(this._config.visits_period) * 3600000) / tenMin) * tenMin;
  }

  _periodLabel() {
    return this._isToday() ? "today" : `last ${this._config.visits_period} h`;
  }

  // Loads the history the cat rows need: each cat's visits sensor (for the last visit time,
  // and counts over periods other than today), and the robot's pet weight sensor for cats
  // without a visits sensor, whose visits are matched by weight.
  async _loadVisits() {
    if (!this._hass?.callWS || !this._resolved) return;
    const cats = this._cats();
    if (!cats.length) return;
    const ids = cats.map((c) => c.visitsEntity).filter(Boolean);
    const robotWeight = this._resolved.weight;
    if (robotWeight && cats.some((c) => !c.visitsEntity)) ids.push(robotWeight);
    if (!ids.length) return;
    const start = this._periodStart();
    const key = [start, ...ids.map((id) => `${id}|${this._hass.states[id]?.last_updated}`)].join(",");
    if (key === this._visitsKey) return;
    this._visitsKey = key;
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: new Date(start).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      if (key !== this._visitsKey) return; // a newer request superseded this one
      const series = {};
      for (const id of ids) {
        series[id] = [];
        for (const row of res?.[id] || []) {
          const ts = row.lu ?? row.lc;
          const t = ts != null ? ts * 1000 : Date.parse(row.last_updated || row.last_changed);
          const v = parseFloat(row.s ?? row.state);
          if (Number.isNaN(t) || !Number.isFinite(v)) continue;
          // The first row can be the state carried over from before the period.
          series[id].push({ t, v, carried: t <= start + 1000 });
        }
      }
      this._visits = { series, robotWeight, error: false };
    } catch (err) {
      console.warn("litter-robot-card: could not load visit history", err);
      this._visits = { series: {}, robotWeight, error: true };
    }
    this._render();
  }

  // Visits and last visit from a cat's visits sensor, which Whisker resets at midnight.
  _sensorVisits(cat) {
    const state = this._hass.states[cat.visitsEntity];
    const rows = this._visits?.series[cat.visitsEntity];
    let count = null;
    let last = null;
    if (rows) {
      let prev = null;
      let sum = 0;
      for (const r of rows) {
        if (prev != null && r.v > prev) {
          sum += r.v - prev;
          last = r.t;
        } else if (prev == null && !r.carried && r.v > 0) {
          sum += r.v;
          last = r.t;
        }
        prev = r.v;
      }
      count = sum;
    }
    if (this._isToday() && state && !UNAVAILABLE.includes(state.state)) {
      count = parseFloat(state.state) || 0; // Whisker's own count for today
      if (last == null && count > 0) last = Date.parse(state.last_changed);
    }
    return { count, last };
  }

  _catsSection() {
    this._lastUse = null;
    this._visitTotal = null;
    const cats = this._cats();
    if (!cats.length) return "";
    const weightId = this._resolved.weight;
    const weightUnit = (weightId && this._hass.states[weightId]?.attributes.unit_of_measurement) || "";
    const needsMatching = cats.some((c) => !c.visitsEntity);
    const readings = (this._visits?.series[weightId] || []).filter((r) => !r.carried && r.v > 0);

    const matched = cats.map(() => ({ visits: 0, last: null, weights: [] }));
    let unmatched = 0;
    if (needsMatching) {
      for (const r of readings) {
        const i = this._matchCat(r.v, cats);
        if (i < 0) {
          unmatched += 1;
          continue;
        }
        matched[i].visits += 1;
        matched[i].weights.push(r.v);
        if (!matched[i].last || r.t > matched[i].last) matched[i].last = r.t;
      }
    }

    const rows = cats
      .map((cat, i) => {
        const color = cat.color || CAT_COLORS[i % CAT_COLORS.length];
        const initial = esc(String(cat.name).trim().charAt(0).toUpperCase());
        const avatar = cat.picture
          ? `<img src="${esc(cat.picture)}" alt="" data-initial="${initial}">`
          : cat.icon
            ? `<ha-icon icon="${esc(cat.icon)}"></ha-icon>`
            : initial;

        let visits;
        let last;
        if (cat.visitsEntity) {
          ({ count: visits, last } = this._sensorVisits(cat));
        } else if (this._visits && !this._visits.error) {
          visits = matched[i].visits;
          last = matched[i].last;
        }

        if (last && (!this._lastUse || last > this._lastUse)) this._lastUse = last;
        if (visits != null) this._visitTotal = (this._visitTotal || 0) + Math.round(visits);

        let weight = "—";
        if (cat.weightState && !UNAVAILABLE.includes(cat.weightState.state)) weight = this._fmt(cat.weightState);
        // Median of the period's readings, so one odd reading doesn't skew the weight.
        else if (matched[i].weights.length) {
          weight = `${Math.round(median(matched[i].weights) * 10) / 10}${weightUnit ? ` ${weightUnit}` : ""}`;
        }

        const sub = last
          ? `Last visit ${timeAgo(new Date(last).toISOString())}`
          : visits === 0
            ? `No visits ${this._periodLabel()}`
            : visits == null && !this._visits
              ? "Loading…"
              : "";
        const entity = cat.visitsEntity || cat.weightEntity || weightId || this._config.entity;
        return `
          <div class="cat" data-action="more-info" data-entity="${esc(entity)}">
            <div class="avatar" style="--cat-color:${esc(color)}">${avatar}</div>
            <div class="info"><div class="cat-name">${esc(cat.name)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div>
            <div class="cat-weight">${esc(weight)}</div>
            <div class="visits" title="Visits ${esc(this._periodLabel())}">${visits == null ? "—" : Math.round(visits)}</div>
          </div>`;
      })
      .join("");

    if (needsMatching && unmatched && this._visitTotal != null) this._visitTotal += unmatched;

    const note = !needsMatching
      ? ""
      : !weightId
        ? "No pet weight sensor found, so visits can't be counted for every cat."
        : this._visits?.error
          ? "Couldn't load visit history."
          : unmatched
            ? `${unmatched} visit${unmatched === 1 ? "" : "s"} ${this._periodLabel()} didn't match a cat.`
            : "";

    return `
      <div class="cats">
        <div class="cats-head"><span>Cats</span><span>Visits ${esc(this._periodLabel())}</span></div>
        ${rows}
        ${note ? `<div class="unmatched">${esc(note)}</div>` : ""}
      </div>`;
  }

  // Whether the robot is in its sleep window, when it won't clean automatically.
  // The "sleeping" binary sensor is disabled by default, so the sleep schedule's start and
  // end time sensors are used when it's missing: start is the current or next window's start,
  // end is the current or previous window's end, so start <= now < end means asleep.
  _sleep() {
    const r = this._resolved;
    const st = (id) => (id ? this._hass.states[id] : undefined);
    const now = Date.now();
    const start = Date.parse(st(r.sleepStart)?.state);
    const end = Date.parse(st(r.sleepEnd)?.state);
    const bin = st(r.sleeping);
    const sleeping =
      bin && !UNAVAILABLE.includes(bin.state)
        ? bin.state === "on"
        : Number.isFinite(start) && Number.isFinite(end) && start <= now && now < end;
    if (!sleeping) return null;
    return { until: Number.isFinite(end) && end > now ? end : null, entity: r.sleepEnd || r.sleeping };
  }

  _time(ms) {
    const locale = this._hass.locale || {};
    const opts = { hour: "numeric", minute: "2-digit" };
    if (locale.time_format === "12") opts.hour12 = true;
    if (locale.time_format === "24") opts.hour12 = false;
    try {
      return new Date(ms).toLocaleTimeString(locale.language || undefined, opts);
    } catch (_) {
      return new Date(ms).toLocaleTimeString(undefined, opts);
    }
  }

  _status(main, statusEnt) {
    let s;
    if (main.state === "unavailable") {
      s = { label: "Offline", tone: "off" };
    } else if (statusEnt && !UNAVAILABLE.includes(statusEnt.state)) {
      s = STATUS_CODES[statusEnt.state.toLowerCase()] || { label: titleCase(statusEnt.state), tone: "ok" };
    } else {
      s = VACUUM_STATES[main.state] || { label: titleCase(main.state), tone: "ok" };
    }
    return s;
  }

  _fmt(stateObj) {
    if (!stateObj || UNAVAILABLE.includes(stateObj.state)) return "—";
    if (typeof this._hass.formatEntityState === "function") {
      try {
        return this._hass.formatEntityState(stateObj);
      } catch (_) {
        /* fall through */
      }
    }
    const unit = stateObj.attributes.unit_of_measurement;
    const n = Number(stateObj.state);
    const v = Number.isNaN(n) ? stateObj.state : Math.round(n * 10) / 10;
    return unit ? `${v} ${unit}` : String(v);
  }

  _illustration(status, waste, litter, wasteTone) {
    const w = waste == null ? 0 : clamp(waste, 0, 100);
    const l = litter == null ? 60 : clamp(litter, 0, 100);
    const litterTop = 84 - (6 + 20 * (l / 100));
    const clip = `lr-clip-${this._uid}`;
    const pulse = status.tone === "busy" || status.tone === "error" ? "pulse" : "";
    return `
      <svg class="robot tone-${status.tone} ${pulse}" viewBox="0 0 120 120" data-action="more-info" data-entity="${esc(this._config.entity)}"
           style="--waste-tone: var(--lr-${wasteTone})" role="img" aria-label="Litter-Robot illustration">
        <defs><clipPath id="${clip}"><circle cx="60" cy="50" r="34"/></clipPath></defs>
        <rect class="body" x="12" y="60" width="96" height="54" rx="14"/>
        <g class="globe ${status.cycling ? "spin" : ""}">
          <circle class="shell" cx="60" cy="50" r="38"/>
          <rect class="litter" x="20" y="${litterTop.toFixed(1)}" width="80" height="60" clip-path="url(#${clip})"/>
          <rect class="opening" x="36" y="28" width="48" height="36" rx="18"/>
        </g>
        <rect class="drawer" x="22" y="94" width="64" height="12" rx="4"/>
        <rect class="drawer-fill" x="24" y="96" width="${(60 * w / 100).toFixed(1)}" height="8" rx="2.5"/>
        <circle class="led" cx="97" cy="100" r="3.5"/>
      </svg>`;
  }

  _gauge(label, entityId, value, tone, hint) {
    if (!entityId) return "";
    const shown = value == null ? "—" : `${Math.round(value)}%`;
    return `
      <div class="gauge tone-${tone}" data-action="more-info" data-entity="${esc(entityId)}">
        <div class="row"><span>${esc(label)}</span><span class="value">${shown}</span></div>
        <div class="bar"><div style="width:${value == null ? 0 : clamp(value, 0, 100)}%"></div></div>
        ${hint ? `<div class="hint">${esc(hint)}</div>` : ""}
      </div>`;
  }

  _stat(icon, label, value, entityId) {
    if (!entityId) return "";
    return `
      <div class="stat" data-action="more-info" data-entity="${esc(entityId)}">
        <ha-icon icon="${icon}"></ha-icon>
        <div class="v">${esc(value)}</div>
        <div class="l">${esc(label)}</div>
      </div>`;
  }

  _render() {
    if (!this._config || !this._hass || !this._resolved) return;
    const hass = this._hass;
    const c = this._config;
    const r = this._resolved;
    const main = hass.states[c.entity];

    if (!main) {
      this.shadowRoot.innerHTML = `<style>${STYLES}</style><ha-card><div class="warning">Entity not found: ${esc(c.entity)}</div></ha-card>`;
      return;
    }

    const st = (id) => (id ? hass.states[id] : undefined);
    const num = (id) => {
      const s = st(id);
      const v = s ? parseFloat(s.state) : NaN;
      return Number.isNaN(v) ? null : v;
    };

    const status = this._status(main, st(r.status));
    const offline = status.tone === "off";
    const sleep = offline ? null : this._sleep();
    const waste = num(r.waste);
    const litter = num(r.litter);

    const wasteTone = waste == null ? "off" : waste >= 100 ? "error" : waste >= c.drawer_warning ? "warn" : "ok";
    const wasteHint = waste == null ? "" : waste >= 100 ? "Empty the drawer" : waste >= c.drawer_warning ? "Empty soon" : "";
    const litterTone = litter == null ? "off" : litter <= c.litter_warning ? "warn" : "ok";
    const litterHint = litter != null && litter <= c.litter_warning ? "Top up litter" : "";

    const name =
      c.name ||
      (main.attributes.friendly_name || "").replace(/\s*litter box$/i, "").trim() ||
      "Litter-Robot";

    // Rendered first: it works out when the box was last used.
    const catsHtml = this._catsSection();
    const hasCats = this._cats().length > 0;

    // With cats, show when the box was last used. The robot's "last seen" sensor is when
    // Whisker's cloud last heard from it, which can be days old, so it's only a fallback.
    let lastStat;
    if (hasCats) {
      const lastUse = this._lastUse;
      const text = lastUse ? timeAgo(new Date(lastUse).toISOString()) : this._visits ? `Not ${this._periodLabel()}` : "…";
      lastStat = this._stat("mdi:clock-outline", "Last used", text, r.weight || c.entity);
    } else {
      const lastSeen = st(r.lastSeen);
      const lastSeenText = lastSeen && !UNAVAILABLE.includes(lastSeen.state) ? timeAgo(lastSeen.state) || lastSeen.state : "—";
      lastStat = this._stat("mdi:clock-outline", "Last seen", lastSeenText, r.lastSeen && lastSeen ? r.lastSeen : null);
    }
    const cycles = st(r.cycles);

    const stats = c.show_stats
      ? [
          // With cats configured, each cat's weight is shown in the cat list instead.
          hasCats
            ? ""
            : this._stat("mdi:scale-bathroom", "Pet weight", this._fmt(st(r.weight)), r.weight && st(r.weight) ? r.weight : null),
          lastStat,
          hasCats
            ? this._stat("mdi:paw", `Visits ${this._periodLabel()}`, this._visitTotal == null ? "—" : String(this._visitTotal), r.weight || c.entity)
            : "",
          this._stat("mdi:counter", "Cycles", cycles && !UNAVAILABLE.includes(cycles.state) ? cycles.state : "—", r.cycles && cycles ? r.cycles : null),
        ].join("")
      : "";

    const sw = (id) => st(id);
    const controls = [];
    if (c.show_controls) {
      controls.push(`
        <button class="primary" data-action="clean" ${status.cycling || offline ? "disabled" : ""} title="Start a clean cycle">
          <ha-icon icon="mdi:autorenew"></ha-icon>${status.cycling ? "Cleaning…" : "Clean"}
        </button>`);
      if (r.reset && st(r.reset)) {
        controls.push(`
          <button data-action="press" data-entity="${esc(r.reset)}" data-confirm="Reset the waste drawer level?" ${offline ? "disabled" : ""} title="Reset waste drawer">
            <ha-icon icon="mdi:delete-restore"></ha-icon>Reset
          </button>`);
      }
      const night = st(r.nightLight);
      if (night && r.nightLight.startsWith("select.")) {
        const mode = night.state;
        const icon = { on: "mdi:lightbulb-night", auto: "mdi:lightbulb-auto" }[mode] || "mdi:lightbulb-night-outline";
        controls.push(`
          <button data-action="select-next" data-entity="${esc(r.nightLight)}" class="${mode !== "off" && !UNAVAILABLE.includes(mode) ? "active" : ""}"
                  ${UNAVAILABLE.includes(mode) ? "disabled" : ""} title="Night light: ${esc(titleCase(mode))}. Tap to change.">
            <ha-icon icon="${icon}"></ha-icon>Night light<span class="mode">${esc(UNAVAILABLE.includes(mode) ? "—" : titleCase(mode))}</span>
          </button>`);
      }
      for (const [id, icon, label] of [
        [night && r.nightLight.startsWith("switch.") ? r.nightLight : null, "mdi:lightbulb-night", "Night light"],
        [r.lockout, "mdi:lock", "Panel lock"],
      ]) {
        const s = sw(id);
        if (!s) continue;
        controls.push(`
          <button data-action="toggle" data-entity="${esc(id)}" class="${s.state === "on" ? "active" : ""}"
                  ${UNAVAILABLE.includes(s.state) ? "disabled" : ""} aria-pressed="${s.state === "on"}" title="${label}">
            <ha-icon icon="${s.state === "on" || icon !== "mdi:lock" ? icon : "mdi:lock-open-variant"}"></ha-icon>${label}
          </button>`);
      }
    }

    const art = c.show_illustration ? this._illustration(status, waste, litter, wasteTone) : "";
    const gauges =
      this._gauge("Waste drawer", r.waste, waste, wasteTone, wasteHint) +
      this._gauge("Litter level", r.litter, litter, litterTone, litterHint);

    this.shadowRoot.innerHTML = `
      <style>${STYLES}</style>
      <ha-card>
        <div class="header">
          <div class="title">
            <div class="name" data-action="more-info" data-entity="${esc(c.entity)}">${esc(name)}</div>
            ${
              sleep
                ? `<div class="sleep" data-action="more-info" data-entity="${esc(sleep.entity)}"
                        title="Sleep mode: the robot won't clean automatically">
                     <ha-icon icon="mdi:sleep"></ha-icon>${sleep.until ? `Sleeping until ${esc(this._time(sleep.until))}` : "Sleeping"}
                   </div>`
                : ""
            }
          </div>
          <div class="pill tone-${status.tone} ${status.tone === "busy" ? "pulse" : ""}"
               data-action="more-info" data-entity="${esc(r.status || c.entity)}">
            <span class="dot"></span>${esc(status.label)}
          </div>
        </div>
        ${art || gauges ? `<div class="main ${art ? "" : "no-art"}">${art}<div class="gauges">${gauges}</div></div>` : ""}
        ${catsHtml}
        ${stats.trim() ? `<div class="stats">${stats}</div>` : ""}
        ${controls.length ? `<div class="controls">${controls.join("")}</div>` : ""}
      </ha-card>`;
  }

  _onClick(ev) {
    const el = ev.target.closest("[data-action]");
    if (!el || el.disabled || !this._hass) return;
    const { action, entity, confirm: question } = el.dataset;
    if (question && !window.confirm(question)) return;
    switch (action) {
      case "more-info":
        this.dispatchEvent(
          new CustomEvent("hass-more-info", { detail: { entityId: entity }, bubbles: true, composed: true }),
        );
        break;
      case "clean":
        this._hass.callService("vacuum", "start", { entity_id: this._config.entity });
        break;
      case "press":
        this._hass.callService("button", "press", { entity_id: entity });
        break;
      case "toggle":
        this._hass.callService("switch", "toggle", { entity_id: entity });
        break;
      case "select-next":
        this._hass.callService("select", "select_next", { entity_id: entity, cycle: true });
        break;
    }
  }
}

if (!customElements.get("litter-robot-card")) {
  customElements.define("litter-robot-card", LitterRobotCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "litter-robot-card",
    name: "Litter-Robot Card",
    description: "Status, waste drawer and litter levels, pet weight and controls for a Litter-Robot.",
    preview: true,
  });
  console.info(`%c LITTER-ROBOT-CARD %c v${CARD_VERSION} `, "color:#fff;background:#6d4c41;font-weight:700", "color:#6d4c41");
}
