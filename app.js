const DATA_URL = "data.json";
const STORAGE_KEY = "miparada-unidades";
const FAVORITES_STORAGE_KEY = "miparada-paradas-favoritas";
const CURRENT_STOP = "Parada Centro";
const TICK_MS = 10_000;

const routesTableBody = document.querySelector("#routes-table-body");
const routesError = document.querySelector("#routes-error");
const routesEmpty = document.querySelector("#routes-empty");
const routeSearch = document.querySelector("#route-search");
const clearRouteSearch = document.querySelector("#clear-route-search");
const dailySummaryActiveUnits = document.querySelector("#daily-summary-active-units");
const dailySummaryRoutes = document.querySelector("#daily-summary-routes");
const dailySummaryNextArrival = document.querySelector("#daily-summary-next-arrival");
const dailySummaryNextRoute = document.querySelector("#daily-summary-next-route");
const dailySummaryFreeSeats = document.querySelector("#daily-summary-free-seats");
const arrivalsList = document.querySelector("#arrivals-list");
const arrivalsToggleButton = document.querySelector("#arrivals-toggle-button");
const unitForm = document.querySelector("#unit-form");
const routeSelect = document.querySelector("#route");
const formMessage = document.querySelector("#form-message");
const dashboardSearchForm = document.querySelector("#dashboard-search-form");
const dashboardSearchInput = document.querySelector("#dashboard-search-input");
const mapRouteSelect = document.querySelector("#map-route-select");
const mapRouteSummary = document.querySelector("#map-route-summary");
const mapRouteStatus = document.querySelector("#map-route-status");
const routeMap = document.querySelector("#route-map");
const mapDistanceLabel = document.querySelector("#map-distance-label");
const favoritesList = document.querySelector("#favorites-list");
const favoritesCount = document.querySelector("#favorites-count");
const favoritesError = document.querySelector("#favorites-error");
const favoritesEmpty = document.querySelector("#favorites-empty");
const downloadDailyReportButton = document.querySelector("#download-daily-report");
const arrivalsMessage = document.createElement("p");
arrivalsMessage.className = "message success-message";
arrivalsMessage.setAttribute("role", "status");
arrivalsMessage.setAttribute("aria-live", "polite");
arrivalsMessage.hidden = true;
arrivalsList.before(arrivalsMessage);
const arrivalNotifications = document.createElement("div");
arrivalNotifications.id = "arrival-notifications";
arrivalNotifications.className = "arrival-notifications";
arrivalNotifications.setAttribute("role", "region");
arrivalNotifications.setAttribute("aria-label", "Avisos de llegada");
arrivalNotifications.setAttribute("aria-live", "polite");
arrivalNotifications.setAttribute("aria-relevant", "additions");
document.body.append(arrivalNotifications);
const unitFields = {
  placa: { control: document.querySelector("#plate"), error: document.querySelector("#plate-error") },
  ruta: { control: routeSelect, error: document.querySelector("#route-error") },
  capacidad: { control: document.querySelector("#capacity"), error: document.querySelector("#capacity-error") },
  asientosDisponibles: { control: document.querySelector("#seats"), error: document.querySelector("#seats-error") },
  distanciaParada: { control: document.querySelector("#distance"), error: document.querySelector("#distance-error") }
};

let routes = [];
let units = [];
let stops = [];
let favoriteStopIds = new Set();
let expandedUnitPlate = null;
let selectedMapRouteNumber = null;
let dashboardQuery = "";
let showAllUnits = false;
let confirmationTimeout;
let arrivalsConfirmationTimeout;
const notifiedArrivals = new Set();

function showMessage(element, message, type) {
  window.clearTimeout(confirmationTimeout);
  element.textContent = message;
  element.className = `message ${type}-message`;
  element.hidden = false;
  if (type === "success") {
    confirmationTimeout = window.setTimeout(() => {
      element.hidden = true;
    }, 4000);
  }
}

function showArrivalsMessage(message, type) {
  window.clearTimeout(arrivalsConfirmationTimeout);
  arrivalsMessage.textContent = message;
  arrivalsMessage.className = `message ${type}-message`;
  arrivalsMessage.hidden = false;
  if (type === "success") {
    arrivalsConfirmationTimeout = window.setTimeout(() => {
      arrivalsMessage.hidden = true;
    }, 4000);
  }
}

function showArrivalNotification(unit, route) {
  if (notifiedArrivals.has(unit.placa)) {
    return;
  }
  notifiedArrivals.add(unit.placa);

  const notification = document.createElement("div");
  notification.className = "arrival-notification";
  notification.setAttribute("role", "status");
  const indicator = document.createElement("span");
  indicator.className = "arrival-notification-indicator";
  indicator.setAttribute("aria-hidden", "true");
  const message = document.createElement("span");
  message.textContent = `La Ruta ${route.numero} (${unit.placa}) llegó a ${CURRENT_STOP}`;
  notification.append(indicator, message);
  arrivalNotifications.append(notification);
  window.setTimeout(() => notification.remove(), 5000);
}

function clearFieldError(fieldName) {
  const field = unitFields[fieldName];
  field.control.removeAttribute("aria-invalid");
  field.error.textContent = "";
  field.error.hidden = true;
}

function clearFieldErrors() {
  Object.keys(unitFields).forEach(clearFieldError);
}

function showFieldErrors(errors) {
  Object.entries(errors).forEach(([fieldName, message]) => {
    const field = unitFields[fieldName];
    field.control.setAttribute("aria-invalid", "true");
    field.error.textContent = message;
    field.error.hidden = false;
  });
}

function makeCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value;
  return cell;
}

function normalizeText(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Busca una ruta usando siempre su número como valor numérico.
function findRouteByNumber(routeNumber) {
  return routes.find((route) => route.numero === Number(routeNumber));
}

// Comprueba el estado de servicio tras normalizar mayúsculas y acentos.
function isRouteInService(route) {
  return normalizeText(route.estado) === "en servicio";
}

function getUniqueStops(routeList) {
  const stopMap = new Map();
  routeList.forEach((route) => {
    route.paradas.forEach((name) => {
      const id = normalizeText(name);
      if (!stopMap.has(id)) {
        stopMap.set(id, { id, name, routeNumbers: [] });
      }
      const stop = stopMap.get(id);
      if (!stop.routeNumbers.includes(route.numero)) {
        stop.routeNumbers.push(route.numero);
      }
    });
  });
  return Array.from(stopMap.values());
}

function createSvgElement(tagName, attributes) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tagName);
  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, String(value));
  });
  return element;
}

function shortenStopName(name) {
  return name
    .replace("Terminal de Pasajeros Big Low Center, Valencia", "Terminal Big Low Center")
    .replace(/^Avenida /, "Av. ")
    .replace(/^Centro de /, "Centro ");
}

function getMapPoints(route) {
  const positions = [
    { x: 90, y: 430 },
    { x: 260, y: 365 },
    { x: 430, y: 315 },
    { x: 590, y: 250 },
    { x: 760, y: 185 },
    { x: 920, y: 110 }
  ];
  const lastPosition = Math.max(1, route.paradas.length - 1);
  return route.paradas.map((name, index) => {
    const positionIndex = Math.round((index / lastPosition) * (positions.length - 1));
    return { ...positions[positionIndex], name };
  });
}

function createMapSvg(route, points, nearestUnit) {
  const svg = createSvgElement("svg", {
    viewBox: "0 0 1000 560",
    preserveAspectRatio: "none",
    "aria-hidden": "true",
    focusable: "false"
  });
  const title = createSvgElement("title", {});
  title.textContent = `Mapa de la ruta ${route.numero}: ${route.nombre}`;
  svg.append(title);
  svg.append(createSvgElement("rect", { x: 0, y: 0, width: 1000, height: 560, class: "map-background" }));
  svg.append(createSvgElement("rect", { x: 730, y: 345, width: 210, height: 150, rx: 24, class: "map-park" }));
  svg.append(createSvgElement("rect", { x: 55, y: 55, width: 150, height: 125, rx: 20, class: "map-park" }));

  [75, 165, 265, 370, 480].forEach((y) => {
    svg.append(createSvgElement("line", { x1: 0, y1: y, x2: 1000, y2: y, class: "map-road" }));
  });
  [65, 225, 405, 600, 800, 965].forEach((x) => {
    svg.append(createSvgElement("line", { x1: x, y1: 0, x2: x, y2: 560, class: "map-road" }));
  });
  [120, 310, 505, 700, 890].forEach((y) => {
    svg.append(createSvgElement("line", { x1: 0, y1: y, x2: 1000, y2: y, class: "map-small-road" }));
  });

  const pointsText = points.map(({ x, y }) => `${x},${y}`).join(" ");
  svg.append(createSvgElement("polyline", { points: pointsText, class: "map-route-shadow" }));
  svg.append(createSvgElement("polyline", { points: pointsText, class: "map-route-line" }));

  points.forEach((point) => {
    const isCurrentStop = point.name === CURRENT_STOP;
    svg.append(createSvgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: isCurrentStop ? 12 : 10,
      class: `map-stop-halo${isCurrentStop ? " is-current" : ""}`
    }));
    svg.append(createSvgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: isCurrentStop ? 7 : 6,
      class: `map-stop-marker${isCurrentStop ? " is-current" : ""}`
    }));

    const textAnchor = point.x < 130 ? "start" : point.x > 870 ? "end" : "middle";
    const labelX = point.x < 130 ? point.x + 14 : point.x > 870 ? point.x - 14 : point.x;
    const labelY = point.y < 55 ? point.y + 24 : point.y - 17;
    const label = createSvgElement("text", {
      x: labelX,
      y: labelY,
      "text-anchor": textAnchor,
      class: "map-stop-label"
    });
    label.textContent = shortenStopName(point.name);
    svg.append(label);
  });

  const currentStopIndex = Math.max(1, route.paradas.indexOf(CURRENT_STOP));
  const busStart = points[currentStopIndex - 1];
  const busEnd = points[currentStopIndex] || points[points.length - 1];
  const distance = nearestUnit ? Number(nearestUnit.distanciaParada) : 1;
  const progress = Math.max(0.15, Math.min(0.85, 1 - distance / 5));
  const busX = busStart.x + (busEnd.x - busStart.x) * progress;
  const busY = busStart.y + (busEnd.y - busStart.y) * progress;
  const bus = createSvgElement("g", { class: "map-bus-marker", transform: `translate(${busX} ${busY})` });
  bus.append(
    createSvgElement("rect", { x: -19, y: -13, width: 38, height: 26, rx: 7, class: "map-bus-body" }),
    createSvgElement("rect", { x: -12, y: -8, width: 24, height: 8, rx: 2, class: "map-bus-window" }),
    createSvgElement("circle", { cx: -11, cy: 12, r: 3, class: "map-bus-wheel" }),
    createSvgElement("circle", { cx: 11, cy: 12, r: 3, class: "map-bus-wheel" })
  );
  svg.append(bus);

  const currentPoint = points.find((point) => point.name === CURRENT_STOP) || points[Math.floor(points.length / 2)];
  const locationX = Math.min(925, currentPoint.x + 35);
  const locationY = Math.min(500, currentPoint.y + 56);
  const location = createSvgElement("g", {
    class: "map-user-marker",
    transform: `translate(${locationX} ${locationY})`
  });
  location.append(
    createSvgElement("circle", { cx: 0, cy: 0, r: 19, class: "map-user-pulse" }),
    createSvgElement("circle", { cx: 0, cy: 0, r: 8, class: "map-user-dot" }),
    createSvgElement("rect", { x: -51, y: -51, width: 102, height: 25, rx: 8, class: "map-user-label-bg" })
  );
  const userLabel = createSvgElement("text", { x: 0, y: -34, class: "map-user-label" });
  userLabel.textContent = "Tú estás aquí";
  location.append(userLabel);
  svg.append(location);

  return svg;
}

