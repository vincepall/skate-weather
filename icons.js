// Crisp inline SVG icons (no external icon font required on mobile)

function svg(body, cls = "") {
  const classAttr = cls ? ` class="icon ${cls}"` : ` class="icon"`;
  return `<svg${classAttr} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const ICONS = {
  skateboard: (cls = "") =>
    svg(
      `<path d="M4 13h16"/><path d="M2 11l2 2"/><path d="M22 11l-2 2"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>`,
      cls
    ),
  locate: (cls = "") =>
    svg(
      `<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7" stroke-opacity="0.45"/>`,
      cls
    ),
  refresh: (cls = "") =>
    svg(
      `<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>`,
      cls
    ),
  settings: (cls = "") =>
    svg(
      `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`,
      cls
    ),
  back: (cls = "") => svg(`<path d="M19 12H5"/><polyline points="12 19 5 12 12 5"/>`, cls),
  plus: (cls = "") => svg(`<path d="M12 5v14M5 12h14"/>`, cls),
  trash: (cls = "") =>
    svg(
      `<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>`,
      cls
    ),
  check: (cls = "") => svg(`<polyline points="20 6 9 17 4 12"/>`, cls),
  chevronDown: (cls = "") => svg(`<polyline points="6 9 12 15 18 9"/>`, cls),
  chevronUp: (cls = "") => svg(`<polyline points="18 15 12 9 6 15"/>`, cls),
  clock: (cls = "") =>
    svg(`<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>`, cls),
  sunset: (cls = "") =>
    svg(
      `<path d="M12 10V4M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2"/><path d="M8 18a4 4 0 0 1 8 0"/>`,
      cls
    ),
  lightbulb: (cls = "") =>
    svg(
      `<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2z"/>`,
      cls
    ),
  sun: (cls = "") =>
    svg(
      `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`,
      cls
    ),
  partlyCloudy: (cls = "") =>
    svg(
      `<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>`,
      cls
    ),
  cloudy: (cls = "") =>
    svg(`<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z"/>`, cls),
  fog: (cls = "") =>
    svg(
      `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 17H7M17 21H9"/>`,
      cls
    ),
  rain: (cls = "") =>
    svg(
      `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v2M12 19v2M16 19v2"/>`,
      cls
    ),
  heavyRain: (cls = "") =>
    svg(
      `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 18l-1 4M12 18l-1 4M16 18l-1 4"/>`,
      cls
    ),
  snow: (cls = "") =>
    svg(
      `<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19h.01M12 20h.01M16 19h.01M10 17h.01M14 17h.01"/>`,
      cls
    ),
  storm: (cls = "") =>
    svg(
      `<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><polyline points="13 12 10 17 14 17 11 22"/>`,
      cls
    ),
  droplet: (cls = "") =>
    svg(`<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>`, cls),
  wind: (cls = "") =>
    svg(
      `<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>`,
      cls
    ),
  outdoor: (cls = "") =>
    svg(
      `<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>`,
      cls
    ),
  covered: (cls = "") =>
    svg(`<path d="M3 11l9-7 9 7"/><path d="M5 10v9M19 10v9M3 19h18"/>`, cls),
  indoor: (cls = "") =>
    svg(
      `<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>`,
      cls
    ),
  trophy: (cls = "") =>
    svg(
      `<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>`,
      cls
    ),
  info: (cls = "") =>
    svg(`<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>`, cls),
  search: (cls = "") =>
    svg(`<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>`, cls)
};

export function weatherIcon(key, cls = "") {
  switch (key) {
    case "clear":
      return ICONS.sun(cls);
    case "partly-cloudy":
      return ICONS.partlyCloudy(cls);
    case "cloudy":
      return ICONS.cloudy(cls);
    case "fog":
      return ICONS.fog(cls);
    case "rain":
      return ICONS.rain(cls);
    case "heavy-rain":
      return ICONS.heavyRain(cls);
    case "snow":
      return ICONS.snow(cls);
    case "storm":
      return ICONS.storm(cls);
    default:
      return ICONS.partlyCloudy(cls);
  }
}

export function groundIcon(ground, cls = "") {
  if (ground === "wet") return ICONS.heavyRain(cls);
  if (ground === "damp") return ICONS.droplet(cls);
  if (ground === "drying") return ICONS.partlyCloudy(cls);
  return ICONS.sun(cls);
}

export function spotTypeIcon(type, cls = "") {
  if (type === "indoor") return ICONS.indoor(cls);
  if (type === "covered") return ICONS.covered(cls);
  return ICONS.outdoor(cls);
}
