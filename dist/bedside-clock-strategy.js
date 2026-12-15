/*
- Bedside Clock - a configurable Home Assistant dashboard strategy for Echo Show displays (The Stock Pot's Echo Dashboard).
- Usage (dashboard raw config):
-   strategy:
-     type: custom:bedside-clock
- Opening the dashboard with no config shows a setup screen. The same editor is
- reachable at /<dashboard>/setup afterwards.
 */

const VERSION = "0.2.4-custom";
const STRATEGY_TYPE = "custom:bedside-clock";

/* ------------------------------------------------------------------ */
/* Device profiles - everything that differs between screens lives here */
/* ------------------------------------------------------------------ */

const DEVICES = {
  echo_show_5: {
    label: "Echo Show 5 Gen 1 or 2 (788 x 394 viewport)",
    maxButtons: 5, // icons that fit in the side navbar
    viewH: 394, // viewport height in px (sizes that must be in px, such as the graph, scale with it)
    maxBlocks: 5, // blocks (controls + the weather block) on the Home with quick controls: the weather block and up to four controls
    textScale: 1.25, // the names on the control tiles are enlarged on this small screen
    aspect: "2:1", // screen shape, so camera video can fill it
    forecastDays: 4, // forecast columns that fit on the weather page
    pad: 1, // multiplier for the page padding
    navGap: 0, // extra space (vw) between page content and the navbar
    clock: { size: "8.5em", lineHeight: "1em", dateSize: "2em", dateLineHeight: "1.6em", padding: "14.7vh 0 0" }, // top padding centres the clock block vertically
    chip: { height: "50px", font: ".5em", icon: ".75em", padding: "0.625em", radius: "31px" },
  },
  // Tuned on a real Echo Show 8 (clock/chip values are still scaled from the Show 5).
  echo_show_8: {
    label: "Echo Show 8 Gen 1 (1280 x 800, 962 x 602 viewport)",
    maxButtons: 7,
    viewH: 602,
    maxBlocks: 9,
    textScale: 1,
    aspect: "16:10",
    forecastDays: 5,
    pad: 1.5,
    navGap: 2,
    navbar: { icon: 36, button: 68, gap: 8 }, // px: larger icons and buttons than the navbar's defaults (28 / 60 / 10)
    clock: { size: "11em", lineHeight: "1em", dateSize: "2.6em", dateLineHeight: "1.6em", padding: "22vh 0 0" }, // top padding centres the clock block vertically
    chip: { height: "50px", font: ".5em", icon: ".75em", padding: "0.625em", radius: "31px" }, // same as the Show 5: the chip keeps its size
  },
};

/* Placeholder gradients; users can also supply their own image URL. */
const BACKGROUNDS = {
  earth: { label: "Earth tones", css: "linear-gradient(135deg, #d9c5a3 0%, #b08968 55%, #7f5539 100%)" },
  ocean: { label: "Ocean", css: "linear-gradient(135deg, #a8dadc 0%, #457b9d 55%, #1d3557 100%)" },
  dusk: { label: "Dusk", css: "linear-gradient(135deg, #cdb4db 0%, #7b6fa8 55%, #2b2d57 100%)" },
  forest: { label: "Forest", css: "linear-gradient(135deg, #b7d3a8 0%, #588157 55%, #2d4a3a 100%)" },
  sunrise: { label: "Sunrise", css: "linear-gradient(135deg, #ffd6a5 0%, #f08a5d 55%, #b83b5e 100%)" },
  graphite: { label: "Graphite", css: "linear-gradient(135deg, #6c757d 0%, #343a40 55%, #111418 100%)" },
  none: { label: "None", css: "" },
  custom: { label: "Custom image URL", css: "" },
};

const DEFAULT_CONFIG = {
  configured: false,
  device: "echo_show_5",
  background: "earth",
  custom_background: "",
  background_opacity: 0, // 0 = automatic (dimmed more for light images); otherwise the image opacity in % (lower = darker)
  palette_override: {}, // colours the user changed from the automatically picked palette: { accent, accent2, track, ink, text } (#RRGGBB)
  show_labels: true,
  time_format: "auto", // the clock: "auto" (follows the Home Assistant user's profile), "12" or "24"
  page_order: [], // the order of the pages in the navbar, the wizard and when swiping; pages missing from it follow in the default order
  dashboard_path: "",
  kiosk_satellite: { enabled: false, device: "", entity: "" }, // Kiosk Satellite app: Calendar, Cameras and Timer can use its built-in views (device: its device id; entity: an entity of it, from older setups)
  kiosk: { hide_header: true, header_users: "" }, // hide the Home Assistant header (kiosk-mode), only on screens as narrow as an Echo
  navbar: { light_entity: "", hide: false, shortcuts: [] }, // hide: no navbar, swipe between pages instead (needs hass-swipe-navigation); shortcuts: buttons that open a Kiosk Satellite view, { view, shortcut_view, name, icon }
  pages: {
    home: { enabled: true, weather: "", layout: "clock", quick_buttons: [], screens: [] }, // screens: the home screens, each { layout, quick_buttons }; the first is "Home" (layout and quick_buttons mirror it)
    baby: { enabled: false, camera: "" },
    cameras: { enabled: false, cameras: [], source: "dashboard", ks_entity: "", layout: "swipe" }, // layout: "swipe" | "grid" (grid: all cameras in 2 columns, Echo Show 8 only) // source: "dashboard" | "kiosk_satellite" (ks_entity: its "Show <view>" button)
    climate: { enabled: false, entity: "" },
    weather: { enabled: false, entity: "" },
    calendar: { enabled: false, entities: [], source: "dashboard", ks_entity: "", ks_view: "Week" }, // ks_entity: its "Calendar view" select; ks_view: Day, Week, Month or Schedule
    timer: { enabled: false, source: "dashboard", entity: "", presets: [1, 5, 10, 15], auto_discover_google: true, auto_voice_pe: true },
    shopping: { enabled: false, entity: "", hide_completed: true },
    energy: { enabled: false, layout: "4", quick_buttons: [] },
  },
};

// The Home layouts with cards, and how many cards each has (the weather block comes on top of them).
const CARD_COUNTS = { controls: 2, controls3: 3, controls4: 4, controls8: 8 };
const ENERGY_COUNTS = { "1": 1, "2": 2, "4": 4 };

const PAGE_META = {
  home: { path: "home", label: "Home", icon: "mdi:home" },
  baby: { path: "baby-monitor", label: "Baby", icon: "mdi:baby-carriage" },
  cameras: { path: "cameras", label: "Cameras", icon: "mdi:cctv" },
  climate: { path: "zones", label: "Climate", icon: "mdi:fan" },
  weather: { path: "weather", label: "Weather", icon: "mdi:weather-partly-cloudy" },
  calendar: { path: "calendar", label: "Calendar", icon: "mdi:calendar" },
  timer: { path: "timer", label: "Timer", icon: "mdi:timer-outline" },
  shopping: { path: "shopping", label: "Shopping", icon: "mdi:cart-outline" },
  energy: { path: "energy", label: "Solar", icon: "mdi:solar-panel" },
};

// The pages in the order the user chose (page_order), with any page not in it following in the default order.
export function pageOrder(cfg) {
  const known = Object.keys(PAGE_META);
  const saved = (Array.isArray(cfg?.page_order) ? cfg.page_order : []).filter((k, i, a) => known.includes(k) && a.indexOf(k) === i);
  return [...saved, ...known.filter((k) => !saved.includes(k))];
}

// `repo` is the card's Marketplace (HACS) repository, used for the install links in the missing-cards notice.
// `check` tells apart cards that register the same element: the original Digital Clock (wassy92x) is also
// `digital-clock`, but it ignores the font size, padding and background options the clock relies on.
const DEPENDENCIES = [
  { element: "digital-clock", name: "Advanced Digital Clock", repo: "sierramike/lovelace-advanced-digital-clock", pages: ["home"],
    check: (el) => typeof el.getStubConfig === "function", wrong: "the original Digital Clock card is installed instead; remove it" },
  { element: "mushroom-empty-card", name: "Mushroom", repo: "piitaya/lovelace-mushroom", pages: ["home", "energy"] },
  { element: "mushroom-chips-card", name: "Mushroom", repo: "piitaya/lovelace-mushroom", pages: ["home"] },
  { element: "navbar-card", name: "Navbar Card", repo: "joseluis9595/lovelace-navbar-card", pages: ["home", "baby", "cameras", "climate", "weather", "calendar", "timer", "shopping", "energy"] },
  { element: "simple-timer-card", name: "Simple Timer Card", repo: "eyalgal/simple-timer-card", pages: ["timer"] },
  { element: "bubble-card", name: "Bubble Card", repo: "Clooos/Bubble-Card", pages: ["home4", "climate", "energy"] },
  { element: "mini-graph-card", name: "Mini Graph Card", repo: "kalkih/mini-graph-card", pages: ["homegraph"] },
  { element: "card-mod", name: "card-mod", repo: "thomasloven/lovelace-card-mod", pages: ["home", "weather", "calendar", "timer", "shopping", "energy"] },
  { element: "calendar-card-pro", name: "Calendar Card Pro", repo: "alexpfau/calendar-card-pro", pages: ["calendar"] },
  { element: "advanced-camera-card", name: "Advanced Camera Card", repo: "dermotduffy/advanced-camera-card", pages: ["baby", "cameras"] },
];

// A My Home Assistant link that opens the card's page in the user's own Marketplace (HACS), ready to download.
export const marketplaceLink = (repo) => {
  const [owner, repository] = repo.split("/");
  return `https://my.home-assistant.io/redirect/hacs_repository/?owner=${owner}&repository=${repository}&category=plugin`;
};

// Installed and usable: registered, and (when a card shares its element with a look-alike) the right card.
const installed = (d, registry) => {
  const el = registry.get(d.element);
  return !!el && (!d.check || d.check(el));
};

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

// A sensor or a number can be shown as a graph or as its current value (display: "graph" | "value").
// Sensors default to a graph (a plain sensor has nothing to adjust); numbers default to their value slider.
const GRAPHABLE = ["sensor", "number", "input_number"];
// On the Echo Show 5 only a sensor can be a graph: a number is always shown as its value.
// With four or eight cards there is no room for a graph (it needs a quadrant of its own, like the weather block), so every card shows its value.
export const canChooseDisplay = (b, device, layout) => {
  const domain = String((b && b.entity) || "").split(".")[0];
  return GRAPHABLE.includes(domain) && !(device === "echo_show_5" && domain !== "sensor") && layout !== "controls4" && layout !== "controls8";
};
export const displayOf = (b, device, layout) => {
  const domain = String((b && b.entity) || "").split(".")[0];
  if (!GRAPHABLE.includes(domain)) return "";
  if (!canChooseDisplay(b, device, layout)) return "value";
  return b.display === "graph" || b.display === "value" ? b.display : domain === "sensor" ? "graph" : "value";
};
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

function merge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  if (!isObj(over)) return out;
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

export const TIME_FORMATS = [
  ["auto", "Automatic (from your Home Assistant profile)"],
  ["12", "12-hour (9:05)"],
  ["24", "24-hour (21:05)"]
];

export function uses12Hour(cfg, hass) {
  if (cfg.time_format === "12") return true;
  if (cfg.time_format === "24") return false;
  const loc = hass && hass.locale;
  if (loc && loc.time_format === "12") return true;
  if (loc && loc.time_format === "24") return false;
  try {
    const lang = loc && loc.time_format === "language" ? loc.language : undefined;
    return !!new Intl.DateTimeFormat(lang, { hour: "numeric" }).resolvedOptions().hour12;
  } catch (e) {
    return false;
  }
}

export const HOME_LAYOUTS = ["clock", "controls", "controls3", "controls4", "controls8"]; // the kinds of home screen

export function normaliseConfig(raw) {
  // fresh copies of the defaults and of the given config, so editing the result never changes either (Home Assistant compares the
  // config it holds with the one the editor sends back to know whether Save is needed)
  const cfg = merge(JSON.parse(JSON.stringify(DEFAULT_CONFIG)), JSON.parse(JSON.stringify(raw || {})));
  if (!DEVICES[cfg.device]) cfg.device = "echo_show_5";
  if (!BACKGROUNDS[cfg.background]) cfg.background = "earth";
  if (!TIME_FORMATS.some(([v]) => v === String(cfg.time_format))) cfg.time_format = "auto";
  cfg.time_format = String(cfg.time_format);
  // the home screens: older configs have one (layout + quick_buttons). Each layout appears once; layout and quick_buttons mirror the first screen.
  const h = cfg.pages.home;
  const seen = new Set();
  let screens = (Array.isArray(h.screens) && h.screens.length ? h.screens : [{ layout: h.layout, quick_buttons: h.quick_buttons }])
    .filter((s) => isObj(s))
    .map((s) => ({ ...s, layout: HOME_LAYOUTS.includes(s.layout) ? s.layout : "clock", quick_buttons: Array.isArray(s.quick_buttons) ? s.quick_buttons : [] }))
    .filter((s) => !seen.has(s.layout) && seen.add(s.layout));
  if (!screens.length) screens = [{ layout: "clock", quick_buttons: [] }];
  h.screens = screens;
  h.layout = screens[0].layout;
  h.quick_buttons = screens[0].quick_buttons;
  const en = cfg.pages.energy;
  if (!ENERGY_COUNTS[en.layout]) en.layout = "4";
  if (!Array.isArray(en.quick_buttons)) en.quick_buttons = [];
  return cfg;
}

/* ---- Kiosk Satellite: its built-in Calendar, Cameras and Timers views ---- */

const KS_PAGES = ["cameras", "calendar", "timer"];
// The page was set to use Kiosk Satellite's own view (and Kiosk Satellite is turned on).
export const ksChosen = (cfg, key) => !!(cfg.kiosk_satellite && cfg.kiosk_satellite.enabled && KS_PAGES.includes(key) && cfg.pages[key].enabled && cfg.pages[key].source === "kiosk_satellite");
// ...and it has what it needs to run (the timer view needs no entity).
export const ksActive = (cfg, key) => ksChosen(cfg, key) && (key === "timer" || !!cfg.pages[key].ks_entity);

// A saved Kiosk Satellite entity can go stale (the device was renamed or re-added, so its entities got new ids and the old ones
// are unavailable). The saved entity is kept while it works; otherwise the one found on the Kiosk Satellite device is used.
export const ksPick = (hass, saved, found) => {
  const states = hass && hass.states;
  if (!states) return saved || found || "";
  const live = (id) => !!id && states[id] && states[id].state !== "unavailable";
  return live(saved) ? saved : live(found) ? found : saved || found || "";
};

// What the navbar button of a built-in page does.
export function ksAction(cfg, key) {
  const p = cfg.pages[key];
  if (key === "cameras") return { action: "perform-action", perform_action: "button.press", target: { entity_id: p.ks_entity } };
  if (key === "calendar") return { action: "perform-action", perform_action: "select.select_option", target: { entity_id: p.ks_entity }, data: { option: p.ks_view || "Week" } };
  return { action: "url", url_path: "ks://timers" }; // the timers view has no entity; Kiosk Satellite opens it from a ks:// link
}

// Finds the Kiosk Satellite entities of a device (its id, or any entity of it): its "Calendar view" and "Camera view" selects and the
// "Show <view>" buttons. Uses the entity registry when Home Assistant provides it, else the entity names (`select.<device>_calendar_view`).
export const ksRef = (k) => (k && (k.device || k.entity)) || ""; // the device (or an entity of it) the user chose
export function kioskEntities(hass, ref) {
  const out = { calendar: "", camera: "", buttons: [] };
  const id = String(ref || "");
  if (!id) return out;
  const reg = hass && hass.entities;
  const isEntity = id.includes(".");
  const dev = isEntity ? reg && reg[id] && reg[id].device_id : id; // a device id, or the device of the entity
  let ids = dev && reg ? Object.values(reg).filter((e) => e.device_id === dev).map((e) => e.entity_id) : [];
  if (!ids.length && isEntity) {
    const base = id.split(".")[1].replace(/_(calendar_view|camera_view|close_camera_view|active_camera_view|show_[a-z0-9_]+)$/, "");
    ids = Object.keys((hass && hass.states) || {}).filter((e) => e.split(".")[1].startsWith(base + "_"));
  }
  out.calendar = ids.find((e) => /^select\..*_calendar_view$/.test(e)) || "";
  out.camera = ids.find((e) => /^select\..*_camera_view$/.test(e)) || "";
  out.buttons = ids.filter((e) => /^button\..*_show_/.test(e) && !/_show_music_(assistant|library)$/.test(e));
  return out;
}

// The card is set to open a Kiosk Satellite view (and Kiosk Satellite is on), so it is a button.
export const hasShortcut = (cfg, b) => !!(cfg.kiosk_satellite && cfg.kiosk_satellite.enabled && b && b.shortcut && b.shortcut !== "none");