function renderMapOptions() {
  mapRouteSelect.replaceChildren();
  routes.forEach((route) => {
    const option = new Option(`Ruta ${route.numero} · ${route.nombre}`, String(route.numero));
    mapRouteSelect.append(option);
  });
  const defaultRoute = routes.find((route) => isRouteInService(route)) || routes[0];
  selectedMapRouteNumber = defaultRoute ? defaultRoute.numero : null;
  if (selectedMapRouteNumber !== null) {
    mapRouteSelect.value = String(selectedMapRouteNumber);
  }
}

function renderMap() {
  const route = findRouteByNumber(selectedMapRouteNumber);
  if (!route) {
    return;
  }

  const points = getMapPoints(route);
  const routeUnits = units
    .filter((unit) => Number(unit.ruta) === route.numero)
    .sort((first, second) => first.distanciaParada - second.distanciaParada);
  const nearestUnit = routeUnits[0];
  const inService = isRouteInService(route);
  mapRouteSelect.value = String(route.numero);
  mapRouteSummary.textContent = `Ruta ${route.numero} · ${route.origen} – ${route.destino}`;
  mapRouteStatus.textContent = inService ? "En servicio" : "Fuera de servicio";
  mapRouteStatus.className = `map-live-status ${inService ? "is-active" : "is-inactive"}`;
  routeMap.setAttribute(
    "aria-label",
    `Mapa simulado de la ruta ${route.numero} con las paradas ${route.paradas.join(", ")}. Incluye un autobús en recorrido y el marcador Tú estás aquí.`
  );
  routeMap.replaceChildren(createMapSvg(route, points, nearestUnit));

  const distanceIcon = mapDistanceLabel.querySelector(".legend-distance");
  const distanceText = nearestUnit
    ? `Unidad ${nearestUnit.placa}: ${Number(nearestUnit.distanciaParada).toLocaleString("es-VE", { maximumFractionDigits: 1 })} km de Parada Centro`
    : "Sin unidades registradas en esta ruta";
  mapDistanceLabel.replaceChildren(distanceIcon, document.createTextNode(distanceText));
}

function createFavoriteIcon(type, isFavorite = false) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.8");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");

  if (type === "star") {
    icon.setAttribute("class", `favorite-star${isFavorite ? " is-favorite" : ""}`);
    const star = document.createElementNS("http://www.w3.org/2000/svg", "path");
    star.setAttribute("d", "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z");
    icon.append(star);
  } else {
    icon.setAttribute("class", "favorite-pin-icon");
    const pin = document.createElementNS("http://www.w3.org/2000/svg", "path");
    pin.setAttribute("d", "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z");
    const center = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    center.setAttribute("cx", "12");
    center.setAttribute("cy", "10");
    center.setAttribute("r", "2.5");
    icon.append(pin, center);
  }
  return icon;
}

function renderFavorites() {
  favoritesList.replaceChildren();
  favoritesCount.textContent = `${favoriteStopIds.size} guardadas`;
  favoritesEmpty.hidden = stops.length !== 0;

  stops.forEach((stop) => {
    const isFavorite = favoriteStopIds.has(stop.id);
    const favoriteStopItem = document.createElement("li");
    favoriteStopItem.className = "favorite-item";

    const pin = document.createElement("span");
    pin.className = "favorite-pin";
    pin.append(createFavoriteIcon("pin"));

    const details = document.createElement("div");
    details.className = "favorite-details";
    const name = document.createElement("p");
    name.className = "favorite-stop-name";
    name.textContent = stop.name;
    const routesText = document.createElement("p");
    routesText.className = "favorite-stop-routes";
    routesText.textContent = `Rutas ${stop.routeNumbers.join(", ")}`;
    details.append(name, routesText);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "favorite-toggle";
    toggle.dataset.stopId = stop.id;
    toggle.setAttribute("aria-pressed", String(isFavorite));
    toggle.setAttribute(
      "aria-label",
      isFavorite ? `Quitar ${stop.name} de favoritos` : `Agregar ${stop.name} a favoritos`
    );
    toggle.append(createFavoriteIcon("star", isFavorite));

    favoriteStopItem.append(pin, details, toggle);
    favoritesList.append(favoriteStopItem);
  });
}

