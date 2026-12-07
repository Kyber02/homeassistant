// Shared helpers for card previews: minimal stand-ins for Home Assistant's own elements,
// and a way to render cards in light and dark themes against a mock `hass` object.
// Load dev/mdi-icons.js before this file so <ha-icon> can draw icons.

customElements.define("ha-card", class extends HTMLElement {
  connectedCallback() {
    Object.assign(this.style, {
      display: "block",
      background: "var(--card-background-color)",
      borderRadius: "12px",
      boxShadow: "0 1px 3px rgba(0,0,0,.12)",
      color: "var(--primary-text-color)",
    });
  }
});

customElements.define("ha-icon", class extends HTMLElement {
  static get observedAttributes() {
    return ["icon"];
  }
  connectedCallback() {
    this.draw();
  }
  attributeChangedCallback() {
    this.draw();
  }
  draw() {
    const d = (window.MDI_ICONS || {})[this.getAttribute("icon")] || "";
    this.style.display = "inline-flex";
    this.innerHTML = `<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)"><path fill="currentColor" d="${d}"/></svg>`;
  }
});

window.HAPreview = {
  /** Show a line of text in the page's #log element. */
  log(msg) {
    const el = document.getElementById("log");
    if (el) el.textContent = msg;
  },

  /**
   * Render one card per config in a light and a dark theme section.
   * Returns a function that pushes a new hass object to every card.
   */
  mount(type, configs, { root = document.body } = {}) {
    const cards = [];
    for (const theme of ["light", "dark"]) {
      const section = document.createElement("div");
      section.className = `theme ${theme}`;
      section.innerHTML = `<h2>${theme === "light" ? "Light" : "Dark"} theme</h2>`;
      root.appendChild(section);
      for (const config of configs) {
        const card = document.createElement(type);
        card.setConfig(config);
        section.appendChild(card);
        cards.push(card);
      }
    }
    document.addEventListener("hass-more-info", (e) => this.log(`more-info → ${e.detail.entityId}`));
    window.confirm = () => true;
    return (hass) => cards.forEach((c) => (c.hass = hass));
  },
};