// A Home card can be a button that opens a Kiosk Satellite view (card.shortcut) instead of showing an entity. The views and, where there is no entity for it, the ks:// link.
export const KS_SHORTCUTS = {
  calendar: "Calendar",
  cameras: "Camera view",
  timers: "Timers",
  alarms: "Alarms",
  now_playing: "Now playing",
  music_library: "Music library",
  apps: "App launcher",
  intercom_video: "Intercom (Video)",
  intercom_audio: "Intercom (Audio)",
  custom_url: "Custom URL (ks:// or http://)",
};
const KS_LINKS = { timers: "ks://timers", alarms: "ks://alarms", now_playing: "ks://now-playing", music_library: "ks://music-library", apps: "ks://apps" };
export function ksShortcutAction(cfg, hass, b) {
  const k = cfg.kiosk_satellite;
  if (!k || !k.enabled || !b || !b.shortcut || b.shortcut === "none") return null;
  if (b.shortcut === "intercom_video" || b.shortcut === "intercom_audio") {
    const raw = String(b.shortcut_target || "").trim();
    if (!raw) return null;
    if (/^ks:\/\//i.test(raw)) return { action: "url", url_path: raw };
    const clean = raw.replace(/^\/+|\/+$/g, "");
    const suffix = b.shortcut === "intercom_video" ? "/video" : "";
    return { action: "url", url_path: `ks://intercom/${encodeURIComponent(clean)}${suffix}` };
  }
  if (b.shortcut === "custom_url") {
    const url = String(b.shortcut_url || "").trim();
    return url ? { action: "url", url_path: url } : null;
  }
  const found = kioskEntities(hass, ksRef(k));
  if (b.shortcut === "calendar") {
    const e = ksPick(hass, cfg.pages.calendar.ks_entity, found.calendar);
    return e ? { action: "perform-action", perform_action: "select.select_option", target: { entity_id: e }, data: { option: cfg.pages.calendar.ks_view || "Week" } } : { action: "url", url_path: "ks://calendar" };
  }
  if (b.shortcut === "cameras") {
    const foundCam = found.buttons.find((x) => /camera/.test(x)) || found.buttons[0];
    const e = ksPick(hass, b.shortcut_view || cfg.pages.cameras.ks_entity, foundCam);
    return e ? { action: "perform-action", perform_action: "button.press", target: { entity_id: e } } : null;
  }
  return KS_LINKS[b.shortcut] ? { action: "url", url_path: KS_LINKS[b.shortcut] } : null;
}

export function missingDependencies(cfg, registry = customElements) {
  const enabled = Object.keys(cfg.pages).filter((p) => cfg.pages[p].enabled && !ksChosen(cfg, p) && (p !== "energy" || cfg.device === "echo_show_8"));
  const screens = cfg.pages.home.screens || [{ layout: cfg.pages.home.layout, quick_buttons: cfg.pages.home.quick_buttons }];
  if (cfg.pages.home.enabled && screens.some((s) => s.layout in CARD_COUNTS)) enabled.push("home4");
  // a sensor or number shown as a graph among the controls of the block layouts needs the Mini Graph Card
  if (cfg.pages.home.enabled && screens.some((s) => s.layout in CARD_COUNTS && (s.quick_buttons || []).some((b) => displayOf(b, cfg.device, s.layout) === "graph" && !hasShortcut(cfg, b)))) enabled.push("homegraph");
  const energySlots = ENERGY_COUNTS[cfg.pages.energy.layout] || 4;
  if (cfg.pages.energy.enabled && cfg.device === "echo_show_8" && (cfg.pages.energy.quick_buttons || []).slice(0, energySlots).some((b) => b && b.entity && !hasShortcut(cfg, b) && displayOf(b, cfg.device, "energy") === "graph")) enabled.push("homegraph");
  return DEPENDENCIES.filter((d) => d.pages.some((p) => enabled.includes(p)) && !installed(d, registry) && !(d.element === "navbar-card" && cfg.navbar && cfg.navbar.hide));
}

function dashboardBase(cfg) {
  if (cfg.dashboard_path) return cfg.dashboard_path.replace(/^\/|\/$/g, "");
  const seg = (typeof location !== "undefined" ? location.pathname : "").split("/")[1];
  return seg || "lovelace";
}

/* ------------------------------------------------------------------ */
/* Shared navbar                                                        */
/* ------------------------------------------------------------------ */

const MAX_NAVBAR_BUTTONS = 5; // Echo Show limit for the side menu

// Lays out navbar routes: pages first, light toggle always top level. If everything
// does not fit in MAX_NAVBAR_BUTTONS, the overflow pages move into a "More" popup
// that takes the slot just before the light.
// `tail` routes (the climate fan) sit at the very bottom, between the "More" popup and the light.
export function layoutNavbarRoutes(pages, lightRoute, max = MAX_NAVBAR_BUTTONS, tail = []) {
  const slots = max - (lightRoute ? 1 : 0) - tail.length;
  let routes;
  if (pages.length <= slots) {
    routes = [...pages];
  } else {
    routes = pages.slice(0, slots - 1);
    routes.push({
      icon: "mdi:dots-horizontal",
      label: pages[0].label ? "More" : "",
      popup: pages.slice(slots - 1),
      tap_action: { action: "open-popup" },
    });
  }
  routes.push(...tail);
  if (lightRoute) routes.push(lightRoute);
  return routes;
}

function buildNavbar(cfg, base, { autoPadding = true } = {}) {
  const pages = [];
  const tail = []; // the climate fan goes below the "More" popup, above the light
  for (const key of pageOrder(cfg)) {
    const meta = PAGE_META[key];
    if (!cfg.pages[key].enabled) continue;
    if (key === "energy" && cfg.device !== "echo_show_8") continue;
    if (KS_PAGES.includes(key) && ksChosen(cfg, key)) {
      // Kiosk Satellite's own view: the button runs an action instead of going to a page of this dashboard
      if (ksActive(cfg, key)) pages.push({ icon: meta.icon, label: cfg.show_labels ? meta.label : "", url: "", tap_action: ksAction(cfg, key) });
      continue;
    }
    const route = { icon: key === "home" && cfg.pages.home.screens?.[0]?.icon ? cfg.pages.home.screens[0].icon : meta.icon, label: cfg.show_labels ? meta.label : "", url: `/${base}/${meta.path}` };
    // Climate is a pop-up on the current page, not a page of its own
    if (key === "climate") { route.url = CLIMATE_HASH; tail.push(route); continue; }
    pages.push(route);
    // more home screens each get a button after Home
    if (key === "home") for (let i = 1; i < (cfg.pages.home.screens || []).length; i++) pages.push({ icon: cfg.pages.home.screens[i].icon || "mdi:home-outline", label: cfg.show_labels ? `Home ${i + 1}` : "", url: `/${base}/home-${i + 1}` });
  }
  // Kiosk Satellite shortcuts follow the pages (and move into the "More" pop-up with them when the bar is full)
  for (const sc of cfg._navShortcuts || []) pages.push({ icon: sc.icon, label: cfg.show_labels ? sc.label : "", url: "", tap_action: sc.tap_action });
  const light = cfg.navbar.light_entity;
  const lightRoute = light
    ? {
        icon: "mdi:lightbulb",
        label: "",
        url: "",
        tap_action: { action: "toggle", entity: light },
        hold_action: { action: "more-info", entity: light },
        icon_color:
          "[[[\n  return hass.states['" + light + "']?.state === 'on' ? 'yellow' : 'var(--primary-text-color)';\n]]]\n",
      }
    : null;
  const routes = layoutNavbarRoutes(pages, lightRoute, DEVICES[cfg.device].maxButtons, tail);
  const card = {
    type: "custom:navbar-card",
    routes,
    mobile: { mode: "floating" },
  };
  card.desktop = { position: "right", mode: "floating" };
  const nb = DEVICES[cfg.device].navbar;
  {
    card.styles = [
      `.navbar { --navbar-primary-color: ${(cfg.palette || DEFAULT_PALETTE).accent}; } /* the selected page uses the background's accent colour */`,
      `.navbar-card { border-radius: ${BLOCK_RADIUS} !important; } /* rounded like the blocks */`,
      ...(nb ? [
      `.navbar.desktop { --navbar-route-icon-size: ${nb.icon}px; }`,
      `.navbar-card.desktop { gap: ${nb.gap}px !important; }`,
      `.button { max-width: ${nb.button}px !important; height: ${nb.button}px !important; }`] : []),
      "",
    ].join("\n");
  }
  // Full-screen content (live video) should run behind the floating navbar, not stop short of it.
  if (!autoPadding) card.layout = { auto_padding: { enabled: false } };
  return card;
}

/* ------------------------------------------------------------------ */
/* Pages                                                                */
/* ------------------------------------------------------------------ */

/* ---- Colours taken from the chosen background ---- */

// Buttons, bars and dialogs use colours picked from the background: a tan/mid tone for buttons, a darker tone for
// secondary buttons, a dark brown for tracks, and a near-black ink for text on them.
const DEFAULT_PALETTE = { accent: "#BD9D89", accent2: "#806F62", track: "#533F36", ink: "#002327", text: "#F3E9E2" };

const rgbHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const rgbaOf = (hex, a) => `rgba(${(hexRgb(hex) || [0, 0, 0]).join(", ")}, ${a})`;
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const luminance = ([r, g, b]) => { const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrastRatio = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// Picks the palette from a list of colour clusters [{ rgb, w }] (w = share of the picture).
export function paletteFromClusters(clusters) {
  const cl = clusters.filter((c) => c.w > 0);
  if (!cl.length) return { ...DEFAULT_PALETTE };
  const mids = cl.filter((c) => luminance(c.rgb) > 0.12 && luminance(c.rgb) < 0.85);
  const accent = [...(mids.length ? mids : cl)].sort((a, b) => b.w - a.w)[0];
  const la = luminance(accent.rgb);
  const darker = cl.filter((c) => c !== accent && luminance(c.rgb) < la).sort((a, b) => luminance(b.rgb) - luminance(a.rgb));
  const accent2 = darker[0] ? darker[0].rgb : accent.rgb.map((v) => v * 0.7);
  const track = darker[1] ? darker[1].rgb : accent.rgb.map((v) => v * 0.45);
  const darkest = [...cl].sort((a, b) => luminance(a.rgb) - luminance(b.rgb))[0].rgb;
  // text on the accent: the darkest colour of the picture if readable, else near-black, else near-white
  const cands = [darkest, [10, 10, 10], [245, 245, 245]];
  const ink = cands.find((c) => contrastRatio(c, accent.rgb) >= 4.5) || [...cands].sort((a, b) => contrastRatio(b, accent.rgb) - contrastRatio(a, accent.rgb))[0];
  return {
    accent: rgbHex(accent.rgb),
    accent2: rgbHex(accent2),
    track: rgbHex(track),
    ink: rgbHex(ink),
    text: rgbHex(accent.rgb.map((v) => v + (255 - v) * 0.85)),
  };
}

// k-means over pixels [[r,g,b], ...] -> palette
export function paletteFromPixels(px, K = 7) {
  if (!px.length) return { ...DEFAULT_PALETTE };
  // farthest-point start so small but distinct colours get their own cluster
  const step = Math.max(1, Math.floor(px.length / 1500)), sample = px.filter((_, i) => i % step === 0);
  const cen = [sample[0]];
  while (cen.length < K) {
    let best = null, bd = -1;
    for (const p of sample) { const d = Math.min(...cen.map((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)); if (d > bd) { bd = d; best = p; } }
    if (bd <= 0) break;
    cen.push(best);
  }
  let asg = new Array(px.length).fill(0);
  for (let it = 0; it < 15; it++) {
    for (let i = 0; i < px.length; i++) {
      let b = 0, bd = Infinity;
      for (let j = 0; j < cen.length; j++) { const q = cen[j], d = (px[i][0] - q[0]) ** 2 + (px[i][1] - q[1]) ** 2 + (px[i][2] - q[2]) ** 2; if (d < bd) { bd = d; b = j; } }
      asg[i] = b;
    }
    for (let j = 0; j < cen.length; j++) { const q = cen[j]; let n = 0, sr = 0, sg = 0, sb = 0; for (let i = 0; i < px.length; i++) if (asg[i] === j) { n++; sr += px[i][0]; sg += px[i][1]; sb += px[i][2]; } cen[j] = n ? [sr / n, sg / n, sb / n] : q; }
  }
  const w = new Array(cen.length).fill(0); asg.forEach((a) => w[a]++);
  return paletteFromClusters(cen.map((rgb, j) => ({ rgb, w: w[j] / px.length })));
}

// Built-in gradient backgrounds: use their colour stops directly.
export function paletteFromGradient(css) {
  const stops = (String(css).match(/#[0-9a-f]{6}/gi) || []).map(hexRgb).filter(Boolean);
  return stops.length ? paletteFromClusters(stops.map((rgb) => ({ rgb, w: 1 / stops.length }))) : { ...DEFAULT_PALETTE };
}

// Palette that needs no image loading (gradients, no background). Custom images are read by resolvePalette.
export function palettePreset(cfg) {
  const css = BACKGROUNDS[cfg.background]?.css;
  return css ? paletteFromGradient(css) : { ...DEFAULT_PALETTE };
}

const PALETTE_KEYS = ["accent", "accent2", "track", "ink", "text"];
// The picked palette with any colours the user chose themselves laid over it (invalid values are ignored).
export function applyPaletteOverride(pal, over) {
  const out = { ...pal };
  for (const k of PALETTE_KEYS) { const rgb = over && hexRgb(over[k]); if (rgb) out[k] = rgbHex(rgb); }
  return out;
}

// Samples a picture (same-origin or CORS-enabled URL) in the browser.
export async function paletteFromImageUrl(url) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
  const w = 120, h = Math.max(1, Math.round((120 * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, px = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  return paletteFromPixels(px);
}

// An image URL can contain {device}, which becomes the screen name (echo_show_5 / echo_show_8), so each device loads a copy cut
// to its own screen size (e.g. /local/bg/Greenery.{device}.webp). A plain URL is used as it is.
const imageUrl = (cfg) => String(cfg.custom_background || "").replace(/\{device\}/g, cfg.device || "echo_show_5");

// The photo a background uses: the custom image URL; "" for a gradient or none.
const backgroundImage = (cfg) => (cfg.background === "custom" ? imageUrl(cfg) : "");

const paletteCache = new Map();
export async function resolvePalette(cfg) {
  if (backgroundImage(cfg)) {
    const key = backgroundImage(cfg);
    if (!paletteCache.has(key)) {
      try { paletteCache.set(key, await paletteFromImageUrl(key)); } catch (e) { paletteCache.set(key, { ...DEFAULT_PALETTE }); }
    }
    return paletteCache.get(key);
  }
  return palettePreset(cfg);
}

function backgroundFor(cfg) {
  if (backgroundImage(cfg)) {
    // A light image would wash the page out against the light text, so the lighter the palette, the more it is dimmed.
    const pal = cfg.palette;
    const m = pal ? (luminance(hexRgb(pal.accent) || [0, 0, 0]) + luminance(hexRgb(pal.accent2) || [0, 0, 0]) + luminance(hexRgb(pal.track) || [0, 0, 0])) / 3 : 0;
    return {
      opacity: Number(cfg.background_opacity) > 0 ? Math.min(100, Number(cfg.background_opacity)) : (m < 0.25 ? 50 : m < 0.4 ? 42 : m < 0.55 ? 36 : 30),
      alignment: "center right",
      size: "cover",
      repeat: "no-repeat",
      attachment: "fixed",
      image: backgroundImage(cfg),
    };
  }
  const css = BACKGROUNDS[cfg.background]?.css;
  return css ? css : undefined;
}

// Scales every number in a CSS length such as "50px" or ".5em".
const scaleN = (n) => Math.round(n * 1000) / 1000;
const scaleCss = (v, k) => String(v).replace(/\d*\.?\d+/, (n) => String(Math.round(parseFloat(n) * k * 1000) / 1000));

function homeClockStack(cfg, dev, hass, { vh = false, left = false } = {}) {
  const clockStack = [
    {
      type: "custom:digital-clock",
      padding: vh ? "0" : dev.clock.padding, // beside the tiles the clock is centred by the grid, so no top offset
      background: "transparent",
      additionalCSS: "border:none;box-shadow:none",
      firstLineFormat: uses12Hour(cfg, hass) ? "h:mm" : "H:mm", // no AM/PM: it would make the big clock too wide
      secondLineFormat: "cccc d LLLL",
      firstLineLayout: { textAlign: left ? "left" : "center", lineHeight: vh ? "1em" : dev.clock.lineHeight, fontSize: vh ? "24vh" : dev.clock.size, fontWeight: "normal" },
      secondLineLayout: { textAlign: left ? "left" : "center", lineHeight: vh ? "1.5em" : dev.clock.dateLineHeight, fontSize: vh ? "5vh" : dev.clock.dateSize, fontWeight: "normal" },
    },
  ];
  if (cfg.pages.home.weather) {
    // beside the quick-control tiles (vh layouts) the weather chip is smaller so it fits the narrower clock column
    const c = vh ? Object.fromEntries(Object.entries(dev.chip).map(([k, v]) => [k, scaleCss(v, 0.75)])) : dev.chip;
    clockStack.push({
      type: "custom:mushroom-chips-card",
      chips: [
        {
          type: "weather",
          entity: cfg.pages.home.weather,
          show_conditions: true,
          show_temperature: true,
          tap_action: { action: "more-info" },
        },
      ],
      alignment: left ? "start" : "center",
      card_mod: {
        style:
          "ha-card {\n" +
          `  --chip-height: ${c.height} !important;\n` +
          `  --chip-font-size: ${c.font} !important;\n` +
          `  --chip-icon-size: ${c.icon} !important;\n` +
          `  --chip-padding: ${c.padding} !important;\n` +
          `  --chip-border-radius: ${c.radius} !important;\n` +
          "  --chip-background: transparent !important;\n" +
          "}\n",
      },
    });
  }
  return clockStack;
}

/* ---- Home with quick controls: clock on the left, large rectangular buttons on the right ---- */

// Grid cards have no ha-card, so spacing goes on :host. The navbar card already reserves its own space on the right.
const homeGridCss = (pad = 1, gap = 0) => [
  ":host {",
  "  display: block;",
  "  box-sizing: border-box;",
  "  height: calc(100vh - 8px) !important;",
  "  min-height: calc(100vh - 8px) !important;",
  "  /* +8px on top balances the 8px the stack leaves for the floating navbar, so content is centred on the screen */",
  `  padding: calc(${scaleN(6 * pad)}vh + 8px) ${scaleN(2 * pad + gap)}vw ${scaleN(6 * pad)}vh ${scaleN(2 * pad)}vw !important;`,
  "  --grid-card-gap: 7vw; /* space between the clock and the tiles */",
  "  --stack-card-gap: 3vh;",
  "}",
  "#root { align-items: center !important; } /* centre the clock against the buttons */",
  "",
].join("\n");

const TILE_OPACITY = 0.6;
// The panel behind a block: the palette's track colour darkened and mostly opaque, so its outline shows on any background.
const mixHex = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return x && y ? rgbHex(x.map((v, i) => v + (y[i] - v) * t)) : a; };
// The slider fill of a thermostat follows its mode: orange when heating, blue when cooling, in tones that match the palette.
// Bubble Card evaluates the ${...} template in its styles each time the state changes.
const climateFillStyle = (pal) => {
  const heat = mixHex(pal.accent, "#E8782A", 0.5);
  const cool = mixHex(pal.accent2, "#3F86C4", 0.5);
  return `.bubble-range-fill { background-color: \${state === "heat" ? "${heat}" : state === "cool" ? "${cool}" : state === "fan_only" || state === "dry" ? "${pal.accent2}" : "${pal.accent}"} !important; }
`;
};
// Darkens a colour (towards black) until the palette's text colour reads on it (contrast >= 4.5).
const darkenFor = (hex, textHex, k0 = 1, min = 4.5) => {
  const c = hexRgb(hex), t = hexRgb(textHex);
  if (!c || !t) return c || [0, 0, 0];
  let k = k0;
  while (k > 0.2 && contrastRatio(c.map((v) => v * k), t) < min) k -= 0.05;
  return c.map((v) => Math.round(v * k));
};
// The panel behind a block: the palette's track colour darkened (at least to 65%, more if the text needs it) and mostly opaque.
const panelBg = (pal) => `rgba(${darkenFor(pal.track, pal.text, 0.65).join(", ")}, 0.8)`;
const solidBg = (pal, hex, min = 4.5) => rgbHex(darkenFor(hex, pal.text, 1, min));
const TILE_RADIUS = "999px"; // pill-shaped tiles
const vhs = (n, ts = 1) => Math.round(n * ts * 100) / 100 + "vh"; // a font size in vh, enlarged by the device's text scale
const tileStyles = (pal = DEFAULT_PALETTE, radius = TILE_RADIUS, block = false, ts = 1) => [
  `.bubble-button-container { background-color: ${panelBg(pal)} !important; }`,
  `.bubble-range-fill { background-color: ${solidBg(pal, pal.accent, 3)} !important; opacity: ${TILE_OPACITY} !important; filter: brightness(0.9); }`,
  `ha-card, .bubble-button-container, .bubble-background, .bubble-range-slider { border-radius: ${radius} !important; overflow: hidden; }`,
  ...(block === "compact"
    ? [
        // compact block (four share a quadrant, 8 tiles total on the right): icon top left, name/state bottom left
        ".bubble-range-value { display: none !important; }",
        ".bubble-wrapper { flex-direction: column !important; align-items: flex-start !important; justify-content: space-between !important; }",
        ".bubble-icon-container { margin: 1.5vh 0 0 2vh !important; width: 5.2vh !important; height: 5.2vh !important; min-width: 5.2vh !important; background: transparent !important; box-shadow: none !important; }",
        `.bubble-icon { --mdc-icon-size: 4.5vh !important; color: ${pal.text} !important; }`,
        ".bubble-name-container { display: block !important; flex: none !important; margin: 0 2vh 1.5vh 2vh !important; width: calc(100% - 4vh) !important; min-width: 0 !important; text-align: left !important; }",
        `.bubble-state { display: block !important; margin: 0 !important; font-size: ${vhs(2.3, ts)} !important; font-weight: 400 !important; line-height: 1.1 !important; text-align: left !important; opacity: 0.8 !important; color: ${pal.text} !important; }`,
        `.bubble-name { display: -webkit-box !important; -webkit-box-orient: vertical !important; -webkit-line-clamp: 2 !important; white-space: normal !important; overflow: hidden !important; text-overflow: clip !important; font-size: ${vhs(3, ts)} !important; font-weight: 400 !important; line-height: 1.15 !important; text-align: left !important; color: ${pal.text} !important; opacity: 1 !important; }`,
      ]
    : block === "narrow"
    ? [
        // narrow block (two share a quadrant): the icon in the top left corner, the name at the bottom left on up to two lines
        ".bubble-range-value { display: none !important; }",
        ".bubble-wrapper { flex-direction: column !important; align-items: flex-start !important; justify-content: space-between !important; }",
        ".bubble-icon-container { margin: 3vh 0 0 3vh !important; width: 8vh !important; height: 8vh !important; min-width: 8vh !important; background: transparent !important; box-shadow: none !important; }",
        `.bubble-icon { --mdc-icon-size: 6.5vh !important; color: ${pal.text} !important; }`,
        ".bubble-name-container { display: block !important; flex: none !important; margin: 0 2.5vh 3vh 3vh !important; width: calc(100% - 5.5vh) !important; min-width: 0 !important; text-align: left !important; }",
        `.bubble-state { display: block !important; margin: 0 !important; font-size: ${vhs(3, ts)} !important; font-weight: 400 !important; text-align: left !important; opacity: 0.8 !important; color: ${pal.text} !important; }`,
        `.bubble-name { display: -webkit-box !important; -webkit-box-orient: vertical !important; -webkit-line-clamp: 2 !important; white-space: normal !important; overflow: hidden !important; text-overflow: clip !important; font-size: ${vhs(3.6, ts)} !important; font-weight: 400 !important; line-height: 1.2 !important; text-align: left !important; color: ${pal.text} !important; opacity: 1 !important; }`,
      ]
    : block
    ? [
        // block layout: the icon in the top left corner, the name in the top right
        ".bubble-range-value { display: none !important; }",
        `.bubble-state { display: block !important; margin: 0 !important; font-size: ${vhs(3.6, ts)} !important; font-weight: 400 !important; line-height: 1.2 !important; text-align: right !important; opacity: 0.8 !important; color: ${pal.text} !important; }`,
        ".bubble-wrapper { align-items: flex-start !important; justify-content: flex-start !important; }",
        ".bubble-content-container { width: 100% !important; box-sizing: border-box !important; align-items: flex-start !important; justify-content: space-between !important; padding: 0 !important; }",
        ".bubble-icon-container { margin: 3vh 0 0 3.5vh !important; width: 8vh !important; height: 8vh !important; min-width: 8vh !important; background: transparent !important; box-shadow: none !important; }",
        `.bubble-icon { --mdc-icon-size: 6.5vh !important; color: ${pal.text} !important; }`,
        ".bubble-name-container { display: block !important; flex: 1 !important; margin: 3.4vh 3.5vh 0 0 !important; min-width: 0 !important; text-align: right !important; }",
        `.bubble-name { display: block !important; font-size: ${vhs(4.6, ts)} !important; font-weight: 400 !important; line-height: 1.2 !important; text-align: right !important; color: ${pal.text} !important; opacity: 1 !important; }`,
      ]
    : [
        ".bubble-name-container { display: none !important; }",
        ".bubble-wrapper { justify-content: center !important; }",
        ".bubble-icon-container { margin: 0 !important; width: 19vh !important; height: 19vh !important; min-width: 19vh !important; background: transparent !important; box-shadow: none !important; }",
        `.bubble-icon { --mdc-icon-size: 10vh !important; color: ${pal.text} !important; }`,
      ]),
  "",
].join("\n");

// A sensor's current value as a tile: the value large at the bottom right, under the icon and name of the block layout.
const valueTileCss = (block, ts = 1) => block === "compact"
  ? `.bubble-name { -webkit-line-clamp: 1 !important; }\n.bubble-state { font-size: ${vhs(3.6, ts)} !important; line-height: 1.1 !important; opacity: 1 !important; font-weight: 400 !important; }\n`
  : block === "narrow"
  ? `.bubble-state { font-size: ${vhs(4.8, ts)} !important; line-height: 1.1 !important; opacity: 1 !important; font-weight: 400 !important; }\n`
  : [
      ".bubble-name-container { align-self: stretch !important; display: flex !important; flex-direction: column !important; justify-content: space-between !important; margin-bottom: 3vh !important; }",
      `.bubble-state { font-size: ${vhs(11, ts)} !important; line-height: 1 !important; opacity: 1 !important; font-weight: 400 !important; }`,
      "",
    ].join("\n");

// ---- dynamic tiles: the card type follows the kind of entity ----
const TOGGLE_DOMAINS = ["switch", "input_boolean", "automation", "humidifier", "siren", "remote", "group"];

// A light is shown as a slider (tap toggles, drag dims) unless Home Assistant says it cannot dim.
function isDimmable(entity, hass) {
  if (!entity.startsWith("light.")) return false;
  const modes = hass?.states?.[entity]?.attributes?.supported_color_modes;
  return !(Array.isArray(modes) && modes.length === 1 && modes[0] === "onoff");
}

// A weather block for the block layouts, after the Nest Hub's: condition at the top left, the icon on the left opposite the temperature on the right,
// a thin line, then today's weekday on the left and the high and low on the right.
const weatherBlockCss = (rows, pal, radius) => [
  "ha-card {",
  `  background: ${solidBg(pal, pal.accent2)} !important;`,
  `  color: ${pal.text} !important;`,
  `  border-radius: ${radius} !important;`,
  "  box-shadow: none !important;",
  "  border: none !important;",
  "  box-sizing: border-box !important;",
  `  height: calc(${rows} * var(--row-height) + ${rows - 1} * var(--row-gap)) !important;`,
  "  display: flex !important;",
  "  flex-direction: column !important;",
  "  justify-content: space-between !important;",
  "  padding: 3.5vh 4vh 3vh !important;",
  "  overflow: hidden !important;",
  "}",
  "ha-card div.content { display: grid !important; grid-template-columns: 1fr auto auto !important; grid-template-rows: auto 1fr !important; align-items: center !important; column-gap: 1.5vh !important; padding: 0 !important; flex: 1 !important; width: 100% !important; box-sizing: border-box !important; }",
  "ha-card div.info { display: contents !important; }",
  "ha-card div.name-state { grid-column: 1 / -1; grid-row: 1; justify-self: start; }",
  "ha-card div.name-state div.state { font-size: 4.2vh !important; line-height: 1.2 !important; }",
  "ha-card div.name-state div.name { display: none !important; }",
  "ha-card div.icon-image { grid-column: 1; grid-row: 2; justify-self: start; display: block !important; transform: translateY(0.8vh); }",
  "ha-card div.icon-image img, ha-card div.icon-image ha-icon, ha-card div.icon-image svg { width: 12vh !important; height: 12vh !important; --mdc-icon-size: 12vh; }",
  "ha-card div.temp-attribute { grid-column: 2 / -1; grid-row: 2; justify-self: end; padding: 0 !important; text-align: right !important; }",
  "ha-card div.temp-attribute .temp { font-size: 11vh !important; line-height: 1 !important; padding: 0 !important; }",
  "ha-card div.temp-attribute .temp span { font-size: 4vh !important; vertical-align: top; margin-left: 0 !important; }",
  "ha-card div.temp-attribute .attribute { display: none !important; }",
  `  ha-card div.forecast { display: flex !important; flex: none !important; padding: 2vh 0 0 !important; margin: 0 !important; border-top: 0.3vh solid ${pal.text} !important; width: 100% !important; mask-image: none !important; -webkit-mask-image: none !important; overflow: visible !important; }`,
  "ha-card div.forecast-item { display: flex !important; flex-direction: row !important; align-items: baseline !important; width: 100% !important; min-width: 0 !important; box-sizing: border-box !important; padding: 0 !important; margin: 0 !important; gap: 1.5vh !important; overflow: visible !important; }",
  "ha-card div.forecast-item:nth-child(n+2) { display: none !important; }",
  `ha-card div.forecast-item div.forecast-item-label { order: 1; flex: 1; text-align: left !important; font-size: 4vh !important; opacity: 1 !important; color: ${pal.text} !important; }`,
  "ha-card div.forecast-item div.temp { order: 2; flex: none !important; font-size: 3.8vh !important; }",
  "ha-card div.forecast-item div.templow { order: 3; flex: none !important; font-size: 3.8vh !important; opacity: 0.75; }",
  "ha-card div.forecast-item div.forecast-image-icon { display: none !important; }",
  "",
].join("\n");

// A sensor in the block layouts: a Mini Graph Card (icon, name, value and a line graph of the last day) on the same panel as
// the other blocks. Like the weather block it is double wide, in a quadrant of its own.
const graphBlockCss = (rows, pal, radius) => [
  `:host { display: block !important; height: calc(${rows} * var(--row-height) + ${rows - 1} * var(--row-gap)) !important; }`,
  "ha-card {",
  `  background: ${panelBg(pal)} !important;`,
  `  color: ${pal.text} !important;`,
  `  border-radius: ${radius} !important;`,
  "  box-shadow: none !important;",
  "  border: none !important;",
  "  box-sizing: border-box !important;",
  "  height: 100% !important;",
  "  padding: 0 !important;",
  "  display: flex !important;",
  "  flex-direction: column !important;",
  "  justify-content: flex-end !important;",
  "  overflow: hidden !important;",
  "}",
  // the same arrangement as the other blocks: icon in the top left corner, name top right with the value under it
  "ha-card .header { position: absolute !important; top: 0; left: 0; right: 0; height: 0; padding: 0 !important; }",
  `ha-card .icon { position: absolute !important; top: 3vh; left: 3.5vh; padding: 0 !important; color: ${pal.text} !important; }`,
  `ha-card .icon ha-icon { --mdc-icon-size: 6.5vh; color: ${pal.text} !important; }`,
  `ha-card .name { position: absolute !important; top: 3.4vh; right: 3.5vh; width: auto !important; max-width: 60% !important; font-size: 4.6vh !important; font-weight: 400 !important; line-height: 1.2 !important; opacity: 1 !important; color: ${pal.text} !important; }`,
  `ha-card .name span, ha-card .name .ellipsis { font-weight: 400 !important; opacity: 1 !important; color: ${pal.text} !important; }`,
  "ha-card .states { position: absolute !important; top: 9.8vh; right: 3.5vh; padding: 0 !important; justify-content: flex-end !important; }",
  `ha-card .state__value, ha-card .state__uom { font-size: 3.6vh !important; font-weight: 400 !important; opacity: 0.8; color: ${pal.text} !important; }`,
  // the unit sits on the baseline of the digits and a little smaller (the card puts it at the bottom of the line, which makes a wide
  // unit such as % look big and low)
  "ha-card .state { align-items: baseline !important; }",
  "ha-card .state__uom { font-size: 2.8vh !important; align-self: baseline !important; vertical-align: baseline !important; margin-left: 0.5vh !important; }",
  "ha-card .graph { padding: 0 !important; }",
  "",
].join("\n");

// The graph line: the palette's dark ink colour lightened, a cool tone that stands apart from the warm accents and text.
const graphLineColor = (pal) => {
  const ink = hexRgb(pal.ink) || [1, 35, 39];
  return rgbHex(ink.map((v) => v + (255 - v) * 0.6));
};

function graphBlock(entity, name, rows, pal, radius, icon, viewH = 602, rowVh = BLOCK_ROW, gapVh = BLOCK_GAP, pointsPerHour = 2) {
  const card = {
    type: "custom:mini-graph-card",
    entities: [{ entity }],
    hours_to_show: 24,
    points_per_hour: pointsPerHour,
    height: Math.round(((rows * rowVh + (rows - 1) * gapVh) / 100) * viewH * 0.84), // px: about 84% of the block (195px on the Show 8)
    line_width: 3,
    line_color: graphLineColor(pal),
    smoothing: true,
    animate: false,
    show: { icon: true, name: true, state: true, graph: "line", fill: "fade", points: false, legend: false, labels: false, extrema: false },
    card_mod: { style: graphBlockCss(rows, pal, radius) },
  };
  if (name) card.name = name;
  if (icon) card.icon = icon;
  return card;
}

// A media player in the block layout. In a double wide slot (a quadrant of its own) it is Bubble Card's full media player (cover art as the
// background, play/pause and power buttons along the bottom); where it shares a quadrant it only shows the name and play/pause.
const WIDE_BLOCKS = new WeakSet(); // blocks that fill a quadrant of their own (like the weather block and graphs)
const mediaStyles = (pal, radius, wide, ts = 1) => [
  `ha-card { --bubble-border-radius: ${radius}; --bubble-media-player-border-radius: ${radius}; --bubble-icon-color: ${pal.text}; --bubble-media-player-buttons-border-radius: 999px; --bubble-main-buttons-background-color: transparent; --bubble-media-player-play-pause-icon-color: ${pal.text}; }`,
  `ha-card, .bubble-container, .bubble-media-player-container, .bubble-background { border-radius: ${radius} !important; overflow: hidden; }`,
  // the panel, like the other blocks (the container carries the colour; the blurred cover art, when there is one, is drawn by the background layer on top of it)
  `.bubble-media-player-container { background: ${panelBg(pal)} !important; }`,
  `.bubble-background { background-color: transparent !important; }`,
  // the icon in the top left corner without its circle, the name and state in the top right, like the other blocks
  ".bubble-media-player.bubble-wrapper { align-items: flex-start !important; }",
  `.bubble-main-icon-container { margin: 3vh 0 0 3.5vh !important; width: 8vh !important; height: 8vh !important; min-width: 8vh !important; background: transparent !important; box-shadow: none !important; }`,
  `.bubble-main-icon { --mdc-icon-size: 6.5vh !important; color: ${pal.text} !important; }`,
  `.bubble-name-container { flex: 1 !important; min-width: 0 !important; margin: 3.4vh 3.5vh 0 1.5vh !important; text-align: right !important; display: block !important; }`,
  `.bubble-name { display: block !important; font-size: ${vhs(wide ? 4.6 : 3.6, ts)} !important; font-weight: 400 !important; line-height: 1.2 !important; color: ${pal.text} !important; }`,
  `.bubble-state { display: block !important; font-size: ${vhs(wide ? 3.6 : 3, ts)} !important; font-weight: 400 !important; line-height: 1.2 !important; opacity: 0.8 !important; color: ${pal.text} !important; }`,
  `.bubble-title, .bubble-artist { color: ${pal.text} !important; }`,
  // never the track title and artist: the block always shows its name and state, even while something plays (Bubble swaps them for the title)
  ".bubble-media-info-container, .bubble-title, .bubble-artist { display: none !important; }",
  ".bubble-name-container, .bubble-name, .bubble-state { display: block !important; visibility: visible !important; opacity: 1 !important; }",
  // the buttons along the bottom: round, with the palette's accent colour on play / pause
  `.bubble-buttons-container { padding: 0 3vh 3vh 3vh !important; gap: 2vh !important; }`,
  `.bubble-media-button { height: ${wide ? 8 : 7}vh !important; border-radius: 999px !important; background: ${rgbaOf(pal.accent, 0.3)} !important; }`,
  `.bubble-play-pause-button { background: ${solidBg(pal, pal.accent, 3)} !important; }`,
  `.bubble-media-button-icon { --mdc-icon-size: 4.8vh !important; color: ${pal.text} !important; }`,
  "",
].join("\n");
function mediaBlock(b, rows, pal, radius, { wide = true, textScale = 1 } = {}) {
  const e = b.entity;
  const card = {
    type: "custom:bubble-card",
    card_type: "media-player",
    entity: e,
    rows,
    cover_background: wide,
    main_buttons_position: "bottom",
    main_buttons_full_width: true,
    // wide: play/pause and power; compact: play/pause only
    hide: wide
      ? { next_button: true, previous_button: true, power_button: false, play_pause_button: false }
      : { next_button: true, previous_button: true, power_button: true, play_pause_button: false, volume_button: true },
    state_content: "state",
    grid_options: { columns: 12 },
    hold_action: { action: "more-info" },
    styles: mediaStyles(pal, radius, wide, textScale),
  };
  if (b.name) card.name = b.name;
  if (b.icon) card.icon = b.icon;
  if (wide) {
    // while nothing is playing there is a chevron that opens the player's details
    card.sub_button = { bottom: [{ name: "Controls", justify_content: "flex-end", group: [{ visibility: [{ entity: e, condition: "state", state: ["off", "unavailable", "unknown", "idle", "standby"] }], name: "More info", icon: "mdi:chevron-right", show_background: false, state_background: false, fill_width: false }] }] };
    WIDE_BLOCKS.add(card);
  }
  return card;
}

function weatherBlock(entity, rows, pal, radius) {
  return { type: "weather-forecast", entity, forecast_type: "daily", card_mod: { style: weatherBlockCss(rows, pal, radius) } };
}

const ksCameraName = (hass, id) => (/\bShow (.+)$/i.exec(hass?.states?.[id]?.attributes?.friendly_name || "") || [])[1] || "";
const KS_ICONS = {
  calendar: "mdi:calendar",
  cameras: "mdi:cctv",
  timers: "mdi:timer-outline",
  alarms: "mdi:alarm",
  now_playing: "mdi:music",
  music_library: "mdi:music-box-multiple",
  apps: "mdi:apps",
  intercom_video: "mdi:video-outline",
  intercom_audio: "mdi:phone-outgoing",
  custom_url: "mdi:link-variant",
};

// A card set to a Kiosk Satellite view is a button for that view: it has no entity, so no slider or toggle, and a tap anywhere opens the view.
// (A card with an entity keeps the card type its entity decides, see tileFor.)
function viewButton(b, hass, pal, { radius = TILE_RADIUS, rows = 2, block = false, textScale = 1 } = {}) {
  const tap = b.tap_override;
  const viewName = ksCameraName(hass, b.shortcut_view);
  const fallbackName =
    (b.shortcut === "cameras" && viewName) ||
    ((b.shortcut === "intercom_video" || b.shortcut === "intercom_audio") && b.shortcut_target) ||
    KS_SHORTCUTS[b.shortcut] ||
    "";
  return {
    type: "custom:bubble-card",
    card_type: "button",
    button_type: "name",
    card_layout: "large",
    rows,
    name: b.name || fallbackName,
    icon: b.icon || KS_ICONS[b.shortcut] || "mdi:gesture-tap",
    show_name: !!block,
    tap_action: tap,
    button_action: { tap_action: tap },
    hold_action: { action: "none" },
    styles: tileStyles(pal, radius, block, textScale),
  };
}

export function quickTileFor(b, hass, pal = DEFAULT_PALETTE, opts = {}) {
  return b.tap_override ? viewButton(b, hass, pal, opts) : tileFor(b, hass, pal, opts);
}

function tileFor(b, hass, pal = DEFAULT_PALETTE, { radius = TILE_RADIUS, rows = 2, block = false, viewH = 602, textScale = 1, device = "", layout = "", rowVh = BLOCK_ROW, gapVh = BLOCK_GAP } = {}) {
  const e = b.entity;
  const domain = e.split(".")[0];
  const attrs = hass?.states?.[e]?.attributes || {};
  const feat = Number(attrs.supported_features) || 0;
  const more = { action: "more-info" };
  const tile = { type: "custom:bubble-card", entity: e, card_layout: "large", rows, hold_action: more, styles: tileStyles(pal, radius, block, textScale) };
  if (b.name) tile.name = b.name;
  if (b.icon) tile.icon = b.icon;
  const button = (button_type, tap, extra) => ({ ...tile, card_type: "button", button_type, show_name: !!block, show_state: false, tap_action: tap, ...extra });
  const toggle = { action: "toggle" };
  const run = (service) => ({ action: "perform-action", perform_action: service, target: { entity_id: e } });

  if (block && block !== "compact" && domain === "weather") return weatherBlock(e, rows, pal, radius);
  if (block && block !== "compact" && displayOf(b, device, layout) === "graph") return graphBlock(e, b.name, rows, pal, radius, b.icon, viewH, rowVh, gapVh, layout === "energy" ? 6 : 2);
  // a dimmable light: drag to dim, and a tap anywhere on the card (not only the icon) switches it on and off
  if (domain === "light") return isDimmable(e, hass) ? button("slider", toggle, { button_action: { tap_action: toggle } }) : button("switch", toggle);
  if (domain === "fan") return button(attrs.percentage !== undefined || feat & 1 ? "slider" : "switch", toggle);
  if (domain === "cover") return button(feat & 4 ? "slider" : "state", toggle);
  if (domain === "input_number" || domain === "number") return button("slider", more);
  // volume slider; tap plays/pauses, hold opens the full player
  // in the blocks: the full player in a slot of its own (b.media "wide", the default) or play/pause only (b.media "compact", or a narrow block)
  if (block && block !== "compact" && domain === "media_player") return mediaBlock(b, rows, pal, radius, { wide: block !== "narrow" && b.media !== "compact", textScale });
  if (domain === "media_player") return button("slider", run("media_player.media_play_pause"));
  // thermostat (electric blanket, heater ...): drag to set the temperature, tap the card to switch it on and off, tap the icon
  // (or hold) for the full dialog
  if (domain === "climate") return button("slider", more, { button_action: { tap_action: toggle }, styles: tile.styles + climateFillStyle(pal), ...(block ? { show_state: true, show_attribute: true, attribute: "temperature" } : {}) });
  if (domain === "scene") return button("state", run("scene.turn_on"));
  if (domain === "script") return button("state", run("script.turn_on"));
  if (domain === "button") return button("state", run("button.press"));
  if (domain === "input_button") return button("state", run("input_button.press"));
  if (TOGGLE_DOMAINS.includes(domain)) return button("switch", toggle);
  // a sensor shown as its current value: the value large on the tile
  if (domain === "sensor") return button("state", more, { show_state: true, styles: tile.styles + valueTileCss(block, textScale) });
  return button("state", more);
}

// The cards to show: the configured ones that are filled in, at most `count`, each with its view action when it opens a Kiosk Satellite view.
function quickButtons(cfg, count, hass) {
  const list = (cfg.pages.home.quick_buttons || []).map((b) => ({ ...b }));
  // the first button is the lights; it defaults to the navbar light entity
  if (list.length === 0 || (!list[0].entity && !hasShortcut(cfg, list[0]))) {
    const light = cfg.navbar.light_entity;
    if (light) list[0] = { entity: light, name: (list[0] && list[0].name) || "Lights", icon: (list[0] && list[0].icon) || "" };
  }
  return list
    .map((b) => ({ ...b, tap_override: ksShortcutAction(cfg, hass, b) })) // a view card: its button action (an entity set on it is ignored)
    .filter((b) => b.entity || b.tap_override)
    .slice(0, count);
}

function quickButtonList(cfg, count, hass, tileOpts, buttons = quickButtons(cfg, count, hass)) {
  return buttons.map((b, i) => quickTileFor(b, hass, cfg.palette, tileOpts ? tileOpts(i) : undefined));
}

function homePanel(cfg, base, missing, grid) {
  const stack = [grid, buildNavbar(cfg, base)];
  if (missing.length) stack.unshift(missingCard(missing));
  const view = { type: "panel", path: PAGE_META.home.path, title: "Home", cards: [{ type: "vertical-stack", cards: stack }] };
  const bg = backgroundFor(cfg);
  if (bg) view.background = bg;
  return view;
}

/* ---- Echo Show 8: a Nest Hub style grid of four quadrants (2 columns x 2 rows) ---- */
const BLOCK_RADIUS = "3vh";
const BLOCK_GAP = 4.5; // vh
const BLOCK_EDGE = 9; // vh
const BLOCK_ROW = scaleN((81.5 - 7 * BLOCK_GAP) / 8); // vh
const BLOCK_GAP_NAV = 3; // vh, between blocks (and to the navbar) when the navbar is shown
const BLOCK_EDGE_NAV = 6; // vh, above, below and left of the blocks when the navbar is shown
const blockGap = (noNavbar) => (noNavbar ? BLOCK_GAP : BLOCK_GAP_NAV);
const blockEdge = (noNavbar) => (noNavbar ? BLOCK_EDGE / 2 : BLOCK_EDGE_NAV);
const blockRowVh = (noNavbar) => scaleN((100 - 2 * blockEdge(noNavbar) - 7 * blockGap(noNavbar)) / 8);
const blocksCss = (noNavbar = false, rowVh = blockRowVh(noNavbar)) => [
  ":host {",
  `  --row-height: ${rowVh}vh;`,
  `  --row-gap: ${blockGap(noNavbar)}vh;`,
  `  --grid-card-gap: ${blockGap(noNavbar)}vh;`,
  `  --stack-card-gap: ${blockGap(noNavbar)}vh;`,
  `  padding-top: ${blockEdge(noNavbar)}vh !important;`,
  `  padding-left: ${blockEdge(noNavbar)}vh !important;`,
  `  padding-right: ${noNavbar ? blockEdge(true) : blockGap(false) + 0.6}vh !important;`,
  `  padding-bottom: calc(${blockEdge(noNavbar)}vh - 8px) !important;`,
  "}",
  "",
].join("\n");

function homeBlocksView(cfg, base, missing, hass, count) {
  const dev = DEVICES[cfg.device];
  const gapVh = blockGap(!!cfg.navbar.hide); const gap = { style: `:host { --grid-card-gap: ${gapVh}vh; --stack-card-gap: ${gapVh}vh; }\n` };
  const weatherEntity = cfg.pages.home.weather || Object.keys(hass?.states || {}).find((e) => e.startsWith("weather.")) || "";
  const limit = Math.min(count, Math.max(1, dev.maxBlocks - (weatherEntity ? 1 : 0)));
  const asked = quickButtons(cfg, limit, hass);
  const isWeatherCard = (b) => !b.tap_override && (b.entity || "").startsWith("weather.");
  const addWeather = !!weatherEntity && !(cfg.pages.home.quick_buttons || []).some((b) => (b.entity || "").startsWith("weather."));
  const isGraph = (b) => !b.tap_override && displayOf(b, cfg.device, cfg.pages.home.layout) === "graph" && !isWeatherCard(b);
  const isMedia = (b) => !b.tap_override && (b.entity || "").startsWith("media_player.");
  const isWideKind = (b) => isGraph(b) || isMedia(b);
  const wideCards = (addWeather ? 1 : 0) + asked.filter(isWeatherCard).length;
  const others = asked.length - asked.filter(isWeatherCard).length;
  let graphRoom = asked.filter(isWideKind).length;
  while (graphRoom > 0 && wideCards + graphRoom + Math.ceil((others - graphRoom) / 2) > 3) graphRoom--;
  let graphsSeen = 0;
  const buttons = asked.map((b) => (isWideKind(b) && ++graphsSeen > graphRoom ? (isMedia(b) ? { ...b, media: "compact" } : { ...b, display: "value" }) : b));
  const controls = quickButtonList(cfg, limit, hass, undefined, buttons);
  const n = controls.length + (addWeather ? 1 : 0);
  const rows = 4;
  const rowVh = blockRowVh(!!cfg.navbar.hide);
  const tiles = quickButtonList(cfg, limit, hass, () => ({ radius: BLOCK_RADIUS, rows, block: true, viewH: dev.viewH, textScale: dev.textScale, device: cfg.device, layout: cfg.pages.home.layout, rowVh, gapVh }), buttons);
  const narrowTiles = quickButtonList(cfg, limit, hass, () => ({ radius: BLOCK_RADIUS, rows, block: "narrow", viewH: dev.viewH, textScale: dev.textScale, device: cfg.device, layout: cfg.pages.home.layout, rowVh, gapVh }), buttons);
  const narrowOf = new Map(tiles.map((t, i) => [t, narrowTiles[i]]));
  const blocks = addWeather ? [...tiles.slice(0, 1), weatherBlock(weatherEntity, rows, cfg.palette, BLOCK_RADIUS), ...tiles.slice(1)] : tiles;
  const hasWeather = blocks.some((t) => t.type === "weather-forecast");
  const clockCfg = hasWeather ? { ...cfg, pages: { ...cfg.pages, home: { ...cfg.pages.home, weather: "" } } } : cfg;
  const clockCards = homeClockStack(clockCfg, dev, hass, { vh: true });
  clockCards[0].firstLineLayout.fontSize = "19vh";
  const clock = { type: "vertical-stack", cards: clockCards, card_mod: { style: ":host { --stack-card-gap: 8px; }\n" } };
  const pair = (list) => (list.length > 1 ? { type: "grid", columns: 2, square: false, cards: list.map((t) => narrowOf.get(t) || t), card_mod: gap } : list[0]);

  let cells;
  if (n <= 2) {
    cells = [clock, { type: "vertical-stack", cards: blocks, card_mod: gap }];
  } else {
    const isWide = (t) => t.type === "weather-forecast" || t.type === "custom:mini-graph-card" || WIDE_BLOCKS.has(t);
    const wide = [...blocks.filter((t) => t.type === "weather-forecast"), ...blocks.filter((t) => t.type === "custom:mini-graph-card"), ...blocks.filter((t) => WIDE_BLOCKS.has(t))].slice(0, 3);
    if (wide.length) {
      const others = blocks.filter((t) => !isWide(t));
      const quad = [null, null, null]; // top right, bottom left, bottom right
      [1, 0, 2].slice(0, wide.length).forEach((slot, k) => { quad[slot] = wide[k]; });
      const free = [0, 1, 2].filter((slot) => !quad[slot]);
      let at = 0;
      free.forEach((slot, k) => {
        const size = Math.min(2, Math.floor(others.length / free.length) + (k >= free.length - (others.length % free.length) ? 1 : 0));
        quad[slot] = size ? pair(others.slice(at, at + size)) : { type: "custom:mushroom-empty-card" };
        at += size;
      });
      cells = [clock, ...quad];
    } else {
      const plan = { 3: [1, 1, 1], 4: [1, 1, 2], 5: [1, 2, 2] }[n] || [2, 2, 2];
      const quad = [];
      let at = 0;
      for (const k of plan) {
        quad.push(pair(blocks.slice(at, at + k)));
        at += k;
      }
      cells = [clock, ...quad];
    }
  }
  const grid = { type: "grid", columns: 2, square: false, cards: cells, card_mod: { style: homeGridCss(dev.pad, cfg.navbar.hide ? 0 : dev.navGap) + blocksCss(!!cfg.navbar.hide, rowVh) } };
  return homePanel(cfg, base, missing, grid);
}

// Echo Show 8: clock top-left, weather bottom-left, 8 compact tiles (2x4) on the right.
function homeBlocks8View(cfg, base, missing, hass, count) {
  const dev = DEVICES[cfg.device];
  const noNav = !!cfg.navbar.hide;
  const gapVh = blockGap(noNav);
  const rowVh = blockRowVh(noNav);
  const weatherEntity = cfg.pages.home.weather || Object.keys(hass?.states || {}).find((e) => e.startsWith("weather.")) || "";
  const limit = Math.min(count, Math.max(1, dev.maxBlocks - (weatherEntity ? 1 : 0)));
  const buttons = quickButtons(cfg, limit, hass);
  const tiles = quickButtonList(
    cfg,
    limit,
    hass,
    () => ({
      radius: BLOCK_RADIUS,
      rows: 2,
      block: "compact",
      viewH: dev.viewH,
      textScale: dev.textScale,
      device: cfg.device,
      layout: cfg.pages.home.layout,
      rowVh,
      gapVh,
    }),
    buttons
  );
  const hasWeather = !!weatherEntity;
  const clockCfg = hasWeather ? { ...cfg, pages: { ...cfg.pages, home: { ...cfg.pages.home, weather: "" } } } : cfg;
  const clockCards = homeClockStack(clockCfg, dev, hass, { vh: true });
  clockCards[0].firstLineLayout.fontSize = "19vh";
  const clock = { type: "vertical-stack", cards: clockCards, card_mod: { style: ":host { --stack-card-gap: 8px; }\n" } };
  const weather = hasWeather ? weatherBlock(weatherEntity, 4, cfg.palette, BLOCK_RADIUS) : { type: "custom:mushroom-empty-card" };
  const quadMod = {
    style: [
      `:host { --grid-card-gap: ${gapVh}vh; --stack-card-gap: ${gapVh}vh; display: block !important; height: calc(4 * var(--row-height) + 3 * var(--row-gap)) !important; }`,
      "#root { align-content: start !important; align-items: start !important; }",
      "",
    ].join("\n"),
  };
  const quadOf = (list) => (list.length ? { type: "grid", columns: 2, square: false, cards: list, card_mod: quadMod } : { type: "custom:mushroom-empty-card" });
  const cells = [clock, quadOf(tiles.slice(0, 4)), weather, quadOf(tiles.slice(4, 8))];
  const grid = {
    type: "grid",
    columns: 2,
    square: false,
    cards: cells,
    card_mod: { style: homeGridCss(dev.pad, noNav ? 0 : dev.navGap) + blocksCss(noNav, rowVh) },
  };
  return homePanel(cfg, base, missing, grid);
}

// Clock and blocks: the Nest Hub style quadrant layout, on both screens.
function homeControlsView(cfg, base, missing, hass, count) {
  if (cfg.pages.home.layout === "controls8") return homeBlocks8View(cfg, base, missing, hass, count);
  return homeBlocksView(cfg, base, missing, hass, count);
}

function homeView(cfg, base, missing, hass) {
  if (CARD_COUNTS[cfg.pages.home.layout]) return homeControlsView(cfg, base, missing, hass, CARD_COUNTS[cfg.pages.home.layout]);
  const dev = DEVICES[cfg.device];
  const clockStack = homeClockStack(cfg, dev, hass);
  const firstGrid = [{ type: "vertical-stack", cards: clockStack }];
  if (missing.length) firstGrid.unshift(missingCard(missing));

  const view = {
    type: "sections",
    path: PAGE_META.home.path,
    title: "Home",
    max_columns: 1,
    dense_section_placement: true,
    top_margin: false,
    cards: [],
    badges: [],
    sections: [
      { type: "grid", cards: firstGrid },
      { type: "grid", cards: [buildNavbar(cfg, base)] },
    ],
  };
  const bg = backgroundFor(cfg);
  if (bg) view.background = bg;
  return view;
}

function missingCard(missing) {
  const seen = new Set();
  const lines = missing.filter((m) => !seen.has(m.name) && seen.add(m.name)).map((m) => {
    const wrong = m.wrong && typeof customElements !== "undefined" && customElements.get(m.element) ? ` (${m.wrong})` : "";
    return `- [${m.name}](${marketplaceLink(m.repo)})${wrong}`;
  });
  return {
    type: "markdown",
    content:
      "**The Stock Pot's Echo Dashboard is missing required cards.** Open each one in your Marketplace (HACS), download it, then reload:\n\n" +
      lines.join("\n"),
  };
}

function babyView(cfg, base) {
  return {
    type: "panel",
    path: PAGE_META.baby.path,
    title: "Baby-Monitor",
    cards: [
      {
        type: "vertical-stack",
        cards: [
          {
            type: "custom:advanced-camera-card",
            card_mod: { style: ":host { margin-bottom: -8px; }\n" }, // cancels the 8px stack gap, which would otherwise make the page scroll
            cameras: [{ camera_entity: cfg.pages.baby.camera, live_provider: "auto", dimensions: { layout: { fit: "cover", zoom: 1 } } }],
            profiles: ["casting"],
            view: { default: "live" },
            live: {
              preload: true,
              draggable: true,
              zoomable: true,
              lazy_load: false,
              auto_play: ["visible", "selected"],
              auto_unmute: ["selected", "visible"],
              transition_effect: "none",
              show_image_during_load: false,
              auto_pause: ["hidden"],
            },
            status_bar: { style: "none" },
            dimensions: { aspect_ratio_mode: "static", aspect_ratio: DEVICES[cfg.device].aspect }, // match the screen, so the video fills it
            menu: {
              buttons: {
                mute: { alignment: "opposing", permanent: true },
                recordings: { enabled: false },
                image: { enabled: false },
                expand: { enabled: false },
                play: { enabled: false },
                ptz_home: { enabled: false },
                ptz_controls: { enabled: false },
                screenshot: { enabled: false },
                iris: { enabled: false, permanent: false, priority: 0 },
                cameras: { priority: 0, permanent: false, enabled: false },
                substreams: { priority: 0 },
                camera_ui: { priority: 0 },
              },
              style: "hidden",
              position: "bottom",
              alignment: "left",
            },
          },
          buildNavbar(cfg, base, { autoPadding: false }),
        ],
      },
    ],
  };
}

// the widest screen that counts as an Echo (the Show 8 is 962px wide); wider windows, such as a desktop, keep the header
const KIOSK_MEDIAQUERY = "(max-width: 1000px)";
const camerasGrid = (cfg) => cfg.device === "echo_show_8" && cfg.pages.cameras.layout === "grid";

function camerasView(cfg, base) {
  const off = { enabled: false };
  const grid = camerasGrid(cfg);
  return {
    type: "panel",
    path: PAGE_META.cameras.path,
    title: "Cameras",
    cards: [
      {
        type: "vertical-stack",
        cards: [
          {
            type: "custom:advanced-camera-card",
            card_mod: { style: ":host { margin-bottom: -8px; }\n" }, // cancels the 8px stack gap, which would otherwise make the page scroll
            cameras: cfg.pages.cameras.cameras
              .filter((c) => c.entity)
              .map((c) => ({ camera_entity: c.entity, ...(c.title ? { title: c.title } : {}), dimensions: { layout: { fit: "cover" } } })),
            view: { default: "live" },
            dimensions: { aspect_ratio_mode: "static", aspect_ratio: DEVICES[cfg.device].aspect },
            menu: {
              style: "overlay",
              buttons: {
                iris: off,
                cameras: { enabled: !grid },
                substreams: off,
                live: off,
                clips: off,
                snapshots: off,
                folders: off,
                download: off,
                camera_ui: off,
                fullscreen: off,
                timeline: off,
                media_player: off,
                display_mode: off,
              },
            },
            status_bar: {
              items: { resolution: off, technology: off, engine: off, title: { priority: 19 } },
              style: "none",
            },
            live: {
              zoomable: true,
              auto_play: ["visible", "selected"],
              auto_mute: ["hidden"],
              auto_unmute: ["visible"],
              transition_effect: "slide",
              ...(grid ? { display: { mode: "grid", grid_columns: 2 } } : {}),
            },
            media_viewer: { auto_play: [] },
          },
          buildNavbar(cfg, base, { autoPadding: false }),
        ],
      },
    ],
  };
}

/* ---- Climate: a pop-up opened from the navbar ---- */

const CLIMATE_HASH = "#climate";
const CLIMATE_MODES = ["heat_cool", "heat", "cool", "fan_only", "off"];

function climatePopup(cfg, hass) {
  const small = DEVICES[cfg.device].viewH < 602; // short screen (Echo Show 5)
  return small ? climatePopupSmall(cfg, hass) : climatePopupLarge(cfg, hass);
}

// Echo Show 8: Home Assistant's own thermostat card (temperature dial, fan dropdown and mode buttons) in a Bubble Card pop-up.
function climatePopupLarge(cfg, hass) {
  const entity = cfg.pages.climate.entity;
  const attrs = hass?.states?.[entity]?.attributes || {};
  const modes = CLIMATE_MODES.filter((m) => !attrs.hvac_modes || attrs.hvac_modes.includes(m));
  const features = [];
  features.push({ type: "climate-fan-modes", style: "dropdown", ...(attrs.fan_modes ? { fan_modes: attrs.fan_modes } : {}) });
  features.push({ type: "climate-hvac-modes", style: "icons", hvac_modes: modes });
  const thermostat = { type: "thermostat", entity, features, name: { type: "device" }, card_mod: {
      style: {
        ".": "ha-card p.title, ha-card > ha-icon-button { display: none !important; } /* no title or menu: the pop-up header already names it */\nha-card { --ha-card-border-width: 0px; }\nha-card div.container { max-width: 300px !important; margin: 0 auto !important; } /* smaller dial so the pop-up fits the screen */\n",
        // the card hides the +/- buttons when the dial is small; keep them
        "ha-state-control-climate-temperature$": ".buttons { display: flex !important; }\n",
      },
    } };
  return { type: "custom:bubble-card", card_type: "pop-up", hash: CLIMATE_HASH, entity, name: attrs.friendly_name || "Climate", icon: "mdi:fan", close_by_clicking_outside: true, bg_opacity: 92, bg_blur: 16, width_desktop: "400px", margin_top_desktop: "3vh", cards: [thermostat] };
}

// Echo Show 5 (short screen): a Bubble Card climate card with the mode and fan dropdowns inside it.
function climatePopupSmall(cfg, hass) {
  const entity = cfg.pages.climate.entity;
  const attrs = hass?.states?.[entity]?.attributes || {};
  const select = (name, attribute) => ({ sub_button_type: "select", show_arrow: true, hide_when_parent_unavailable: true, show_background: true, show_icon: false, show_name: false, ...(attribute === "fan_modes" ? { show_state: false, show_attribute: true, attribute: "fan_mode" } : { show_state: true }), name, select_attribute: attribute });
  const group = [select("Mode", "hvac_modes"), ...(attrs.fan_modes ? [select("Fan", "fan_modes")] : [])];
  const climate = {
    type: "custom:bubble-card",
    card_type: "climate",
    entity,
    main_buttons_position: "bottom",
    main_buttons_full_width: true,
    sub_button: { bottom: group.map((b) => ({ name: b.name, buttons_layout: "inline", fill_width: true, group: [b] })) },
    grid_options: { rows: 4, columns: 12 },
    styles: [
      ".bubble-climate-container, .bubble-climate { height: 226px !important; }",
      ".bubble-buttons-container { height: 54px !important; }",
      ".bubble-climate-minus-button, .bubble-climate-plus-button, .bubble-temperature-display { height: 54px !important; }",
      ".bubble-buttons-container { top: 62px !important; bottom: auto !important; }",
      ".bubble-sub-button-bottom-container { top: 126px !important; bottom: auto !important; height: auto !important; }",
      ".bubble-sub-button-alignment-lane { flex-direction: column !important; align-items: stretch !important; gap: 8px !important; }",
      ".bubble-sub-button-group { width: 100% !important; }",
      "",
    ].join("\n"),
  };
  return { type: "custom:bubble-card", card_type: "pop-up", hash: CLIMATE_HASH, entity, name: attrs.friendly_name || "Climate", icon: "mdi:fan", close_by_clicking_outside: true, bg_opacity: 92, bg_blur: 16, width_desktop: "600px", margin_top_desktop: "3vh", cards: [climate] };
}

// Puts the pop-up next to the navbar card, wherever that is in the view.
function attachClimatePopup(node, popup) {
  if (Array.isArray(node)) {
    const i = node.findIndex((c) => c && c.type === "custom:navbar-card");
    if (i >= 0) {
      node[i] = { type: "vertical-stack", cards: [node[i], popup], card_mod: { style: ":host { --stack-card-gap: 0px; display: block; height: 0; }\n" } };
      return true;
    }
    return node.some((n) => attachClimatePopup(n, popup));
  }
  if (node && typeof node === "object") return Object.values(node).some((v) => attachClimatePopup(v, popup));
  return false;
}

/* ---- Weather ---- */

const CONDITION_LENGTHS = { "clear-night": 12, cloudy: 6, exceptional: 11, fog: 3, hail: 4, lightning: 9, "lightning-rainy": 16, partlycloudy: 13, pouring: 7, rainy: 5, snowy: 5, "snowy-rainy": 12, sunny: 5, windy: 5, "windy-variant": 13 };
const conditionFontRule = (entity, room) => {
  if (!entity) return "";
  const k = Math.round(room / 0.55); // vh x characters: a character is about 0.55 of the font size wide
  const table = "{" + Object.entries(CONDITION_LENGTHS).map(([c, n]) => `'${c}': ${n}`).join(", ") + "}";
  return `{% set n = ${table}.get(states('${entity}'), 10) %}\nha-card div.info div.state { font-size: {{ [13.5, ${k} / n] | min | round(2) }}vh !important; }`;
};
const weatherCss = (days, pal = DEFAULT_PALETTE, { entity = "", room = 0 } = {}) => [
  "ha-card {",
  "  background: transparent !important;",
  "  box-shadow: none !important;",
  "  border: none !important;",
  "  height: calc(100vh - 8px) !important;",
  "  box-sizing: border-box !important;",
  "  padding: 7vh 5vw !important; /* the navbar card already reserves its own space on the right */",
  "  display: flex !important;",
  "  flex-direction: column !important;",
  "  justify-content: space-between !important;",
  "}",
  "ha-card div.content { display: block !important; padding: 0 !important; box-sizing: border-box !important; }",
  "ha-card div.icon-image { display: none !important; }",
  "ha-card div.info { display: flex !important; justify-content: space-between !important; align-items: flex-start !important; overflow: visible !important; width: 100% !important; box-sizing: border-box !important; padding: 0 1vw !important; }",
  "ha-card div.info div.state { font-size: 13.5vh !important; line-height: 1.1 !important; }",
  "ha-card div.info div.name { display: block !important; font-size: 4.5vh !important; opacity: 0.8; }",
  "ha-card div.temp-attribute { text-align: left !important; padding: 0 !important; }",
  "ha-card div.temp-attribute .temp { font-size: 22vh !important; line-height: 1 !important; padding-bottom: 0 !important; }",
  "ha-card div.temp-attribute .temp span { font-size: 6vh !important; margin-left: 0.5vh !important; vertical-align: top !important; line-height: 1.6 !important; }",
  `ha-card div.temp-attribute .attribute { font-size: 4.5vh !important; color: ${pal.text} !important; opacity: 0.75; }`,
  "ha-card div.forecast { justify-content: space-between !important; padding: 0 1vw !important; align-items: flex-end !important; }",
  "ha-card div.forecast-item { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: flex-end !important; gap: 0.5vh !important; width: auto !important; }",
  "ha-card div.forecast-item div.temp { order: 1; font-size: 7vh !important; line-height: 1.1 !important; }",
  `ha-card div.forecast-item div.templow { order: 2; font-size: 5vh !important; opacity: 0.75; line-height: 1.1 !important; color: ${pal.text} !important; }`,
  "ha-card div.forecast-item div.forecast-image-icon { order: 3; }",
  "ha-card div.forecast-item div.forecast-image-icon svg { width: 9vh !important; height: 9vh !important; }",
  "ha-card div.forecast-item div.forecast-item-label { order: 4; font-size: 4.5vh !important; line-height: 1.1 !important; }",
  `ha-card div.forecast-item:nth-child(n+${days + 1}) { display: none !important; } /* fewer days on a smaller screen */`,
  ...(room ? [conditionFontRule(entity, room)] : []),
  "",
].join("\n");

const WEATHER_NAVBAR_PAD = 0.7;
const weatherPad = (cfg, dev) => (dev.pad || 1) * (cfg.navbar.hide ? 1 : WEATHER_NAVBAR_PAD);

function weatherRoom(cfg, dev) {
  const [w, h] = String(dev.aspect).split(":").map(Number);
  const side = 2 * 5 * weatherPad(cfg, dev) + (cfg.navbar.hide ? 0 : dev.navGap || 0); // vw
  return Math.max(40, Math.round(100 * (w / h) * (1 - side / 100) - 72));
}

function weatherView(cfg, base) {
  const dev = DEVICES[cfg.device];
  const w = cfg.pages.weather;
  const entity = w.entity || cfg.pages.home.weather;

  const card = {
    type: "weather-forecast",
    entity,
    forecast_type: w.forecast === "hourly" ? "hourly" : "daily",
    card_mod: { style: weatherCss(dev.forecastDays, cfg.palette, { entity, room: weatherRoom(cfg, dev) }) },
  };

  const view = {
    type: "panel",
    path: PAGE_META.weather.path,
    title: "Weather",
    cards: [{ type: "vertical-stack", cards: [card, buildNavbar(cfg, base)] }],
  };
  const bg = backgroundFor(cfg);
  if (bg) view.background = bg;
  return view;
}

/* ---- Calendar, Timer, Shopping list, Energy ---- */

const FULLSCREEN_CARD_CSS = [
  "ha-card {",
  "  background: transparent !important;",
  "  box-shadow: none !important;",
  "  border: none !important;",
  "  height: calc(100vh - 8px) !important;",
  "  box-sizing: border-box !important;",
  "  padding: 2vh 2vw !important; /* the navbar card already reserves its own space on the right */",
  "}",
].join("\n");

function fullScreenView(cfg, base, { path, title, card }) {
  const view = {
    type: "panel",
    path,
    title,
    cards: [{ type: "vertical-stack", cards: [card, buildNavbar(cfg, base)] }],
  };
  const bg = backgroundFor(cfg);
  if (bg) view.background = bg;
  return view;
}

function calendarView(cfg, base) {
  const c = cfg.pages.calendar;
  const entities = c.entities
    .map((e) => (typeof e === "string" ? { entity: e } : e))
    .filter((e) => e.entity)
    .map((e) => (e.label ? { entity: e.entity, label: e.label } : { entity: e.entity }));
  const card = {
    type: "custom:calendar-card-pro",
    config_version: 5,
    days_to_show: c.days || 14,
    filter_duplicates: true,
    show_empty_today: true,
    show_countdown: "once_per_day",
    show_progress_bar: true,
    show_location: false,
    show_end_time: false,
    scroll_long_titles: true,
    event_gap: "4px",
    background_color: "transparent",
    accent_color: cfg.palette.accent,
    today_indicator_color: cfg.palette.accent,
    progress_bar_color: cfg.palette.accent,
    now_color: cfg.palette.accent,
    event_font_size: "5vh",
    time_font_size: "3.6vh",
    weekday_font_size: "3.6vh",
    day_font_size: "8vh",
    month_font_size: "3.4vh",
    location_font_size: "3.2vh",
    description_font_size: "3.2vh",
    day_spacing: "3vh",
    event_spacing: "1.2vh",
    vertical_line_width: "3px",
    tap_action: { action: "expand" },
    event_hold_action: { action: "details" },
    entities,
    list: { compact_events_to_show: 4 },
    card_mod: {
      style: [
        "ha-card {",
        "  background: transparent !important;",
        "  box-shadow: none !important;",
        "  border: none !important;",
        "  height: calc(100vh - 8px) !important;",
        "  box-sizing: border-box !important;",
        "  overflow: hidden !important; /* nothing scrolls */",
        "  padding: 6vh 1.5vw 6vh 3vw !important;",
        "  justify-content: center !important;",
        "}",
        "ha-card div.content-container { display: flex !important; flex-flow: column wrap !important; align-content: flex-start !important; justify-content: center !important; height: 100% !important; overflow: hidden !important; }",
        "ha-card div.content-container table.day-table { width: 100% !important; flex: none !important; }",
        "",
      ].join("\n"),
    },
  };
  return fullScreenView(cfg, base, { path: PAGE_META.calendar.path, title: "Calendar", card });
}

const shoppingCss = (pal = DEFAULT_PALETTE, dev = {}) => {
  const panel = panelBg(pal);
  const side = +((2 * (dev.pad || 1)) + (dev.navGap || 0)).toFixed(2);
  return [
    "",
    `ha-card { justify-content: flex-start; padding-top: 6vh !important; padding-left: ${side}vw !important; }`,
    "ha-card .header { display: none !important; /* no \"Active\" heading */ }",
    "ha-card .addRow { margin-bottom: 2vh !important; padding: 0 !important; }",
    `ha-card ha-input::part(wa-base) { background: ${panel} !important; border: none !important; border-radius: 4vh !important; min-height: 11vh !important; padding: 0 3vh !important; }`,
    "ha-card ha-input::part(wa-base)::after { display: none !important; }",
    `ha-card ha-input::part(wa-base):focus-within { outline: none !important; box-shadow: 0 0 0 0.4vh ${pal.accent} !important; }`,
    `ha-card ha-input::part(wa-input) { font-size: 4.5vh !important; color: ${pal.text} !important; }`,
    `ha-card .addButton { --mdc-icon-button-size: 8vh; --mdc-icon-size: 5vh; color: ${pal.accent} !important; }`,
    `ha-card ha-check-list-item { background: ${panel} !important; border-radius: 3vh !important; margin: 0 0 1.2vh !important; font-size: 4.5vh !important; min-height: 9vh !important; }`,
    "",
  ].join("\n");
};

function shoppingView(cfg, base) {
  const card = {
    type: "todo-list",
    entity: cfg.pages.shopping.entity,
    hide_completed: cfg.pages.shopping.hide_completed !== false,
    card_mod: {
      style:
        FULLSCREEN_CARD_CSS +
        `\nha-card { --primary-color: ${cfg.palette.accent}; --mdc-theme-primary: ${cfg.palette.accent}; }\n` +
        shoppingCss(cfg.palette, cfg.navbar.hide ? { ...DEVICES[cfg.device], navGap: 0, pad: (DEVICES[cfg.device].pad || 1) * 0.5 } : DEVICES[cfg.device]),
    },
  };
  return fullScreenView(cfg, base, { path: PAGE_META.shopping.path, title: "Shopping", card });
}

// Echo Show 8 Energy page: 1 full-screen card, 2 tall side-by-side cards, or 4 quadrant cards (all graph-capable).
function energyView(cfg, base, missing, hass) {
  const dev = DEVICES[cfg.device];
  const noNav = !!cfg.navbar.hide;
  const gapVh = blockGap(noNav);
  const rowVh = blockRowVh(noNav);
  const layoutKey = ENERGY_COUNTS[cfg.pages.energy.layout] ? cfg.pages.energy.layout : "4";
  const count = ENERGY_COUNTS[layoutKey];
  const rows = count === 4 ? 4 : 8;
  const columns = count === 1 ? 1 : 2;
  const rawList = (cfg.pages.energy.quick_buttons || []).slice(0, count).map((b) => ({ ...b, tap_override: ksShortcutAction(cfg, hass, b) }));
  const cards = Array.from({ length: count }, (_, i) => {
    const b = rawList[i];
    if (!b || (!b.entity && !b.tap_override)) return { type: "custom:mushroom-empty-card" };
    return quickTileFor(b, hass, cfg.palette, {
      radius: BLOCK_RADIUS,
      rows,
      block: true,
      viewH: dev.viewH,
      textScale: dev.textScale,
      device: cfg.device,
      layout: "energy",
      rowVh,
      gapVh,
    });
  });
  const grid = {
    type: "grid",
    columns,
    square: false,
    cards,
    card_mod: { style: homeGridCss(dev.pad, noNav ? 0 : dev.navGap) + blocksCss(noNav, rowVh) },
  };
  const stack = [grid, buildNavbar(cfg, base)];
  if (missing.length) stack.unshift(missingCard(missing));
  const view = { type: "panel", path: PAGE_META.energy.path, title: PAGE_META.energy.label, cards: [{ type: "vertical-stack", cards: stack }] };
  const bg = backgroundFor(cfg);
  if (bg) view.background = bg;
  return view;
}

const TIMER_CARD_CSS_TEMPLATE = [
  "ha-card {",
  "  background: transparent !important;",
  "  box-shadow: none !important;",
  "  border: none !important;",
  "  height: calc(100vh - 8px) !important;",
  "  box-sizing: border-box !important;",
  "  display: flex !important;",
  "  align-items: center !important;",
  "  padding: 6vh 6vw !important;",
  "}",
  "ha-card div.grid { width: 100% !important; }",
  "ha-card div.card { background: transparent !important; border: none !important; box-shadow: none !important; padding: 0 !important; }",
  "ha-card .active-head { flex-direction: column !important; align-items: stretch !important; gap: 2vh !important; height: auto !important; padding: 0 !important; }",
  "ha-card .active-head h4 { display: none !important; }",
  "ha-card .header-actions { display: grid !important; grid-template-columns: repeat(5, 1fr) !important; gap: 1.5vh !important; width: 100% !important; }",
  "ha-card .header-actions .btn { font-size: 4vh !important; font-weight: 600 !important; height: 9vh !important; min-height: 9vh !important; padding: 0 !important; border-radius: 3vh !important; justify-content: center !important; }",
  "ha-card ul.list { margin-top: 3vh !important; }",
  "ha-card .nt-h .row { flex-direction: column !important; align-items: stretch !important; gap: 4vh !important; height: auto !important; }",
  "ha-card .nt-h .row > div:last-child { display: grid !important; grid-template-columns: repeat(2, 1fr) !important; gap: 2vh !important; width: 50% !important; margin: 0 auto !important; }",
  "ha-card .nt-h .btn { font-size: 6vh !important; font-weight: 600 !important; height: 14vh !important; min-height: 14vh !important; padding: 0 !important; border-radius: 4.5vh !important; justify-content: center !important; }",
  "ha-card .nt-h .btn.btn-ghost { grid-column: span 2 !important; }",
  "ha-card .nt-h .btn.btn-preset, ha-card .header-actions .btn.btn-preset { background: {{accent}} !important; color: {{ink}} !important; border: none !important; }",
  "ha-card .nt-h .btn.btn-ghost, ha-card .header-actions .btn.btn-ghost { background: {{accent2}} !important; color: {{ink}} !important; border: none !important; }",
  "ha-card .nt-h .card-content { display: none !important; }",
  "ha-card li.item.bar .row { align-items: center !important; gap: 2.5vh !important; min-height: 16vh !important; }",
  "ha-card li.item.bar .icon-wrap { display: none !important; }",
  "ha-card li.item.bar .title { font-size: 6vh !important; font-weight: 500 !important; line-height: 1.2 !important; height: auto !important; overflow: visible !important; }",
  "ha-card li.item.bar .status { font-size: 7vh !important; font-weight: 600 !important; line-height: 1.2 !important; height: auto !important; color: var(--primary-text-color) !important; opacity: 1 !important; }",
  "ha-card li.item.bar .top { align-items: baseline !important; height: auto !important; }",
  "ha-card li.item.bar .track { height: 2.4vh !important; border-radius: 1.2vh !important; margin-top: 1.5vh !important; background: {{track}} !important; }",
  "ha-card li.item.bar .fill { height: 100% !important; border-radius: 1.2vh !important; background: {{accent}} !important; }",
  "ha-card li.item.bar .actions { gap: 1.5vh !important; }",
  "ha-card li.item.bar .action-btn { width: 11vh !important; height: 11vh !important; }",
  "ha-card li.item.bar .action-btn ha-icon { --mdc-icon-size: 7vh; width: 7vh; height: 7vh; }",
  "ha-card li.card.item.bar { background: transparent !important; border: none !important; box-shadow: none !important; padding: 0 !important; }",
  "ha-card li.item.bar .row { height: auto !important; min-height: 16vh !important; align-items: center !important; }",
  "ha-card li.item.bar .info { height: auto !important; display: flex !important; flex-direction: column !important; gap: 0.5vh !important; flex: 1 !important; }",
  "ha-card li.item.bar .status.up { font-size: 5vh !important; font-weight: 600 !important; opacity: 1 !important; }",
  "ha-card li.item.bar .chips { display: flex !important; gap: 1.5vh !important; }",
  "ha-card li.item.bar .chip { font-size: 4.2vh !important; min-height: 11vh !important; padding: 0 3.5vh !important; border-radius: 5.5vh !important; background: rgba(0, 0, 0, 0.3) !important; }",
  "ha-card .card.expanded .picker { display: grid !important; grid-template-columns: 1fr 1fr !important; column-gap: 4vw !important; row-gap: 3vh !important; align-items: center !important; margin-top: 3vh !important; }",
  "ha-card .card.expanded .picker .duration-entry { grid-column: 1 !important; grid-row: 1 / span 2 !important; }",
  "ha-card .card.expanded .picker input.text-input { grid-column: 2 !important; grid-row: 1 !important; align-self: end !important; width: 100% !important; box-sizing: border-box !important; font-size: 4vh !important; height: 11vh !important; }",
  "ha-card .card.expanded .picker .picker-actions { grid-column: 2 !important; grid-row: 2 !important; align-self: start !important; display: flex !important; gap: 2vh !important; }",
  "ha-card .card.expanded .picker .picker-actions .btn { flex: 1 !important; height: 14vh !important; min-height: 14vh !important; font-size: 4.5vh !important; border-radius: 4vh !important; }",
  "ha-card .card.expanded .picker .buttons-grid .btn { height: 11vh !important; min-height: 11vh !important; font-size: 4vh !important; }",
  "ha-card .card.expanded .picker .display { font-size: 8vh !important; }",
  "ha-card .card-show .active-picker { display: grid !important; grid-template-columns: 1fr 1fr !important; column-gap: 4vw !important; row-gap: 3vh !important; align-items: center !important; margin-top: 2vh !important; }",
  "ha-card .card-show .active-picker .duration-entry { grid-column: 1 !important; grid-row: 1 / span 2 !important; }",
  "ha-card .card-show .active-picker input.text-input { grid-column: 2 !important; grid-row: 1 !important; align-self: end !important; width: 100% !important; box-sizing: border-box !important; font-size: 4vh !important; height: 11vh !important; }",
  "ha-card .card-show .active-picker .picker-actions { grid-column: 2 !important; grid-row: 2 !important; align-self: start !important; display: flex !important; gap: 2vh !important; margin: 0 !important; }",
  "ha-card .card-show .active-picker .picker-actions .btn { flex: 1 !important; height: 14vh !important; min-height: 14vh !important; font-size: 4.5vh !important; border-radius: 4vh !important; }",
  "ha-card .card-show .active-picker .buttons-grid .btn { height: 11vh !important; min-height: 11vh !important; font-size: 4vh !important; }",
  "ha-card .card-show .active-picker .display { font-size: 8vh !important; }",
  "ha-card .card.expanded .picker .btn, ha-card .card-show .active-picker .btn { background: {{accent}} !important; color: {{ink}} !important; border: none !important; }",
  "ha-card .card.expanded .picker .btn.btn-ghost, ha-card .card-show .active-picker .btn.btn-ghost { background: {{accent2}} !important; }",
  "ha-card .card.expanded .picker input.text-input, ha-card .card-show .active-picker input.text-input { background: {{track}} !important; color: {{text}} !important; border: none !important; }",
  "",
].join("\n");

const timerCss = (pal) => TIMER_CARD_CSS_TEMPLATE.replace(/\{\{(\w+)\}\}/g, (m, k) => pal[k] || DEFAULT_PALETTE[k]);

function timerView(cfg, base, pal) {
  const t = cfg.pages.timer;
  const card = {
    type: "custom:simple-timer-card",
    auto_discover_google: t.auto_discover_google !== false,
    auto_voice_pe: t.auto_voice_pe !== false,
    layout: "horizontal",
    style: "bar_horizontal",
    timer_presets: t.presets && t.presets.length ? t.presets : [1, 5, 10, 15],
    card_mod: { style: timerCss(pal) },
  };
  if (t.entity) card.entities = [t.entity];
  return fullScreenView(cfg, base, { path: PAGE_META.timer.path, title: "Timer", card });
}

function setupView() {
  return {
    type: "panel",
    path: "setup",
    title: "Setup",
    subview: true,
    icon: "mdi:cog",
    cards: [{ type: "custom:bedside-clock-setup-card" }],
  };
}

/* ------------------------------------------------------------------ */
/* Strategy                                                             */
/* ------------------------------------------------------------------ */

// Some cards (e.g. Advanced Camera Card) define their element lazily, after the dashboard is generated.
async function settleMissing(cfg, timeoutMs = 4000) {
  const missing = missingDependencies(cfg);
  if (!missing.length) return missing;
  const timeout = new Promise((r) => setTimeout(r, timeoutMs));
  await Promise.all(missing.map((d) => Promise.race([customElements.whenDefined(d.element), timeout])));
  return missingDependencies(cfg);
}

// Scales the vh/vw values of the top-level `padding:` declarations in every page's card_mod CSS (not the Home/Energy
// tile layouts, which size themselves, and not nested rules such as buttons or list rows).
function scalePagePadding(node, pad, gap = 0) {
  if (Array.isArray(node)) return node.forEach((n) => scalePagePadding(n, pad, gap));
  if (!node || typeof node !== "object") return;
  for (const [k, v] of Object.entries(node)) {
    if (k === "style" && typeof v === "string") {
      node[k] = v.replace(/(^|\n)(\s*padding:)([^;\n]*)/g, (m, nl, head, vals) => {
        const imp = (vals.match(/\s*!important\s*$/) || [""])[0];
        const t = vals.replace(/\s*!important\s*$/, "").trim().split(/\s+/);
        const [top, right = top, bottom = top, left = right] = t;
        const sc = (x) => x.replace(/^(\d*\.?\d+)(vh|vw)$/, (y, n, u) => scaleN(parseFloat(n) * pad) + u);
        const r = sc(right);
        const rg = !gap ? r : /^\d*\.?\d+vw$/.test(r) ? scaleN(parseFloat(r) + gap) + "vw" : r === "0" ? gap + "vw" : `calc(${r} + ${gap}vw)`;
        return nl + head + " " + [sc(top), rg, sc(bottom), sc(left)].join(" ") + imp;
      });
    } else scalePagePadding(v, pad, gap);
  }
}

// Removes every navbar card (and the sections that held only that) from a view.
function stripNavbar(node) {
  if (Array.isArray(node)) {
    return node.filter((c) => !(c && c.type === "custom:navbar-card")).map(stripNavbar);
  }
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) out[k] = stripNavbar(v);
    if (Array.isArray(out.sections)) out.sections = out.sections.filter((x) => !(x && x.type === "grid" && Array.isArray(x.cards) && x.cards.length === 0));
    return out;
  }
  return node;
}

export function generateDashboard(rawConfig, hass, missingOverride, palette) {
  const cfg = normaliseConfig(rawConfig);
  const result = { title: "The Stock Pot's Echo Dashboard", views: [] };

  if (!cfg.configured) {
    result.views.push({ ...setupView(), subview: false, title: "Echo Dashboard setup" });
    return result;
  }

  cfg.palette = applyPaletteOverride(palette || palettePreset(cfg), cfg.palette_override);
  if (cfg.kiosk_satellite.enabled && ksRef(cfg.kiosk_satellite)) {
    const found = kioskEntities(hass, ksRef(cfg.kiosk_satellite));
    if (ksChosen(cfg, "calendar")) cfg.pages.calendar.ks_entity = ksPick(hass, cfg.pages.calendar.ks_entity, found.calendar);
    if (ksChosen(cfg, "cameras")) cfg.pages.cameras.ks_entity = ksPick(hass, cfg.pages.cameras.ks_entity, found.buttons.find((b) => /camera/.test(b)) || found.buttons[0] || "");
  }
  cfg._navShortcuts = cfg.kiosk_satellite.enabled && !cfg.navbar.hide
    ? (cfg.navbar.shortcuts || [])
        .map((sc) => {
          const tap_action = ksShortcutAction(cfg, hass, {
            shortcut: sc.view,
            shortcut_view: sc.shortcut_view,
            shortcut_target: sc.shortcut_target,
            shortcut_url: sc.shortcut_url,
          });
          if (!tap_action) return null;
          const fallbackLabel =
            (sc.view === "cameras" && ksCameraName(hass, sc.shortcut_view)) ||
            ((sc.view === "intercom_video" || sc.view === "intercom_audio") && sc.shortcut_target) ||
            KS_SHORTCUTS[sc.view] ||
            "";
          return { tap_action, icon: sc.icon || KS_ICONS[sc.view] || "mdi:gesture-tap", label: sc.name || fallbackLabel };
        })
        .filter(Boolean)
    : [];
  const base = dashboardBase(cfg);
  const missing = missingOverride || missingDependencies(cfg);
  const p = cfg.pages;

  if (p.home.enabled) {
    (p.home.screens || [{ layout: p.home.layout, quick_buttons: p.home.quick_buttons }]).forEach((s, i) => {
      const screenCfg = { ...cfg, pages: { ...cfg.pages, home: { ...p.home, layout: s.layout, quick_buttons: s.quick_buttons } } };
      const view = homeView(screenCfg, base, missing, hass);
      if (i > 0) { view.path = `${PAGE_META.home.path}-${i + 1}`; view.title = `Home ${i + 1}`; }
      result.views.push(view);
    });
  }
  if (p.baby.enabled && p.baby.camera) result.views.push(babyView(cfg, base));
  if (p.cameras.enabled && !ksChosen(cfg, "cameras") && p.cameras.cameras.some((c) => c.entity)) result.views.push(camerasView(cfg, base));
  if (p.weather.enabled && (p.weather.entity || p.home.weather)) result.views.push(weatherView(cfg, base, hass));
  if (p.calendar.enabled && !ksChosen(cfg, "calendar") && p.calendar.entities.some((e) => (typeof e === "string" ? e : e.entity))) result.views.push(calendarView(cfg, base));
  if (p.timer.enabled && !ksChosen(cfg, "timer")) result.views.push(timerView(cfg, base, cfg.palette));
  if (p.shopping.enabled && p.shopping.entity) result.views.push(shoppingView(cfg, base));
  if (p.energy.enabled && cfg.device === "echo_show_8") result.views.push(energyView(cfg, base, missing, hass));

  const viewRank = (v) => {
    const extra = /^home-(\d+)$/.exec(v.path);
    return pageOrder(cfg).findIndex((k) => PAGE_META[k].path === (extra ? PAGE_META.home.path : v.path)) + (extra ? parseInt(extra[1], 10) / 100 : 0);
  };
  result.views.sort((a, b) => viewRank(a) - viewRank(b));
  result.views.push(setupView());

  const noNavbar = !!cfg.navbar.hide;
  if (p.climate.enabled && p.climate.entity && !noNavbar) {
    for (const v of result.views) if (v.path !== "setup") attachClimatePopup(v, climatePopup(cfg, hass));
  }
  if (noNavbar) {
    result.views = result.views.map(stripNavbar);
    result.swipe_nav = { enable: true, animate: "swipe", animate_duration: 200, wrap: true, skip_tabs: "" };
  }

  const pad = (DEVICES[cfg.device].pad || 1) * (noNavbar ? 0.5 : 1);
  const gap = noNavbar ? 0 : DEVICES[cfg.device].navGap || 0;
  const full = weatherPad(cfg, DEVICES[cfg.device]);
  const isWx = (v) => v.path === PAGE_META.weather.path;
  const isGridBlocks = (v) => /^home(-\d+)?$/.test(v.path) || v.path === PAGE_META.energy.path;
  if (pad !== 1 || gap) scalePagePadding(result.views.filter((v) => !isGridBlocks(v) && !isWx(v)), pad, gap);
  if (full !== 1 || gap) scalePagePadding(result.views.filter(isWx), full, gap);

  if (cfg.kiosk.hide_header) {
    const users = String(cfg.kiosk.header_users || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    result.kiosk_mode = { user_settings: [{ mediaquery: KIOSK_MEDIAQUERY, hide_header: true }] };
    if (users.length) result.kiosk_mode.user_settings.push({ users, hide_header: false });
  }
  return result;
}

class BedsideClockStrategy extends HTMLElement {
  static async generate(config, hass) {
    const cfg = normaliseConfig(config);
    return generateDashboard(config, hass, cfg.configured ? await settleMissing(cfg) : [], cfg.configured ? await resolvePalette(cfg) : undefined);
  }
  static async getConfigElement() {
    return document.createElement("bedside-clock-editor");
  }
}
customElements.define("ll-strategy-bedside-clock", BedsideClockStrategy);

/* ------------------------------------------------------------------ */
/* Editor (used as strategy editor and as the setup card)               */
/* ------------------------------------------------------------------ */

const LABELS = {
  display: "Show as",
  custom_background: "Image URL (e.g. /local/bg.jpg; use {device} for a copy per screen: /local/bg/name.{device}.webp)",
  background_opacity: "Image brightness % (0 = automatic; lower is darker)",
  show_labels: "Show text labels under navbar icons",
  dashboard_path: "Dashboard URL path (leave blank to auto-detect)",
  hide_header: "Hide the Home Assistant header on the Echo",
  header_users: "Users who still see the header (comma separated)",
  light_entity: "Light toggle (optional)",
  hide: "Hide the navbar and swipe left or right between pages instead",
  weather: "Weather entity (optional)",
  time_format: "Clock",
  camera: "Nursery camera",
  entity: "Entity",
  title: "Title (optional)",
  name: "Name (shown on the button; leave blank to use the entity's own name)",
  icon: "Icon (optional)",
};

// Compact inline SVG previews for the Navigation step (with and without navbar).
const navPreview = (w, h, withNav) => {
  const navW = withNav ? 18 : 0;
  const contentW = w - 16 - (withNav ? navW + 6 : 0);
  const colW = Math.round((contentW - 6) / 2);
  const rowH = Math.round((h - 22) / 2);
  const nav = withNav
    ? `<rect x='${w - navW - 6}' y='8' width='${navW}' height='${h - 16}' rx='5' fill='#1e2228' stroke='#4a525e' stroke-width='1'/>` +
      `<circle cx='${w - navW / 2 - 6}' cy='20' r='3.5' fill='#bd9d89'/>` +
      `<circle cx='${w - navW / 2 - 6}' cy='${Math.round(h / 2)}' r='3.5' fill='#8892a0'/>` +
      `<circle cx='${w - navW / 2 - 6}' cy='${h - 20}' r='3.5' fill='#8892a0'/>`
    : "";
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}'>` +
    `<rect width='${w}' height='${h}' rx='8' fill='#2e2620'/>` +
    `<text x='${8 + colW / 2}' y='${8 + rowH / 2 + 5}' text-anchor='middle' font-family='sans-serif' font-size='16' fill='#f3e9e2'>12:45</text>` +
    `<rect x='8' y='${14 + rowH}' width='${colW}' height='${rowH}' rx='5' fill='#806f62'/>` +
    `<rect x='${14 + colW}' y='8' width='${colW}' height='${rowH}' rx='5' fill='#42342d'/>` +
    `<rect x='${14 + colW}' y='${14 + rowH}' width='${colW}' height='${rowH}' rx='5' fill='#42342d'/>` +
    nav +
    `</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
};

const NAVBAR_SHOTS = {
  echo_show_8: { on: navPreview(160, 100, true), off: navPreview(160, 100, false) },
  echo_show_5: { on: navPreview(160, 80, true), off: navPreview(160, 80, false) },
};

const PAGE_ORDER = ["home", "baby", "cameras", "climate", "weather", "calendar", "timer", "shopping", "energy"];
const PAGE_INFO = {
  home: { title: "Home", icon: "mdi:home", desc: "Clock and date, optionally with cards for your lights, sensors and more." },
  baby: { title: "Baby monitor", icon: "mdi:baby-carriage", desc: "Full-screen live view of one camera." },
  cameras: { title: "Cameras", icon: "mdi:cctv", desc: "Swipe between several cameras." },
  climate: { title: "Climate", icon: "mdi:fan", desc: "Pop-up with temperature, mode and fan controls, opened from the fan icon in the navbar." },
  weather: { title: "Weather", icon: "mdi:weather-partly-cloudy", desc: "Full-screen forecast." },
  calendar: { title: "Calendar", icon: "mdi:calendar", desc: "The next few days of events, with a countdown to the current one." },
  timer: { title: "Timer", icon: "mdi:timer-outline", desc: "Kitchen timers, including quick start timers" },
  shopping: { title: "Shopping list", icon: "mdi:cart-outline", desc: "Your to-do / shopping list." },
  energy: { title: "Energy", icon: "mdi:solar-panel", desc: "Large cards or 24-hour graphs for your solar and energy sensors (Echo Show 8)." },
};

const STEP_INFO = {
  deps: ["Before you start", "These cards need to be installed (via the Marketplace) for the pages you plan to use."],
  device: ["Which device are you using?", "This helps scale everything correctly."],
  satellite: ["Are you using Kiosk Satellite?", "Kiosk Satellite is an Android app for kiosks. If you use it, the Calendar, Cameras and Timer pages can use its built-in views instead of Home Assistant dashboard pages."],
  background: ["Choose your background", "Pick a built-in gradient or use your own image."],
  pages: ["Which pages do you want?", "Turn on the pages you need. You can change this later."],
  home: ["Home page", "Choose the layout of the clock screen."],
  baby: ["Baby monitor page", "Choose the camera to show."],
  cameras: ["Cameras page", "Add the cameras you want to swipe between."],
  climate: ["Climate pop-up", "Pick the climate entity. The fan icon in the navbar opens a pop-up with temperature, mode and fan controls."],
  weather: ["Weather page", "Pick the weather entity to show."],
  calendar: ["Calendar page", "Choose the calendars to show."],
  timer: ["Timer page", "Voice timers and quick-start buttons."],
  shopping: ["Shopping list page", "Choose the list to show."],
  energy: ["Energy page", "Choose 1, 2 or 4 cards for your solar and energy sensors."],
  navbar: ["Navigation", "Choose how people move between pages."],
  kiosk: ["Visual settings", "Hide the Home Assistant header."],
  review: ["All set", "Review your choices and finish."],
};

const EDITOR_CSS = `
  .bc { box-sizing: border-box; width: 100%; max-width: 640px; margin: 0 auto; padding: 24px 16px 48px; color: var(--primary-text-color); }
  .bc * { box-sizing: border-box; }
  .bc h2 { margin: 0 0 4px; font-size: 22px; font-weight: 500; }
  .bc .sub { margin: 0 0 20px; color: var(--secondary-text-color); }
  .bc h3 { margin: 0 0 12px; font-size: 17px; font-weight: 500; }
  .bc .cardbox { margin-top: 16px; padding: 16px; border: 1px solid var(--divider-color); border-radius: 12px; }
  .bc .cardbox ha-form { display: block; }
  .bc button.fix { display: block; margin: 0 0 8px; border-color: var(--error-color, #db4437); color: var(--error-color, #db4437); text-align: left; }
  .bc .kstoggle { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 12px; cursor: pointer; }
  .bc .kswitch { position: relative; flex: none; width: 52px; height: 32px; padding: 0; border: 2px solid var(--secondary-text-color); border-radius: 16px; background: transparent; cursor: pointer; }
  .bc .kswitch::after { content: ""; position: absolute; top: 4px; left: 4px; width: 20px; height: 20px; border-radius: 50%; background: var(--secondary-text-color); transition: transform 0.15s; }
  .bc .kswitch.on { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 30%, transparent); }
  .bc .kswitch.on::after { transform: translateX(20px); background: var(--primary-color); }
  .bc .progress { display: flex; gap: 6px; margin-bottom: 20px; flex-wrap: wrap; }
  .bc .dot { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; border: 1px solid var(--divider-color); color: var(--secondary-text-color); background: transparent; padding: 0; cursor: default; }
  .bc .dot.done { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: transparent; cursor: pointer; }
  .bc .dot.current { border: 2px solid var(--primary-color); color: var(--primary-text-color); }
  .bc .dot.visited { cursor: pointer; }
  .bc .body { background: var(--card-background-color); border-radius: 12px; padding: 16px; border: 1px solid var(--divider-color); }
  .bc .footer { display: flex; justify-content: space-between; gap: 8px; margin-top: 16px; align-items: center; }
  .bc button.btn { padding: 10px 20px; border-radius: 20px; border: 1px solid var(--divider-color); background: transparent; color: var(--primary-text-color); cursor: pointer; font-size: 14px; }
  .bc button.btn.primary { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: transparent; }
  .bc button.btn.small { padding: 6px 14px; }
  .bc button.btn:disabled { opacity: 0.35; cursor: default; }
  .bc .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .bc .tiles.cols4 { grid-template-columns: repeat(4, 1fr); }
  .bc .tiles.cols2 { grid-template-columns: repeat(2, 1fr); }
  .bc .orow { display: flex; align-items: center; gap: 12px; margin: 6px 0; }
  .bc .orow .n { flex: 1; font-weight: 500; }
  .bc .tile img.shot { display: block; width: 100%; height: auto; margin-bottom: 8px; border-radius: 8px; border: 1px solid var(--divider-color); }
  @media (max-width: 520px) { .bc .tiles.cols4 { grid-template-columns: repeat(2, 1fr); } .bc .tiles.cols2 { grid-template-columns: 1fr; } }
  .bc .tile { border: 2px solid var(--divider-color); border-radius: 12px; padding: 12px; cursor: pointer; background: transparent; color: inherit; text-align: left; font: inherit; display: block; width: 100%; }
  .bc .tile.sel { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 12%, transparent); }
  .bc .tile .t { font-weight: 500; margin: 4px 0 2px; }
  .bc .tile .d { font-size: 12px; color: var(--secondary-text-color); }
  .bc .swatch { height: 64px; border-radius: 8px; margin-bottom: 8px; border: 1px solid var(--divider-color); display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); }
  .bc .palette { margin-top: 16px; }
  .bc .pal { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px 16px; }
  .bc .palrow { display: flex; align-items: center; gap: 12px; cursor: pointer; }
  .bc .palrow input[type=color] { width: 44px; height: 44px; padding: 0; border: 1px solid var(--divider-color); border-radius: 8px; background: transparent; cursor: pointer; flex: none; }
  .bc .palrow .n { display: block; font-weight: 500; } .bc .palrow .d { display: block; font-size: 12px; color: var(--secondary-text-color); }
  .bc .dep { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--divider-color); gap: 12px; }
  .bc .dep:last-child { border-bottom: none; }
  .bc .dep .n { font-weight: 500; } .bc .dep .d { font-size: 12px; color: var(--secondary-text-color); }
  .bc .dep .status { display: flex; align-items: center; gap: 8px; flex: none; }
  .bc .chip.get { display: inline-flex; align-items: center; gap: 4px; text-decoration: none; background: color-mix(in srgb, var(--info-color, #039be5) 20%, transparent); color: var(--info-color, #039be5); }
  .bc .chip.get:hover { background: color-mix(in srgb, var(--info-color, #039be5) 32%, transparent); }
  .bc .chip.get svg { width: 14px; height: 14px; }
  .bc .chip { font-size: 12px; padding: 4px 10px; border-radius: 12px; white-space: nowrap; }
  .bc .chip.ok { background: color-mix(in srgb, var(--success-color, #43a047) 20%, transparent); color: var(--success-color, #43a047); }
  .bc .chip.bad { background: color-mix(in srgb, var(--error-color, #db4437) 20%, transparent); color: var(--error-color, #db4437); }
  .bc .chip.na { background: var(--secondary-background-color); color: var(--secondary-text-color); }
  .bc .row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  .bc .row ha-form { flex: 1; }
  .bc .err { color: var(--error-color, #db4437); margin: 12px 0 0; }
  .bc .note { color: var(--secondary-text-color); font-size: 13px; margin: 8px 0; }
  .bc .sum { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--divider-color); gap: 12px; }
  .bc .sum span:first-child { color: var(--secondary-text-color); }
  .bc details { margin-top: 16px; } .bc summary { cursor: pointer; color: var(--secondary-text-color); }
`;

const PALETTE_INFO = {
  accent: ["Main colour", "Selected navbar icon, sliders and buttons"],
  accent2: ["Second colour", "The weather block and secondary buttons"],
  track: ["Block colour", "Behind the control blocks (darkened for readability)"],
  ink: ["Button text", "Text and icons drawn on the main colour"],
  text: ["Text", "Text and icons on the blocks"],
};

const configSignature = (cfg) => {
  const sort = (v) => (Array.isArray(v) ? v.map(sort) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  return JSON.stringify(sort(JSON.parse(JSON.stringify(cfg))));
};

class BedsideClockEditor extends HTMLElement {
  constructor() {
    super();
    this._config = normaliseConfig({});
    this._standalone = false;
    this._status = "";
    this._step = 0;
    this._maxStep = 0;
    this._error = "";
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    this.querySelectorAll("ha-form").forEach((f) => (f.hass = hass));
    if (first) this._render();
  }

  setConfig(config) {
    if (config && config.type === "custom:bedside-clock-setup-card") {
      this._standalone = true;
      this._config = normaliseConfig(this._saved || {});
    } else {
      const next = normaliseConfig(config);
      if (this._rendered && this._lastSent && configSignature(next) === this._lastSent) return;
      this._config = next;
    }
    this._render();
  }

  getCardSize() {
    return 12;
  }

  async connectedCallback() {
    await this._loadHelpers();
    if (this._standalone && !this._saved && this._hass) await this._fetchSaved();
    this._render();
  }

  async _loadHelpers() {
    try {
      const helpers = await window.loadCardHelpers?.();
      if (helpers && !customElements.get("ha-entity-picker")) {
        const c = await helpers.createCardElement({ type: "entities", entities: [] });
        await c.constructor.getConfigElement();
      }
      await customElements.whenDefined("ha-form");
    } catch (e) {
      /* ha-form may already be present */
    }
  }

  async _fetchSaved() {
    try {
      const cfg = await this._hass.callWS({ type: "lovelace/config", url_path: this._urlPath(), force: false });
      this._saved = cfg?.strategy ? { ...cfg.strategy } : {};
      delete this._saved.type;
      this._config = normaliseConfig(this._saved);
    } catch (e) {
      this._saved = {};
    }
  }

  _urlPath() {
    const seg = location.pathname.split("/")[1];
    return !seg || seg === "lovelace" ? null : seg;
  }

  _emit() {
    const config = JSON.parse(JSON.stringify({ type: STRATEGY_TYPE, ...this._config, configured: true }));
    this._lastSent = configSignature(normaliseConfig(config));
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  _change(mutator, rerender = false) {
    mutator(this._config);
    const h = this._config.pages.home;
    if (h.screens && h.screens.length) { h.layout = h.screens[0].layout; h.quick_buttons = h.screens[0].quick_buttons; }
    this._emit();
    if (rerender) this._render();
  }

  /* ---- wizard plumbing ---- */

  _steps() {
    const p = this._config.pages;
    return [
      "deps",
      "device",
      "satellite",
      "navbar",
      "background",
      "pages",
      ...pageOrder(this._config).filter((k) => p[k].enabled && (k !== "energy" || this._config.device === "echo_show_8")),
      "kiosk",
      "review",
    ];
  }

  _validate(id) {
    const c = this._config;
    if (id === "background" && c.background === "custom" && !c.custom_background) return "Enter an image URL, or choose a gradient.";
    if (id === "pages" && !PAGE_ORDER.some((k) => c.pages[k].enabled && (k !== "energy" || c.device === "echo_show_8"))) return "Turn on at least one page.";
    if (id === "satellite" && c.kiosk_satellite.enabled && !ksRef(c.kiosk_satellite)) return "Choose your Kiosk Satellite device.";
    if (id === "cameras" && ksChosen(c, "cameras")) return c.pages.cameras.ks_entity ? "" : "Choose the Kiosk Satellite button that shows your camera view.";
    if (id === "calendar" && ksChosen(c, "calendar")) return c.pages.calendar.ks_entity ? "" : "Choose the Kiosk Satellite Calendar view entity.";
    if (id === "baby" && !c.pages.baby.camera) return "Choose a camera.";
    if (id === "cameras" && !c.pages.cameras.cameras.some((x) => x.entity)) return "Add at least one camera.";
    if (id === "climate" && !c.pages.climate.entity) return "Choose your climate entity.";
    if (id === "weather" && !(c.pages.weather.entity || c.pages.home.weather)) return "Choose a weather entity.";
    if (id === "calendar" && !c.pages.calendar.entities.some((x) => (typeof x === "string" ? x : x.entity))) return "Add at least one calendar.";
    if (id === "shopping" && !c.pages.shopping.entity) return "Choose a list.";
    return "";
  }

  _canJump(i) {
    return i <= this._maxStep || !!this._config.configured;
  }

  _go(delta) {
    if (delta > 0) {
      const err = this._validate(this._steps()[this._step]);
      if (err) {
        this._error = err;
        this._render();
        return;
      }
    }
    this._error = "";
    this._step = Math.max(0, Math.min(this._steps().length - 1, this._step + delta));
    this._maxStep = Math.max(this._maxStep, this._step);
    this._render();
  }

  _el(tag, cls, text, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  _button(parent, text, onClick, cls = "btn") {
    const b = this._el("button", cls, text, parent);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  _form(parent, schema, data, onChange) {
    const f = document.createElement("ha-form");
    f.hass = this._hass;
    f.schema = schema;
    f.data = data;
    f.computeLabel = (s) => s.label || LABELS[s.name] || s.name;
    f.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      onChange(ev.detail.value);
    });
    parent.appendChild(f);
    return f;
  }

  _tile(parent, selected, onClick, build) {
    const t = this._el("button", "tile" + (selected ? " sel" : ""), undefined, parent);
    t.type = "button";
    build(t);
    t.addEventListener("click", onClick);
    return t;
  }

  _list(parent, items, schema, addText, emptyItem) {
    items.forEach((item, i) => {
      const row = this._el("div", "row", undefined, parent);
      this._form(row, schema, item, (v) => this._change(() => (items[i] = v)));
      this._button(row, "Remove", () => this._change(() => items.splice(i, 1), true), "btn small");
    });
    this._button(parent, addText, () => this._change(() => items.push({ ...emptyItem }), true), "btn small");
  }

  _render() {
    if (!this._hass && !this.isConnected) return;
    const steps = this._steps();
    if (this._step >= steps.length) this._step = steps.length - 1;
    const id = steps[this._step];

    this.innerHTML = "";
    this._rendered = true;
    const root = this._el("div", "bc", undefined, this);
    this._el("style", "", EDITOR_CSS, root);

    const prog = this._el("div", "progress", undefined, root);
    steps.forEach((s, i) => {
      const cls = "dot" + (i === this._step ? " current" : i < this._step ? " done" : "") + (this._canJump(i) ? " visited" : "");
      const d = this._el("button", cls, i < this._step ? "✓" : String(i + 1), prog);
      d.type = "button";
      d.title = STEP_INFO[s][0];
      d.addEventListener("click", () => {
        if (this._canJump(i)) {
          this._error = "";
          this._step = i;
          this._render();
        }
      });
    });

    this._el("h2", "", STEP_INFO[id][0], root);
    this._el("p", "sub", STEP_INFO[id][1], root);

    const body = this._el("div", "body", undefined, root);
    this["_step_" + id](body);
    if (this._error) this._el("p", "err", this._error, body);

    const foot = this._el("div", "footer", undefined, root);
    if (this._step > 0) this._button(foot, "Back", () => this._go(-1));
    else this._el("span", "", "", foot);
    if (id !== "review") {
      this._button(foot, "Next", () => this._go(1), "btn primary");
    } else if (this._standalone) {
      const right = this._el("div", "", undefined, foot);
      if (this._status) this._el("span", "note", this._status + " ", right);
      this._button(right, "Save and reload", () => this._save(), "btn primary");
    }
  }

  /* ---- steps ---- */

  _step_deps(body) {
    const groups = new Map();
    for (const d of DEPENDENCIES) {
      const g = groups.get(d.name) || { name: d.name, repo: d.repo, deps: [], pages: new Set() };
      g.deps.push(d);
      d.pages.forEach((p) => g.pages.add(p));
      groups.set(d.name, g);
    }
    let missing = 0;
    for (const g of groups.values()) {
      const ok = g.deps.every((d) => installed(d, customElements));
      const wrong = g.deps.find((d) => d.wrong && customElements.get(d.element) && !installed(d, customElements));
      if (!ok) missing++;
      const row = this._el("div", "dep", undefined, body);
      const left = this._el("div", "", undefined, row);
      this._el("div", "n", g.name, left);
      this._el("div", "d", "Used by: " + [...g.pages].map((p) => (PAGE_INFO[p] ? PAGE_INFO[p].title : "Home tiles")).join(", "), left);
      if (wrong) this._el("div", "d", wrong.wrong.charAt(0).toUpperCase() + wrong.wrong.slice(1) + ".", left);
      const right = this._el("div", "status", undefined, row);
      if (!ok && g.repo) {
        const a = this._el("a", "chip get", "Marketplace", right);
        a.href = marketplaceLink(g.repo);
        a.target = "_blank";
        a.rel = "noreferrer";
        a.title = "Open " + g.name + " in the Marketplace";
        a.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z"/></svg>');
      }
      this._el("span", "chip " + (ok ? "ok" : "bad"), ok ? "Installed" : wrong ? "Wrong card" : "Not installed", right);
    }

    const kiosk = this._el("div", "dep", undefined, body);
    const kl = this._el("div", "", undefined, kiosk);
    this._el("div", "n", "kiosk-mode (optional)", kl);
    this._el("div", "d", "Only needed to hide the header. Can't be detected automatically.", kl);
    this._el("span", "chip na", "Unknown", kiosk);

    this._el(
      "p",
      "note",
      missing
        ? `${missing} missing. Open each one in the Marketplace and download it, then reload this page. You can continue and install later.`
        : "Everything you need is installed.",
      body
    );
    this._button(body, "Re-check", () => this._render(), "btn small");
  }

  _step_device(body) {
    const grid = this._el("div", "tiles", undefined, body);
    for (const [key, d] of Object.entries(DEVICES)) {
      this._tile(grid, this._config.device === key, () => this._change((c) => (c.device = key), true), (t) => {
        this._el("div", "t", d.label.replace(/ \(.*/, ""), t);
        this._el("div", "d", (d.label.match(/\((.*)\)/) || [])[1] || "", t);
      });
    }
  }

  _step_background(body) {
    const c = this._config;
    const grid = this._el("div", "tiles cols4", undefined, body);
    for (const [key, b] of Object.entries(BACKGROUNDS)) {
      this._tile(grid, c.background === key, () => this._change((cfg) => { if (cfg.background !== key) cfg.palette_override = {}; cfg.background = key; }, true), (t) => {
        const sw = this._el("div", "swatch", key === "none" ? "None" : key === "custom" ? "Image" : "", t);
        if (b.css) sw.style.background = b.css;
        this._el("div", "t", b.label, t);
      });
    }
    if (c.background === "custom") {
      const wrap = this._el("div", "", undefined, body);
      wrap.style.marginTop = "16px";
      this._form(wrap, [{ name: "custom_background", selector: { text: {} } }, { name: "background_opacity", selector: { number: { min: 0, max: 100, step: 5, mode: "slider" } } }], c, (v) =>
        this._change((cfg) => {
          if (cfg.custom_background !== v.custom_background) { cfg.palette_override = {}; clearTimeout(this._palTimer); this._palTimer = setTimeout(() => this._refreshPalette(), 700); }
          cfg.custom_background = v.custom_background; cfg.background_opacity = Number(v.background_opacity) || 0;
        })
      );
      this._el("p", "note", "Upload an image to your Home Assistant config/www folder, then use /local/yourfile.jpg.", wrap);
    }
    this._paletteSection(body);
    this._form(
      this._el("div", "", undefined, body),
      [{ name: "show_labels", selector: { boolean: {} } }],
      c,
      (v) => this._change((cfg) => (cfg.show_labels = v.show_labels))
    ).style.marginTop = "16px";
  }

  _paletteSection(body) {
    const c = this._config;
    this._palBox = null;
    if (c.background === "none" || (c.background === "custom" && !c.custom_background)) return;
    const wrap = this._el("div", "palette", undefined, body);
    this._el("div", "t", "Colours", wrap);
    this._el("p", "note", "Picked automatically from your background and used for the buttons, blocks and text. Change any of them if you prefer.", wrap);
    this._palBox = this._el("div", "pal", "Reading colours...", wrap);
    this._refreshPalette();
  }

  async _refreshPalette() {
    const box = this._palBox;
    if (!box || !box.isConnected) return;
    const c = this._config;
    const auto = await resolvePalette(c);
    if (!box.isConnected || box !== this._palBox) return;
    box.textContent = "";
    for (const k of PALETTE_KEYS) {
      const [title, hint] = PALETTE_INFO[k];
      const row = this._el("label", "palrow", undefined, box);
      const input = document.createElement("input");
      input.type = "color";
      input.value = applyPaletteOverride(auto, c.palette_override)[k].toLowerCase();
      input.addEventListener("input", () => this._change((cfg) => { cfg.palette_override = { ...cfg.palette_override, [k]: input.value.toUpperCase() }; }));
      row.appendChild(input);
      const txt = this._el("span", "", undefined, row);
      this._el("span", "n", title, txt);
      this._el("span", "d", hint, txt);
    }
    if (Object.keys(c.palette_override || {}).length) this._button(box, "Reset to automatic colours", () => this._change((cfg) => (cfg.palette_override = {}), true), "btn small");
  }

  _step_pages(body) {
    const grid = this._el("div", "tiles", undefined, body);
    for (const k of PAGE_ORDER) {
      if (k === "energy" && this._config.device !== "echo_show_8") continue;
      const info = PAGE_INFO[k];
      const on = this._config.pages[k].enabled;
      this._tile(grid, on, () => this._change((c) => (c.pages[k].enabled = !on), true), (t) => {
        const ic = document.createElement("ha-icon");
        ic.setAttribute("icon", info.icon);
        t.appendChild(ic);
        this._el("div", "t", info.title + (on ? "  ✓" : ""), t);
        this._el("div", "d", info.desc, t);
      });
    }
    const chosen = pageOrder(this._config).filter((k) => this._config.pages[k].enabled && (k !== "energy" || this._config.device === "echo_show_8"));
    if (chosen.length < 2) return;
    const head = this._el("h3", "", "Order", body);
    head.style.marginTop = "24px";
    this._el("p", "note", "The order of the pages in the navbar and when swiping between them. The first page is the one the dashboard opens on.", body);
    chosen.forEach((k, i) => {
      const row = this._el("div", "orow", undefined, body);
      const ic = document.createElement("ha-icon");
      ic.setAttribute("icon", PAGE_INFO[k].icon);
      row.appendChild(ic);
      this._el("div", "n", `${i + 1}. ${PAGE_INFO[k].title}`, row);
      const move = (dir) => this._change((c) => {
        const full = pageOrder(c);
        const other = chosen[i + dir];
        const a = full.indexOf(k), b = full.indexOf(other);
        [full[a], full[b]] = [full[b], full[a]];
        c.page_order = full;
      }, true);
      const up = this._button(row, "↑", () => move(-1), "btn small");
      const down = this._button(row, "↓", () => move(1), "btn small");
      up.setAttribute("aria-label", "Move " + PAGE_INFO[k].title + " up");
      down.setAttribute("aria-label", "Move " + PAGE_INFO[k].title + " down");
      if (i === 0) up.disabled = true;
      if (i === chosen.length - 1) down.disabled = true;
    });
  }

  _step_home(body) {
    const h = this._config.pages.home;
    if (h.screens[0].layout !== h.layout || h.screens[0].quick_buttons !== h.quick_buttons) {
      h.screens[0].layout = HOME_LAYOUTS.includes(h.layout) ? h.layout : "clock";
      h.screens[0].quick_buttons = h.quick_buttons;
    }
    const LAYOUT_TILES = [
      ["clock", "Clock", "Time and weather, nothing else."],
      ["controls", "Clock + 2 Cards", "Time and weather, plus two cards that control devices or show data."],
      ["controls3", "Clock + 3 Cards", "Time and weather, plus three cards that control devices or show data."],
      ["controls4", "Clock + 4 Cards", "Time and weather, plus four cards that control devices or show data."],
      ["controls8", "Clock + 8 Cards", "Time and weather on the left, plus eight compact cards on the right (Echo Show 8)."],
    ].filter(([key]) => !(CARD_COUNTS[key] > DEVICES[this._config.device].maxBlocks - 1));
    const screens = h.screens;
    const grid = this._el("div", "tiles", undefined, body);
    LAYOUT_TILES.forEach(([key, title, desc]) => {
      const at = screens.findIndex((x) => x.layout === key);
      this._tile(
        grid,
        at >= 0,
        () => this._change((c) => {
          const list = c.pages.home.screens;
          const k = list.findIndex((x) => x.layout === key);
          if (k >= 0) { if (list.length > 1) list.splice(k, 1); }
          else list.push({ layout: key, quick_buttons: [] });
        }, true),
        (t) => {
          this._el("div", "t", title + (at >= 0 && screens.length > 1 ? `  ✓ ${at + 1}` : ""), t);
          this._el("div", "d", desc, t);
        }
      );
    });
    this._el("p", "note", "Choose one or more home screens. Each one is a page of its own: the first is Home, the others are Home 2, Home 3 and so on, in the order you chose them.", body);
    const w = this._el("div", "", undefined, body);
    w.style.marginTop = "16px";
    const clockBox = this._el("div", "", undefined, w);
    clockBox.style.marginBottom = "16px";
    this._form(clockBox, [{ name: "time_format", selector: { select: { mode: "dropdown", options: TIME_FORMATS.map(([value, label]) => ({ value, label })) } } }], this._config, (v) =>
      this._change((c) => (c.time_format = v.time_format || "auto"))
    );
    this._form(w, [{ name: "weather", selector: { entity: { domain: "weather" } } }], h, (v) =>
      this._change((c) => (c.pages.home.weather = v.weather || ""))
    );
    this._el("p", "note", screens.some((x) => x.layout in CARD_COUNTS) ? "With cards a weather card is always shown; leave this blank to use the first weather entity Home Assistant has." : "Weather is optional. Leave blank for a clock only.", body);
    screens.forEach((screen, n) => {
      const head = this._el("h3", "", screens.length > 1 ? `${n ? "Home " + (n + 1) : "Home"}: ${LAYOUT_TILES.find((x) => x[0] === screen.layout)?.[1] || screen.layout}` : "Navbar icon", body);
      head.style.marginTop = "24px";
      this._form(body, [{ name: "icon", label: n ? "Navbar icon (default mdi:home-outline)" : "Navbar icon (default mdi:home)", selector: { icon: {} } }], screen, (v) => this._change((c) => { c.pages.home.screens[n].icon = v.icon || ""; }));
      if (!(screen.layout in CARD_COUNTS)) return;
      const list = screen.quick_buttons;
      const slots = Math.min(CARD_COUNTS[screen.layout], DEVICES[this._config.device].maxBlocks - 1);
      while (list.length < slots) list.push({ entity: "", name: "", icon: "" });
      list.slice(0, slots).forEach((item, i) => {
        const row = this._el("div", "cardbox", undefined, body);
        this._el("h3", "", `Card ${i + 1}`, row);
        const ks = this._config.kiosk_satellite;
        const sc = item.shortcut || "none";
        const on = ks.enabled && sc !== "none";
        const isIntercom = (v) => v === "intercom_video" || v === "intercom_audio";
        const isCustomUrl = (v) => v === "custom_url";
        const dev5 = this._config.device;
        const lay = screen.layout;
        const how = on || !canChooseDisplay(item, dev5, lay) ? "" : displayOf(item, dev5, lay);
        const camViews = [...new Set([...kioskEntities(this._hass, ksRef(ks)).buttons, item.shortcut_view].filter(Boolean))];
        const camName = (id) => { const m = /\bShow (.+)$/i.exec(this._hass?.states?.[id]?.attributes?.friendly_name || ""); return m ? m[1] : id; };
        const apply = (v, wantOn) => {
          const prev = list[i] || item;
          const kindChanged = (v.entity || "").split(".")[0] !== (prev.entity || "").split(".")[0];
          if (kindChanged) delete v.display;
          if (!wantOn) {
            delete v.shortcut;
            delete v.shortcut_view;
            delete v.shortcut_target;
            delete v.shortcut_url;
          } else {
            if (!v.shortcut || v.shortcut === "none") v.shortcut = "calendar";
            if (v.shortcut === "cameras" && !v.shortcut_view) v.shortcut_view = kioskEntities(this._hass, ksRef(ks)).buttons[0] || "";
            if (v.shortcut !== "cameras") delete v.shortcut_view;
            if (!isIntercom(v.shortcut)) delete v.shortcut_target;
            if (!isCustomUrl(v.shortcut)) delete v.shortcut_url;
          }
          const subChanged = wantOn && (
            (v.shortcut === "cameras") !== (sc === "cameras") ||
            isIntercom(v.shortcut) !== isIntercom(sc) ||
            isCustomUrl(v.shortcut) !== isCustomUrl(sc)
          );
          this._change(() => (list[i] = v), (kindChanged && (canChooseDisplay(v, dev5, lay) || !!how)) || wantOn !== on || subChanged);
        };
        if (ks.enabled) {
          const t = this._el("div", "kstoggle", undefined, row);
          this._el("span", "", "Open a Kiosk Satellite view", t);
          const sw = this._el("button", "kswitch" + (on ? " on" : ""), undefined, t);
          sw.type = "button";
          sw.setAttribute("role", "switch");
          sw.setAttribute("aria-checked", String(on));
          sw.setAttribute("aria-label", "Open a Kiosk Satellite view");
          t.addEventListener("click", () => apply({ ...(list[i] || item) }, !on));
        }
        this._form(
          row,
          [
            ...(on ? [{ name: "shortcut", label: "View", selector: { select: { mode: "dropdown", options: Object.entries(KS_SHORTCUTS).map(([value, label]) => ({ value, label })) } } }] : []),
            ...(on && sc === "cameras" ? [{ name: "shortcut_view", label: "Camera view to open", selector: camViews.length ? { select: { mode: "dropdown", options: camViews.map((id) => ({ value: id, label: camName(id) })) } } : { entity: { domain: "button" } } }] : []),
            ...(on && isIntercom(sc) ? [{ name: "shortcut_target", label: "Target kiosk ID (from Intercom settings or http://<IP>:2324/api/fleet/identity)", selector: { text: {} } }] : []),
            ...(on && isCustomUrl(sc) ? [{ name: "shortcut_url", label: "URL (e.g. ks://intercom/echo-kitchen/video)", selector: { text: {} } }] : []),
            ...(!on ? [{ name: "entity", selector: { entity: {} } }] : []),
            { name: "name", ...(on ? { label: "Name (leave blank to use the name of the view)" } : {}), selector: { text: {} } },
            { name: "icon", selector: { icon: {} } },
            ...(how ? [{ name: "display", selector: { select: { mode: "dropdown", options: [{ value: "graph", label: "Graph" }, { value: "value", label: "Current value" }] } } }] : []),
          ],
          { ...item, ...(how ? { display: how } : {}), ...(ks.enabled ? { shortcut: on ? sc : undefined } : {}) },
          (v) => apply(v, on)
        );
      });
    });
  }

  _step_baby(body) {
    this._form(body, [{ name: "camera", selector: { entity: { domain: "camera" } } }], this._config.pages.baby, (v) =>
      this._change((c) => (c.pages.baby.camera = v.camera || ""))
    );
  }

  _step_satellite(body) {
    const k = this._config.kiosk_satellite;
    const grid = this._el("div", "tiles", undefined, body);
    [[false, "No", "Use Home Assistant dashboard pages."], [true, "Yes, I use Kiosk Satellite", "Choose its built-in views for Calendar, Cameras and Timer."]].forEach(([on, title, desc]) =>
      this._tile(grid, !!k.enabled === on, () => this._change((c) => (c.kiosk_satellite.enabled = on), true), (t) => {
        this._el("div", "t", title, t);
        this._el("div", "d", desc, t);
      })
    );
    if (!k.enabled) return;
    const w = this._el("div", "", undefined, body);
    w.style.marginTop = "16px";
    this._form(w, [{ name: "device", label: "Kiosk Satellite device", selector: { device: { integration: "esphome" } } }], k, (v) =>
      this._change((c) => {
        const changed = (v.device || "") !== (c.kiosk_satellite.device || "");
        c.kiosk_satellite.device = v.device || "";
        c.kiosk_satellite.entity = "";
        if (!changed) return;
        const f = kioskEntities(this._hass, ksRef(c.kiosk_satellite));
        c.pages.calendar.ks_entity = ksChosen(c, "calendar") ? f.calendar : "";
        c.pages.cameras.ks_entity = ksChosen(c, "cameras") ? f.buttons.find((b) => /camera/.test(b)) || f.buttons[0] || "" : "";
        const camDefault = f.buttons.find((x) => /camera/.test(x)) || f.buttons[0] || "";
        for (const b of (c.pages.home.screens || []).flatMap((x) => x.quick_buttons || [])) if (b.shortcut === "cameras") b.shortcut_view = camDefault;
        for (const b of c.pages.energy.quick_buttons || []) if (b.shortcut === "cameras") b.shortcut_view = camDefault;
        for (const sc of c.navbar.shortcuts || []) if (sc.view === "cameras") sc.shortcut_view = camDefault;
      }, true)
    );
    this._el("p", "note", "Choose your Kiosk Satellite device. Its Calendar view and camera view entities are found from it. They only exist when Expose kiosk entities is on in the Kiosk Satellite app.", body);
    if (ksRef(k)) {
      const f = kioskEntities(this._hass, ksRef(k));
      this._el("p", "note", f.calendar || f.camera || f.buttons.length
        ? "Found: " + [f.calendar && "Calendar view (" + f.calendar + ")", f.camera && "Camera view (" + f.camera + ")", f.buttons.length && f.buttons.length + " camera view button" + (f.buttons.length > 1 ? "s" : "")].filter(Boolean).join(", ") + "."
        : "No Calendar view or Camera view entity was found on that device. Check that Expose kiosk entities is on in the Kiosk Satellite app and that you chose the right device.", body);
    }
  }

  _ksChoice(body, key) {
    const c = this._config;
    if (!c.kiosk_satellite.enabled) return false;
    const on = c.pages[key].source === "kiosk_satellite";
    const grid = this._el("div", "tiles", undefined, body);
    grid.style.marginBottom = "16px";
    [["dashboard", "Home Assistant Dashboard", "A page of this dashboard."], ["kiosk_satellite", "Built-in Kiosk Satellite", "Opens Kiosk Satellite's own view."]].forEach(([src, title, desc]) =>
      this._tile(grid, (src === "kiosk_satellite") === on, () => this._change((cfg) => {
        cfg.pages[key].source = src;
        const f = kioskEntities(this._hass, ksRef(cfg.kiosk_satellite));
        if (src === "kiosk_satellite" && key === "calendar" && !cfg.pages.calendar.ks_entity) cfg.pages.calendar.ks_entity = f.calendar;
        if (src === "kiosk_satellite" && key === "cameras" && !cfg.pages.cameras.ks_entity) cfg.pages.cameras.ks_entity = f.buttons.find((b) => /camera/.test(b)) || f.buttons[0] || "";
      }, true), (t) => {
        this._el("div", "t", title, t);
        this._el("div", "d", desc, t);
      })
    );
    return on;
  }

  _step_cameras(body) {
    if (this._ksChoice(body, "cameras")) {
      const cur = this._config.pages.cameras.ks_entity;
      const ids = [...new Set([...kioskEntities(this._hass, ksRef(this._config.kiosk_satellite)).buttons, cur].filter(Boolean))];
      const viewName = (id) => { const m = /\bShow (.+)$/i.exec(this._hass?.states?.[id]?.attributes?.friendly_name || ""); return m ? m[1] : id; };
      this._form(
        body,
        [{ name: "ks_entity", label: "Camera view to open", selector: ids.length ? { select: { mode: "dropdown", options: ids.map((id) => ({ value: id, label: viewName(id) })) } } : { entity: { domain: "button" } } }],
        this._config.pages.cameras,
        (v) => this._change((c) => (c.pages.cameras.ks_entity = v.ks_entity || ""))
      );
      this._el("p", "note", "The navbar button shows this camera view. Camera views are the ones you set up in the Kiosk Satellite app, each with its own Show button. After adding a view, restart the app or toggle ESPHome off and on so it appears here. The button needs the navbar, so it is not available if you hide the navbar.", body);
      return;
    }
    const list = this._config.pages.cameras.cameras;
    if (!list.length) list.push({ entity: "", title: "" });
    if (this._config.device === "echo_show_8") {
      this._form(
        body,
        [{ name: "layout", label: "Layout", selector: { select: { mode: "dropdown", options: [{ value: "swipe", label: "One camera at a time (swipe)" }, { value: "grid", label: "All cameras in a 2 column grid" }] } } }],
        this._config.pages.cameras,
        (v) => this._change((c) => (c.pages.cameras.layout = v.layout || "swipe"))
      );
    }
    this._list(
      body,
      list,
      [
        { name: "entity", selector: { entity: { domain: "camera" } } },
        { name: "title", selector: { text: {} } },
      ],
      "Add camera",
      { entity: "", title: "" }
    );
  }

  _step_climate(body) {
    this._form(
      body,
      [{ name: "entity", label: "Climate entity (air conditioner / thermostat)", selector: { entity: { domain: "climate" } } }],
      this._config.pages.climate,
      (v) => this._change((c) => (c.pages.climate.entity = v.entity || ""))
    );
    this._el("p", "note", "Shows Home Assistant's thermostat card with a fan-mode dropdown and mode buttons.", body);
    this._el("p", "note", "The pop-up is opened from the navbar, so it only works with the navbar shown. It is not available if you hide the navbar.", body);
  }

  _step_weather(body) {
    const w = this._config.pages.weather;
    this._form(
      body,
      [{ name: "entity", label: "Weather entity", selector: { entity: { domain: "weather" } } }],
      { entity: w.entity || this._config.pages.home.weather || "" },
      (v) => this._change((c) => (c.pages.weather.entity = v.entity || ""))
    );
    this._el("p", "note", "A full-screen forecast: current conditions and the coming days.", body);
  }

  _step_calendar(body) {
    if (this._ksChoice(body, "calendar")) {
      this._form(
        body,
        [
          { name: "ks_entity", label: "Kiosk Satellite Calendar view entity", selector: { entity: { domain: "select" } } },
          { name: "ks_view", label: "Open the calendar on", selector: { select: { mode: "dropdown", options: ["Day", "Week", "Month", "Schedule"] } } },
        ],
        this._config.pages.calendar,
        (v) => this._change((c) => { c.pages.calendar.ks_entity = v.ks_entity || ""; c.pages.calendar.ks_view = v.ks_view || "Week"; })
      );
      this._el("p", "note", "The navbar button opens Kiosk Satellite's own calendar. It shows the calendars you set up in the Kiosk Satellite app. It needs the navbar, so it is not available if you hide the navbar.", body);
      return;
    }
    const list = this._config.pages.calendar.entities;
    if (!list.length) list.push({ entity: "" });
    this._list(body, list, [{ name: "entity", label: "Calendar", selector: { entity: { domain: "calendar" } } }, { name: "label", label: "Label (optional: text, or a person entity)", selector: { text: {} } }], "Add calendar", { entity: "", label: "" });
  }

  _step_timer(body) {
    if (this._ksChoice(body, "timer")) {
      this._el("p", "note", "The navbar button opens the Timers view built into Kiosk Satellite (a ks://timers link). Voice timers appear there. It needs the navbar, so it is not available if you hide the navbar.", body);
      return;
    }
    this._form(
      body,
      [{ name: "entity", label: "Timer helper (optional)", selector: { entity: { domain: "timer" } } }],
      this._config.pages.timer,
      (v) => this._change((c) => (c.pages.timer.entity = v.entity || ""))
    );
    this._el("p", "note", "Timers set by voice (Google, Voice PE) appear here automatically. Add a timer helper if you also want to see one from Settings > Helpers. The page has 1, 5, 10 and 15 minute start buttons.", body);
  }

  _step_shopping(body) {
    this._form(
      body,
      [{ name: "entity", label: "List", selector: { entity: { domain: "todo" } } }],
      this._config.pages.shopping,
      (v) => this._change((c) => (c.pages.shopping.entity = v.entity || ""))
    );
  }

  _step_energy(body) {
    const en = this._config.pages.energy;
    if (!ENERGY_COUNTS[en.layout]) en.layout = "4";
    const LAYOUT_TILES = [
      ["1", "1 Large Card", "One full-screen card or 24-hour graph."],
      ["2", "2 Large Cards", "Two tall side-by-side cards or 24-hour graphs."],
      ["4", "4 Cards", "Four quadrant cards or 24-hour graphs (2 × 2 grid)."],
    ];
    const grid = this._el("div", "tiles", undefined, body);
    LAYOUT_TILES.forEach(([key, title, desc]) => {
      this._tile(
        grid,
        en.layout === key,
        () => this._change((c) => (c.pages.energy.layout = key), true),
        (t) => {
          this._el("div", "t", title, t);
          this._el("div", "d", desc, t);
        }
      );
    });
    const list = en.quick_buttons || (en.quick_buttons = []);
    const slots = ENERGY_COUNTS[en.layout] || 4;
    while (list.length < slots) list.push({ entity: "", name: "", icon: "" });
    list.slice(0, slots).forEach((item, i) => {
      const row = this._el("div", "cardbox", undefined, body);
      this._el("h3", "", `Card ${i + 1}`, row);
      const ks = this._config.kiosk_satellite;
      const sc = item.shortcut || "none";
      const on = ks.enabled && sc !== "none";
      const isIntercom = (v) => v === "intercom_video" || v === "intercom_audio";
      const isCustomUrl = (v) => v === "custom_url";
      const dev5 = this._config.device;
      const how = on || !canChooseDisplay(item, dev5, "energy") ? "" : displayOf(item, dev5, "energy");
      const camViews = [...new Set([...kioskEntities(this._hass, ksRef(ks)).buttons, item.shortcut_view].filter(Boolean))];
      const camName = (id) => { const m = /\bShow (.+)$/i.exec(this._hass?.states?.[id]?.attributes?.friendly_name || ""); return m ? m[1] : id; };
      const apply = (v, wantOn) => {
        const prev = list[i] || item;
        const kindChanged = (v.entity || "").split(".")[0] !== (prev.entity || "").split(".")[0];
        if (kindChanged) delete v.display;
        if (!wantOn) {
          delete v.shortcut;
          delete v.shortcut_view;
          delete v.shortcut_target;
          delete v.shortcut_url;
        } else {
          if (!v.shortcut || v.shortcut === "none") v.shortcut = "calendar";
          if (v.shortcut === "cameras" && !v.shortcut_view) v.shortcut_view = kioskEntities(this._hass, ksRef(ks)).buttons[0] || "";
          if (v.shortcut !== "cameras") delete v.shortcut_view;
          if (!isIntercom(v.shortcut)) delete v.shortcut_target;
          if (!isCustomUrl(v.shortcut)) delete v.shortcut_url;
        }
        const subChanged = wantOn && (
          (v.shortcut === "cameras") !== (sc === "cameras") ||
          isIntercom(v.shortcut) !== isIntercom(sc) ||
          isCustomUrl(v.shortcut) !== isCustomUrl(sc)
        );
        this._change(() => (list[i] = v), (kindChanged && (canChooseDisplay(v, dev5, "energy") || !!how)) || wantOn !== on || subChanged);
      };
      if (ks.enabled) {
        const t = this._el("div", "kstoggle", undefined, row);
        this._el("span", "", "Open a Kiosk Satellite view", t);
        const sw = this._el("button", "kswitch" + (on ? " on" : ""), undefined, t);
        sw.type = "button";
        sw.setAttribute("role", "switch");
        sw.setAttribute("aria-checked", String(on));
        sw.setAttribute("aria-label", "Open a Kiosk Satellite view");
        t.addEventListener("click", () => apply({ ...(list[i] || item) }, !on));
      }
      this._form(
        row,
        [
          ...(on ? [{ name: "shortcut", label: "View", selector: { select: { mode: "dropdown", options: Object.entries(KS_SHORTCUTS).map(([value, label]) => ({ value, label })) } } }] : []),
          ...(on && sc === "cameras" ? [{ name: "shortcut_view", label: "Camera view to open", selector: camViews.length ? { select: { mode: "dropdown", options: camViews.map((id) => ({ value: id, label: camName(id) })) } } : { entity: { domain: "button" } } }] : []),
          ...(on && isIntercom(sc) ? [{ name: "shortcut_target", label: "Target kiosk ID (from Intercom settings or http://<IP>:2324/api/fleet/identity)", selector: { text: {} } }] : []),
          ...(on && isCustomUrl(sc) ? [{ name: "shortcut_url", label: "URL (e.g. ks://intercom/echo-kitchen/video)", selector: { text: {} } }] : []),
          ...(!on ? [{ name: "entity", selector: { entity: {} } }] : []),
          { name: "name", ...(on ? { label: "Name (leave blank to use the name of the view)" } : {}), selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
          ...(how ? [{ name: "display", selector: { select: { mode: "dropdown", options: [{ value: "graph", label: "Graph" }, { value: "value", label: "Current value" }] } } }] : []),
        ],
        { ...item, ...(how ? { display: how } : {}), ...(ks.enabled ? { shortcut: on ? sc : undefined } : {}) },
        (v) => apply(v, on)
      );
    });
  }

  _step_navbar(body) {
    const n = this._config.navbar;
    const ks = this._config.kiosk_satellite;
    const shots = NAVBAR_SHOTS[this._config.device] || NAVBAR_SHOTS.echo_show_5;
    const grid = this._el("div", "tiles cols2", undefined, body);
    [
      [false, "Navbar", "A bar of buttons at the side to switch pages.", shots.on],
      [true, "No navbar", "Swipe left or right between pages instead.", shots.off],
    ].forEach(([hide, title, desc, src]) =>
      this._tile(grid, !!n.hide === hide, () => this._change((c) => (c.navbar.hide = hide), true), (t) => {
        const img = this._el("img", "shot", undefined, t);
        img.src = src;
        img.alt = title + " preview";
        this._el("div", "t", title, t);
        this._el("div", "d", desc, t);
      })
    );
    if (n.hide) {
      this._el("p", "note", "Swiping between pages needs the hass-swipe-navigation card from the Marketplace. If you use Kiosk Satellite on your Echo, you can enable swipe navigation there instead. The climate pop-up, the light shortcut and Kiosk Satellite shortcuts live in the navbar, so add the thermostat and light as Home cards instead.", body);
      return;
    }
    const light = this._el("div", "", undefined, body);
    light.style.marginTop = "16px";
    this._form(light, [{ name: "light_entity", selector: { entity: { domain: "light" } } }], n, (v) => this._change((c) => (c.navbar.light_entity = v.light_entity || "")));
    this._el("p", "note", "Adds a light button to the bottom of the navbar that switches this light on and off.", body);
    if (!ks.enabled) return;

    const head = this._el("h3", "", "Kiosk Satellite shortcuts", body);
    head.style.marginTop = "24px";
    this._el("p", "note", "Add buttons to the navbar that open one of Kiosk Satellite's own views.", body);
    const list = n.shortcuts || (n.shortcuts = []);
    const camViews = (extra) => [...new Set([...kioskEntities(this._hass, ksRef(ks)).buttons, extra].filter(Boolean))];
    const camName = (id) => ksCameraName(this._hass, id) || id;
    const isIntercom = (v) => v === "intercom_video" || v === "intercom_audio";
    const isCustomUrl = (v) => v === "custom_url";
    list.forEach((sc, i) => {
      const row = this._el("div", "cardbox", undefined, body);
      this._el("h3", "", `Shortcut ${i + 1}`, row);
      this._form(
        row,
        [
          { name: "view", label: "View", selector: { select: { mode: "dropdown", options: Object.entries(KS_SHORTCUTS).map(([value, label]) => ({ value, label })) } } },
          ...(sc.view === "cameras"
            ? [{ name: "shortcut_view", label: "Camera view to open", selector: camViews(sc.shortcut_view).length ? { select: { mode: "dropdown", options: camViews(sc.shortcut_view).map((id) => ({ value: id, label: camName(id) })) } } : { entity: { domain: "button" } } }]
            : []),
          ...(isIntercom(sc.view)
            ? [{ name: "shortcut_target", label: "Target kiosk ID (from Intercom settings or http://<IP>:2324/api/fleet/identity)", selector: { text: {} } }]
            : []),
          ...(isCustomUrl(sc.view)
            ? [{ name: "shortcut_url", label: "URL (e.g. ks://intercom/echo-kitchen/video)", selector: { text: {} } }]
            : []),
          { name: "name", label: "Label (leave blank to use the name of the view)", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
        ],
        sc,
        (v) => {
          if (v.view === "cameras" && !v.shortcut_view) v.shortcut_view = kioskEntities(this._hass, ksRef(ks)).buttons[0] || "";
          if (v.view !== "cameras") delete v.shortcut_view;
          if (!isIntercom(v.view)) delete v.shortcut_target;
          if (!isCustomUrl(v.view)) delete v.shortcut_url;
          const subChanged =
            (v.view === "cameras") !== (sc.view === "cameras") ||
            isIntercom(v.view) !== isIntercom(sc.view) ||
            isCustomUrl(v.view) !== isCustomUrl(sc.view);
          this._change(() => (list[i] = v), subChanged);
        }
      );
      this._button(row, "Remove", () => this._change(() => list.splice(i, 1), true), "btn small");
    });
    this._button(body, "Add shortcut", () => this._change(() => list.push({ view: "calendar", name: "", icon: "" }), true), "btn small");
  }

  _step_kiosk(body) {
    const k = this._config.kiosk;
    this._form(
      body,
      [{ name: "hide_header", selector: { boolean: {} } }, ...(k.hide_header ? [{ name: "header_users", selector: { text: {} } }] : [])],
      k,
      (v) => this._change((c) => Object.assign(c.kiosk, v), v.hide_header !== k.hide_header)
    );
    this._el("p", "note", "The header is only hidden on small screens like the Echo (a window narrower than 1000px), so it still shows when you open the dashboard on a desktop. Hiding it needs the kiosk-mode card from the Marketplace. If you use Kiosk Satellite on your Echo, you can hide the Home Assistant header there instead, and you can leave this off.", body);
  }

  _step_review(body) {
    const c = this._config;
    const row = (a, b) => {
      const r = this._el("div", "sum", undefined, body);
      this._el("span", "", a, r);
      this._el("span", "", b, r);
    };
    row("Device", DEVICES[c.device].label);
    row("Background", BACKGROUNDS[c.background].label);
    row("Kiosk Satellite", c.kiosk_satellite.enabled ? "Yes" + (KS_PAGES.filter((k) => ksChosen(c, k)).length ? " (built-in: " + KS_PAGES.filter((k) => ksChosen(c, k)).map((k) => PAGE_INFO[k].title).join(", ") + ")" : "") : "No");
    row("Pages", pageOrder(c).filter((k) => c.pages[k].enabled && (k !== "energy" || c.device === "echo_show_8")).map((k) => PAGE_INFO[k].title).join(", "));
    row("Hide header", c.kiosk.hide_header ? "Yes (on the Echo only)" : "No");
    row("Navbar", c.navbar.hide ? "Hidden (swipe between pages)" : [c.navbar.light_entity && "Light shortcut", c.kiosk_satellite.enabled && (c.navbar.shortcuts || []).length && `${c.navbar.shortcuts.length} Kiosk Satellite shortcut${c.navbar.shortcuts.length > 1 ? "s" : ""}`].filter(Boolean).join(", ") || "Shown");
    const steps = this._steps();
    steps.forEach((id, idx) => {
      const problem = id === "review" ? "" : this._validate(id);
      if (problem) this._button(body, `${STEP_INFO[id][0]}: ${problem}`, () => { this._error = ""; this._step = idx; this._render(); }, "btn small fix");
    });
    const missing = missingDependencies(c);
    if (missing.length) {
      this._el("p", "err", "Still missing: " + [...new Set(missing.map((m) => m.name))].join(", ") + ".", body);
    }
    const det = this._el("details", "", undefined, body);
    this._el("summary", "", "Advanced", det);
    this._form(det, [{ name: "dashboard_path", selector: { text: {} } }], c, (v) =>
      this._change((cfg) => (cfg.dashboard_path = v.dashboard_path || ""))
    );
    if (!this._standalone) {
      this._el("p", "note", "Use Save in the dashboard editor to apply these changes.", body);
    }
  }

  async _save() {
    try {
      const strategy = { type: STRATEGY_TYPE, ...this._config, configured: true };
      await this._hass.callWS({
        type: "lovelace/config/save",
        url_path: this._urlPath(),
        config: { strategy },
      });
      this._status = "Saved - reloading...";
      this._render();
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      this._status = "Save failed: " + (e?.message || e);
      this._render();
    }
  }
}
customElements.define("bedside-clock-editor", BedsideClockEditor);

// The setup card is the same element with a different tag so HA can place it in a view.
class BedsideClockSetupCard extends BedsideClockEditor {}
customElements.define("bedside-clock-setup-card", BedsideClockSetupCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "bedside-clock-setup-card",
  name: "Echo Dashboard setup",
  description: "Configuration UI for The Stock Pot's Echo Dashboard strategy.",
});

console.info(`%c BEDSIDE-CLOCK %c v${VERSION} `, "background:#7f5539;color:#fff", "background:#ddd;color:#000");