function matchesDashboardQuery(unit, route) {
  const query = normalizeText(dashboardQuery).replace(/^ruta\s*/, "");
  if (!query) {
    return true;
  }
  const numericQuery = query.replace(/^0+(?=\d)/, "");
  const routeNumber = String(route.numero);
  const searchableFields = [route.nombre, unit.placa, ...route.paradas];
  return routeNumber.includes(query)
    || routeNumber.includes(numericQuery)
    || searchableFields.some((value) => normalizeText(value).includes(query));
}

function updateMapForSearch() {
  const query = normalizeText(dashboardQuery).replace(/^ruta\s*/, "");
  if (!query) {
    return;
  }
  const numericQuery = query.replace(/^0+(?=\d)/, "");
  const matchingRoute = routes.find((route) => {
    const routeNumber = String(route.numero);
    return routeNumber.includes(query)
      || routeNumber.includes(numericQuery)
      || route.paradas.some((stop) => normalizeText(stop).includes(query))
      || normalizeText(route.nombre).includes(query);
  });
  if (matchingRoute && matchingRoute.numero !== selectedMapRouteNumber) {
    selectedMapRouteNumber = matchingRoute.numero;
    renderMap();
  }
}

function readFavoriteStopIds() {
  const savedFavorites = localStorage.getItem(FAVORITES_STORAGE_KEY);
  if (savedFavorites === null) {
    return new Set();
  }
  const parsedFavorites = JSON.parse(savedFavorites);
  if (!Array.isArray(parsedFavorites) || parsedFavorites.some((id) => typeof id !== "string")) {
    throw new Error("La lista guardada de paradas favoritas no tiene un formato válido.");
  }
  const availableIds = new Set(stops.map((stop) => stop.id));
  return new Set(parsedFavorites.filter((id) => availableIds.has(id)));
}

function renderRoutes() {
  const query = normalizeText(routeSearch.value).replace(/^ruta\s*/, "");
  const filteredRoutes = routes.filter((route) => {
    const routeNumber = normalizeText(String(route.numero));
    const numericQuery = query.replace(/^0+(?=\d)/, "");
    return routeNumber.includes(query) || routeNumber.includes(numericQuery) || normalizeText(route.nombre).includes(query);
  });

  routesTableBody.replaceChildren();
  routesEmpty.hidden = filteredRoutes.length !== 0;
  if (filteredRoutes.length === 0) {
    routesEmpty.textContent = routes.length
      ? `No se encontraron rutas para "${routeSearch.value.trim()}".`
      : "No hay rutas disponibles.";
  }

  filteredRoutes.forEach((route) => {
    const row = document.createElement("tr");
    const numberCell = document.createElement("th");
    numberCell.scope = "row";
    const numberBadge = document.createElement("span");
    numberBadge.className = "route-number";
    numberBadge.textContent = route.numero;
    numberCell.append(numberBadge);

    const statusCell = document.createElement("td");
    const inService = isRouteInService(route);
    const statusBadge = document.createElement("span");
    statusBadge.className = `route-status ${inService ? "is-active" : "is-inactive"}`;
    const statusDot = document.createElement("span");
    statusDot.className = "route-status-dot";
    statusDot.setAttribute("aria-hidden", "true");
    statusBadge.append(statusDot, document.createTextNode(inService ? "En servicio" : "Fuera de servicio"));
    statusCell.append(statusBadge);

    row.append(
      numberCell,
      makeCell(route.origen),
      makeCell(route.destino),
      makeCell(route.horario),
      statusCell
    );
    routesTableBody.append(row);
  });
}

function renderRouteOptions() {
  routeSelect.replaceChildren(new Option("Selecciona una ruta", ""));
  routes.forEach((route) => {
    const unavailableLabel = isRouteInService(route) ? "" : " · Fuera de servicio";
    routeSelect.append(new Option(`${route.numero} · ${route.nombre}${unavailableLabel}`, String(route.numero)));
  });
}

function getArrivalMinutes(unit, route) {
  return Math.max(0, Math.ceil((unit.distanciaParada / route.velocidadPromedio) * 60));
}

function getSeatStatus(unit) {
  const seatRatio = unit.capacidad > 0 ? unit.asientosDisponibles / unit.capacidad : 0;
  if (unit.asientosDisponibles === 0) {
    return { level: "low", label: "Unidad llena" };
  }
  if (seatRatio <= 0.1) {
    return { level: "low", label: "Casi lleno" };
  }
  if (seatRatio <= 0.5) {
    return { level: "medium", label: "Pocos asientos" };
  }
  return { level: "high", label: "Muchos asientos" };
}

function createStopList(route) {
  const list = document.createElement("ol");
  list.className = "route-stops";

  route.paradas.forEach((stop) => {
    const isCurrentStop = stop === CURRENT_STOP;
    const routeStopItem = document.createElement("li");
    routeStopItem.className = `route-stop${isCurrentStop ? " is-current-stop" : ""}`;

    const timeline = document.createElement("span");
    timeline.className = "stop-timeline";
    timeline.setAttribute("aria-hidden", "true");
    const marker = document.createElement("span");
    marker.className = "stop-marker";
    timeline.append(marker);

    const label = document.createElement("span");
    label.className = "stop-label";
    label.append(document.createTextNode(stop));
    if (isCurrentStop) {
      const currentStopBadge = document.createElement("span");
      currentStopBadge.className = "current-stop-badge";
      currentStopBadge.textContent = "Tu parada";
      label.append(currentStopBadge);
    }

    routeStopItem.append(timeline, label);
    list.append(routeStopItem);
  });

  return list;
}

// Agrupa la ruta y la placa tal como aparecen en la cabecera de la tarjeta.
function createArrivalHeading(unit, route) {
  const heading = document.createDocumentFragment();
  const cardHeading = document.createElement("span");
  cardHeading.className = "arrival-card-heading";
  const routeBadge = document.createElement("span");
  routeBadge.className = "arrival-route-badge";
  routeBadge.textContent = `Ruta ${route.numero}`;
  const chevron = document.createElement("span");
  chevron.className = "arrival-chevron";
  chevron.setAttribute("aria-hidden", "true");
  cardHeading.append(routeBadge, chevron);

  const plate = document.createElement("span");
  plate.className = "arrival-plate";
  plate.textContent = unit.placa;
  heading.append(cardHeading, plate);
  return heading;
}

// Renderiza el ETA o el distintivo para las unidades que ya llegaron.
function createArrivalTime(unit) {
  const arrivalTime = document.createElement("span");
  arrivalTime.className = "arrival-time";
  arrivalTime.setAttribute("aria-live", "polite");
  arrivalTime.setAttribute("aria-atomic", "true");
  if (unit.minutosRestantes > 0) {
    const minutes = document.createElement("span");
    minutes.className = "arrival-minutes";
    minutes.textContent = unit.minutosRestantes;
    const unitLabel = document.createElement("span");
    unitLabel.className = "arrival-minute-label";
    unitLabel.textContent = "min";
    arrivalTime.append(minutes, unitLabel);
  } else {
    const arrivedBadge = document.createElement("span");
    arrivedBadge.className = "arrived-badge";
    const arrivedIndicator = document.createElement("span");
    arrivedIndicator.className = "arrived-indicator";
    arrivedIndicator.setAttribute("aria-hidden", "true");
    arrivedBadge.append(arrivedIndicator, document.createTextNode("¡Ya llegó!"));
    arrivalTime.append(arrivedBadge);
  }
  return arrivalTime;
}

// Presenta la cantidad de asientos y su indicador de disponibilidad.
function createSeatInfo(unit, seatStatus) {
  const seats = document.createElement("span");
  seats.className = "arrival-seats";
  const seatDot = document.createElement("span");
  seatDot.className = `seat-dot seat-${seatStatus.level}`;
  seatDot.setAttribute("aria-hidden", "true");
  const seatCount = document.createElement("span");
  seatCount.textContent = `${unit.asientosDisponibles} asientos`;
  const seatLabel = document.createElement("span");
  seatLabel.className = `seat-label seat-label-${seatStatus.level}`;
  seatLabel.textContent = seatStatus.label;
  seats.append(seatDot, seatCount, seatLabel);
  return seats;
}

// Construye el botón de eliminación reservado para las unidades registradas por el usuario.
function createDeleteUnitButton(unit) {
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "delete-unit-button";
  deleteButton.dataset.plate = unit.placa;
  deleteButton.textContent = "Eliminar unidad";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "16");
  icon.setAttribute("height", "16");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.8");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");
  const iconPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  iconPath.setAttribute("d", "M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v6m4-6v6");
  icon.append(iconPath);
  deleteButton.prepend(icon);
  return deleteButton;
}

// Arma el recorrido expandible y, si corresponde, agrega la acción de eliminación.
function createRouteDetails(unit, route, panelId, expanded) {
  const details = document.createElement("div");
  details.id = panelId;
  details.className = "route-details";
  details.hidden = !expanded;
  const title = document.createElement("p");
  title.className = "route-details-title";
  title.textContent = `Recorrido: ${route.nombre}`;
  details.append(title, createStopList(route));
  if (!unit.fromDataFile) {
    details.append(createDeleteUnitButton(unit));
  }
  return details;
}

// Compone la tarjeta y conecta sus secciones con el estado actual de la unidad.
function createArrivalCard(unit, route) {
  const expanded = expandedUnitPlate === unit.placa;
  const panelId = `route-stops-${unit.placa.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const seatStatus = getSeatStatus(unit);
  const arrivalCardItem = document.createElement("li");
  const arrived = unit.minutosRestantes === 0;
  arrivalCardItem.className = `arrival-card${expanded ? " is-expanded" : ""}${seatStatus.level === "low" ? " is-low-seats" : ""}${arrived ? " is-arrived" : ""}`;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "arrival-toggle";
  toggle.dataset.plate = unit.placa;
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.setAttribute("aria-controls", panelId);
  toggle.append(
    createArrivalHeading(unit, route),
    createArrivalTime(unit),
    createSeatInfo(unit, seatStatus)
  );

  arrivalCardItem.append(toggle, createRouteDetails(unit, route, panelId, expanded));

  return arrivalCardItem;
}

function deleteUserUnit(plate) {
  const hasUserUnit = units.some((unit) => !unit.fromDataFile && normalizePlate(unit.placa) === plate);
  if (!hasUserUnit) {
    return;
  }

  const updatedUnits = units.filter((unit) => unit.fromDataFile || normalizePlate(unit.placa) !== plate);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getStoredUnits(updatedUnits)));
  } catch (error) {
    showArrivalsMessage(`No se pudo eliminar la unidad: ${error.message}`, "error");
    return;
  }

  units = updatedUnits;
  notifiedArrivals.delete(plate);
  if (expandedUnitPlate === plate) {
    expandedUnitPlate = null;
  }
  renderUnits();
  showArrivalsMessage(`Unidad ${plate} eliminada.`, "success");
  arrivalsList.querySelector(".arrival-toggle")?.focus({ preventScroll: true });
}

// Calcula las métricas diarias usando solo unidades de rutas activas.
function calculateDailySummary() {
  const activeUnits = units
    .map((unit) => ({ unit, route: findRouteByNumber(unit.ruta) }))
    .filter((unitWithRoute) => unitWithRoute.route && isRouteInService(unitWithRoute.route));
  const closestArrival = activeUnits
    .slice()
    .sort((firstUnit, secondUnit) => firstUnit.unit.minutosRestantes - secondUnit.unit.minutosRestantes)[0];
  const activeRouteCount = routes.filter(isRouteInService).length;

  return {
    activeUnitCount: activeUnits.length,
    activeRouteCount,
    totalRouteCount: routes.length,
    closestArrival,
    freeSeatCount: activeUnits.reduce((total, { unit }) => total + Number(unit.asientosDisponibles), 0)
  };
}

// Actualiza los indicadores del resumen con texto seguro para la interfaz.
function renderDailySummary() {
  const summary = calculateDailySummary();
  dailySummaryActiveUnits.textContent = String(summary.activeUnitCount);
  dailySummaryRoutes.textContent = `${summary.activeRouteCount} de ${summary.totalRouteCount}`;
  dailySummaryFreeSeats.textContent = String(summary.freeSeatCount);

  if (!summary.closestArrival) {
    dailySummaryNextArrival.textContent = "—";
    dailySummaryNextRoute.textContent = "Sin unidades activas";
    return;
  }

  const { unit, route } = summary.closestArrival;
  dailySummaryNextArrival.textContent = unit.minutosRestantes === 0
    ? "¡Ya llegó!"
    : `${unit.minutosRestantes} min`;
  dailySummaryNextRoute.textContent = `Ruta ${route.numero} · ${unit.placa}`;
}

// Genera y descarga un CSV con las unidades activas ordenadas por tiempo de llegada.
function exportDailyReport() {
  const activeUnits = units
    .map((unit) => ({ unit, route: findRouteByNumber(unit.ruta) }))
    .filter((unitWithRoute) => unitWithRoute.route && isRouteInService(unitWithRoute.route))
    .sort((firstUnit, secondUnit) => firstUnit.unit.minutosRestantes - secondUnit.unit.minutosRestantes);
  const headers = [
    "Placa",
    "Ruta",
    "Nombre de la ruta",
    "Capacidad",
    "Asientos disponibles",
    "Ocupación (%)",
    "Distancia (km)",
    "Minutos para llegar",
    "Estado de asientos"
  ];
  const rows = activeUnits.map(({ unit, route }) => [
    unit.placa,
    route.numero,
    route.nombre,
    unit.capacidad,
    unit.asientosDisponibles,
    unit.capacidad > 0
      ? Math.round(((unit.capacidad - unit.asientosDisponibles) / unit.capacidad) * 100)
      : 0,
    unit.distanciaParada,
    unit.minutosRestantes,
    getSeatStatus(unit).label
  ]);
  const freeSeatTotal = activeUnits.reduce((total, { unit }) => total + Number(unit.asientosDisponibles), 0);
  rows.push([`Totales (${activeUnits.length} unidades)`, "", "", "", freeSeatTotal, "", "", "", ""]);

  const escapeCsvValue = (value) => {
    const text = String(value);
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvValue).join(";"))
    .join("\r\n");
  const currentDate = new Date();
  const dateParts = [
    currentDate.getFullYear(),
    String(currentDate.getMonth() + 1).padStart(2, "0"),
    String(currentDate.getDate()).padStart(2, "0")
  ];
  const filename = `miparada-reporte-${dateParts.join("-")}.csv`;
  const downloadLink = document.createElement("a");
  const reportUrl = URL.createObjectURL(new Blob(["\uFEFF", csvContent], { type: "text/csv;charset=utf-8" }));
  downloadLink.href = reportUrl;
  downloadLink.download = filename;
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(reportUrl), 1000);
}

function renderUnits() {
  renderDailySummary();
  const focusedToggle = document.activeElement instanceof HTMLElement && document.activeElement.matches(".arrival-toggle")
    ? document.activeElement.dataset.plate
    : null;
  arrivalsList.replaceChildren();

  const sortedUnits = units
    .map((unit) => ({
      unit,
      route: findRouteByNumber(unit.ruta)
    }))
    .filter((unitWithRoute) => unitWithRoute.route && isRouteInService(unitWithRoute.route) && matchesDashboardQuery(unitWithRoute.unit, unitWithRoute.route))
    .sort((firstUnit, secondUnit) => firstUnit.unit.minutosRestantes - secondUnit.unit.minutosRestantes);
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  if (sortedUnits.length <= 5) {
    showAllUnits = false;
  }
  const visibleUnits = isMobile && !showAllUnits ? sortedUnits.slice(0, 5) : sortedUnits;
  const hiddenUnitCount = sortedUnits.length - visibleUnits.length;
  arrivalsToggleButton.hidden = !isMobile || sortedUnits.length <= 5;
  arrivalsToggleButton.textContent = showAllUnits
    ? "Ver menos"
    : `Ver más unidades (${hiddenUnitCount})`;
  arrivalsToggleButton.setAttribute("aria-expanded", String(showAllUnits));

  if (sortedUnits.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.className = "empty-state";
    emptyMessage.textContent = dashboardQuery
      ? `No hay llegadas para "${dashboardQuery.trim()}".`
      : "No hay unidades registradas para mostrar.";
    arrivalsList.append(emptyMessage);
    return;
  }

  visibleUnits.forEach(({ unit, route }) => {
    arrivalsList.append(createArrivalCard(unit, route));
  });

  if (focusedToggle) {
    const restoredToggle = Array.from(arrivalsList.querySelectorAll(".arrival-toggle"))
      .find((toggle) => toggle.dataset.plate === focusedToggle);
    restoredToggle?.focus({ preventScroll: true });
  }
}

function startArrivalCountdown() {
  window.setInterval(() => {
    units = units.map((unit) => {
      const minutosRestantes = Math.max(0, unit.minutosRestantes - 1);
      if (unit.minutosRestantes > 0 && minutosRestantes === 0) {
        const route = findRouteByNumber(unit.ruta);
        if (route && isRouteInService(route)) {
          showArrivalNotification(unit, route);
        }
      }
      return { ...unit, minutosRestantes };
    });
    renderUnits();
  }, TICK_MS);
}

function readSavedUnits() {
  const savedUnits = localStorage.getItem(STORAGE_KEY);
  if (savedUnits === null) {
    return [];
  }

  const parsedUnits = JSON.parse(savedUnits);
  if (!Array.isArray(parsedUnits)) {
    throw new Error("Los datos guardados de unidades no tienen un formato válido.");
  }
  return parsedUnits;
}

function normalizePlate(plate) {
  return plate.trim().toUpperCase();
}

// Conserva los valores originales para detectar campos vacíos antes de convertirlos.
function readUnitForm() {
  const formData = new FormData(unitForm);
  return {
    placa: String(formData.get("placa") || ""),
    ruta: String(formData.get("ruta") || ""),
    capacidad: String(formData.get("capacidad") || ""),
    asientosDisponibles: String(formData.get("asientosDisponibles") || ""),
    distanciaParada: String(formData.get("distanciaParada") || "")
  };
}

// Devuelve errores de los campos que no tienen un valor ingresado.
function findEmptyFields(rawUnit) {
  return Object.fromEntries(
    Object.entries(rawUnit)
      .filter(([, value]) => value.trim() === "")
      .map(([fieldName]) => [fieldName, "Completa este campo."])
  );
}

// Convierte y normaliza los valores del formulario al modelo de una unidad.
function buildUnitFromForm(rawUnit) {
  return {
    placa: normalizePlate(rawUnit.placa),
    ruta: Number(rawUnit.ruta),
    capacidad: Number(rawUnit.capacidad),
    asientosDisponibles: Number(rawUnit.asientosDisponibles),
    distanciaParada: Number(rawUnit.distanciaParada)
  };
}

// Añade a la unidad el ETA calculado según la velocidad de su ruta.
function buildUnitWithArrival(unit) {
  const route = findRouteByNumber(unit.ruta);
  return {
    ...unit,
    minutosRestantes: getArrivalMinutes(unit, route)
  };
}

// Muestra los errores del formulario y enfoca el primer campo inválido.
function showUnitFormErrors(errors) {
  showFieldErrors(errors);
  unitFields[Object.keys(errors)[0]].control.focus();
}

// Aplica las reglas de negocio a la unidad antes de guardarla.
function validateUnit(unit) {
  const errors = {};
  if (!/^[A-Za-z0-9]{6,7}$/.test(unit.placa)) {
    errors.placa = "La placa debe tener entre 6 y 7 letras o números, sin símbolos.";
  }
  if (!Number.isInteger(unit.capacidad) || unit.capacidad <= 0) {
    errors.capacidad = "La capacidad debe ser un número entero mayor que 0.";
  } else if (unit.capacidad > 100) {
    errors.capacidad = "La capacidad no puede ser mayor que 100.";
  }
  if (!Number.isInteger(unit.asientosDisponibles) || unit.asientosDisponibles < 0 || unit.asientosDisponibles > unit.capacidad) {
    errors.asientosDisponibles = "Los asientos deben estar entre 0 y la capacidad de la unidad.";
  }
  if (!Number.isFinite(unit.distanciaParada) || unit.distanciaParada <= 0) {
    errors.distanciaParada = "La distancia debe ser un número mayor que 0.";
  } else if (unit.distanciaParada > 50) {
    errors.distanciaParada = "La distancia no puede ser mayor que 50 km.";
  }
  const route = findRouteByNumber(unit.ruta);
  if (!route) {
    errors.ruta = "Selecciona una ruta válida.";
  } else if (!isRouteInService(route)) {
    errors.ruta = "No se puede registrar una unidad en una ruta fuera de servicio.";
  }
  if (!errors.placa && units.some((existingUnit) => normalizePlate(existingUnit.placa) === unit.placa)) {
    errors.placa = "Ya hay una unidad registrada con esa placa.";
  }
  return errors;
}

function getStoredUnits(unitsToSave) {
  return unitsToSave
    .filter((unit) => !unit.fromDataFile)
    .map(({ placa, ruta, capacidad, asientosDisponibles, distanciaParada }) => ({
      placa,
      ruta,
      capacidad,
      asientosDisponibles,
      distanciaParada
    }));
}

// Persiste la unidad y actualiza el estado en memoria tras guardar correctamente.
function saveNewUnit(unitWithArrival) {
  const updatedUnits = [...units, unitWithArrival];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getStoredUnits(updatedUnits)));
  units = updatedUnits;
  notifiedArrivals.delete(unitWithArrival.placa);
}

// Coordina validaciones, persistencia y actualización de la interfaz del formulario.
function handleUnitFormSubmit(event) {
  event.preventDefault();
  clearFieldErrors();
  formMessage.hidden = true;

  const rawUnit = readUnitForm();
  const emptyErrors = findEmptyFields(rawUnit);
  if (Object.keys(emptyErrors).length > 0) {
    showUnitFormErrors(emptyErrors);
    return;
  }

  const newUnit = buildUnitFromForm(rawUnit);
  const errors = validateUnit(newUnit);
  if (Object.keys(errors).length > 0) {
    showUnitFormErrors(errors);
    return;
  }

  const unitWithArrival = buildUnitWithArrival(newUnit);
  try {
    saveNewUnit(unitWithArrival);
    dashboardQuery = "";
    dashboardSearchInput.value = "";
    renderUnits();
    unitForm.reset();
    showMessage(formMessage, "Unidad registrada correctamente.", "success");
  } catch (error) {
    showMessage(formMessage, `No se pudo guardar la unidad en este navegador: ${error.message}`, "error");
  }
}

routeSearch.addEventListener("input", () => {
  clearRouteSearch.hidden = routeSearch.value.trim() === "";
  renderRoutes();
});

dashboardSearchInput.addEventListener("input", () => {
  dashboardQuery = dashboardSearchInput.value;
  renderUnits();
  updateMapForSearch();
});

arrivalsToggleButton.addEventListener("click", () => {
  showAllUnits = !showAllUnits;
  renderUnits();
});

window.matchMedia("(max-width: 767px)").addEventListener("change", () => {
  showAllUnits = false;
  renderUnits();
});

downloadDailyReportButton.addEventListener("click", exportDailyReport);

dashboardSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  document.querySelector("#llegadas").scrollIntoView({ behavior: "smooth", block: "start" });
});

mapRouteSelect.addEventListener("change", () => {
  selectedMapRouteNumber = Number(mapRouteSelect.value);
  renderMap();
});

favoritesList.addEventListener("click", (event) => {
  const toggle = event.target.closest(".favorite-toggle");
  if (!toggle) {
    return;
  }
  const nextFavorites = new Set(favoriteStopIds);
  if (nextFavorites.has(toggle.dataset.stopId)) {
    nextFavorites.delete(toggle.dataset.stopId);
  } else {
    nextFavorites.add(toggle.dataset.stopId);
  }

  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(nextFavorites)));
    favoriteStopIds = nextFavorites;
    favoritesError.hidden = true;
    renderFavorites();
  } catch (error) {
    showMessage(favoritesError, `No se pudo guardar la parada favorita: ${error.message}`, "error");
  }
});

clearRouteSearch.addEventListener("click", () => {
  routeSearch.value = "";
  clearRouteSearch.hidden = true;
  renderRoutes();
  routeSearch.focus();
});

Object.entries(unitFields).forEach(([fieldName, field]) => {
  const eventName = field.control.tagName === "SELECT" ? "change" : "input";
  field.control.addEventListener(eventName, () => {
    clearFieldError(fieldName);
    if (fieldName === "capacidad") {
      clearFieldError("asientosDisponibles");
    }
    formMessage.hidden = true;
  });
});

arrivalsList.addEventListener("click", (event) => {
  const deleteButton = event.target.closest(".delete-unit-button");
  if (deleteButton) {
    event.preventDefault();
    event.stopPropagation();
    deleteUserUnit(deleteButton.dataset.plate);
    return;
  }

  const toggle = event.target.closest(".arrival-toggle");
  if (!toggle) {
    return;
  }
  expandedUnitPlate = expandedUnitPlate === toggle.dataset.plate ? null : toggle.dataset.plate;
  renderUnits();
});

unitForm.addEventListener("submit", handleUnitFormSubmit);

async function initialize() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`No se pudo cargar data.json (HTTP ${response.status}).`);
    }

    const projectData = await response.json();
    if (!Array.isArray(projectData.rutas) || !Array.isArray(projectData.unidades)) {
      throw new Error("data.json debe contener las listas 'rutas' y 'unidades'.");
    }
    if (projectData.rutas.some((route) => !Array.isArray(route.paradas) || !route.paradas.includes(CURRENT_STOP))) {
      throw new Error(`Cada ruta debe tener una lista de paradas que incluya "${CURRENT_STOP}".`);
    }

    routes = projectData.rutas;
    stops = getUniqueStops(routes);
    renderRouteOptions();
    renderMapOptions();
    const baseUnits = projectData.unidades.map((unit) => ({ ...unit, fromDataFile: true }));
    let savedUnits = [];
    try {
      savedUnits = readSavedUnits();
    } catch (error) {
      showMessage(formMessage, `No se pudieron leer las unidades guardadas: ${error.message}`, "error");
    }
    try {
      favoriteStopIds = readFavoriteStopIds();
    } catch (error) {
      favoriteStopIds = new Set();
      showMessage(favoritesError, `No se pudieron leer las paradas favoritas: ${error.message}`, "error");
    }
    units = [...baseUnits, ...savedUnits].map((unit) => {
      const route = findRouteByNumber(unit.ruta);
      return {
        ...unit,
        minutosRestantes: route ? getArrivalMinutes(unit, route) : 0
      };
    });

    renderRoutes();
    renderUnits();
    renderFavorites();
    renderMap();
    startArrivalCountdown();
  } catch (error) {
    showMessage(routesError, `No se pudieron cargar las rutas y unidades: ${error.message}`, "error");
    arrivalsList.replaceChildren();
    const errorItem = document.createElement("li");
    errorItem.className = "empty-state";
    errorItem.textContent = "No se pudieron cargar las próximas llegadas.";
    arrivalsList.append(errorItem);
  }
}

initialize();
