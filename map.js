const ANKADIVORY_COORDS = [-18.75, 47.45];

// Passe diese Pfade / URLs an deine eigenen Daten an:
const YEAR_IMAGES = {
    1985: {
        url: "assets/year_1985.png",
        bounds: [[-18.82, 47.38], [-18.68, 47.52]]
    },
    2006: {
        url: "assets/year_2006.png",
        bounds: [[-18.82, 47.38], [-18.68, 47.52]]
    },
    2026: {
        url: "assets/year_2026.png",
        bounds: [[-18.82, 47.38], [-18.68, 47.52]]
    }
};

// Eigenes Satellitenbild (z. B. lokale Datei oder externe URL / Release / Tile-URL)
const CUSTOM_SATELLITE_IMAGE_URL = "assets/custom_satellite.png";
const CUSTOM_SATELLITE_BOUNDS = [[-25.6, 43.2], [-11.9, 50.5]];

const GEOJSON_PATHS = {
    square: "data/window_landsat_satelliteimage.geojson",
    a0: "data/geoBoundaries-MDG-ADM0.geojson",
    a1: "data/geoBoundaries-MDG-ADM1.geojson",
    a2: "data/geoBoundaries-MDG-ADM2_simplified.geojson",
    a3: "data/geoBoundaries-MDG-ADM3_simplified.geojson"
};

function addNorthArrow(map) {
    const north = L.control({ position: "topright" });
    north.onAdd = function () {
        const div = L.DomUtil.create("div", "leaflet-north-arrow");
        div.innerHTML = "&#9650;<br>N";
        return div;
    };
    north.addTo(map);
}

function addScale(map) {
    L.control.scale({ position: "bottomright", imperial: false }).addTo(map);
}

function createOsmLayer() {
    return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors"
    });
}

function addYearToggle(map, onYearChange, defaultYear = 1985) {
    let activeLayer = null;

    function setYear(year) {
        if (activeLayer) {
            map.removeLayer(activeLayer);
        }
        const cfg = YEAR_IMAGES[year];
        if (cfg && cfg.url) {
            activeLayer = L.imageOverlay(cfg.url, cfg.bounds, { opacity: 0.85 }).addTo(map);
        }
        if (typeof onYearChange === "function") {
            onYearChange(year);
        }
    }

    const toggleControl = L.control({ position: "topleft" });
    toggleControl.onAdd = function () {
        const div = L.DomUtil.create("div", "leaflet-year-toggle");
        L.DomEvent.disableClickPropagation(div);

        const label = document.createElement("span");
        label.textContent = "Year:";
        div.appendChild(label);

        [1985, 2006, 2026].forEach((year) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = String(year);
            if (year === defaultYear) {
                btn.classList.add("active");
            }
            btn.addEventListener("click", () => {
                div.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
                btn.classList.add("active");
                setYear(year);
            });
            div.appendChild(btn);
        });

        return div;
    };
    toggleControl.addTo(map);

    setYear(defaultYear);
}

// 0. Framework Map (#map)
const frameworkMap = L.map("map").setView(ANKADIVORY_COORDS, 12);
createOsmLayer().addTo(frameworkMap);
addNorthArrow(frameworkMap);
addScale(frameworkMap);
addYearToggle(frameworkMap);

// 1. Administrative Map
const adminMap = L.map("admin-map").setView([-18.8792, 47.5079], 6);

// OpenStreetMap Tiles als Standard-Hintergrund der Administrative Map
const osmBase = createOsmLayer().addTo(adminMap);
const suggestedSatellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri"
    }
);
const customSatellite = L.imageOverlay(CUSTOM_SATELLITE_IMAGE_URL, CUSTOM_SATELLITE_BOUNDS);

const baseMaps = {
    "OpenStreetMap": osmBase,
    "Suggested Satellite (Esri)": suggestedSatellite,
    "Custom Satellite Image": customSatellite
};

const adminLayers = {
    a0: L.layerGroup().addTo(adminMap),
    a1: L.layerGroup(),
    a2: L.layerGroup(),
    a3: L.layerGroup()
};
const squareLayerGroup = L.layerGroup().addTo(adminMap);

function loadGeoJsonIntoGroup(url, group, styleOptions) {
    fetch(url)
        .then((res) => {
            if (!res.ok) throw new Error(`Failed to load ${url}`);
            return res.json();
        })
        .then((data) => {
            L.geoJSON(data, { style: styleOptions }).addTo(group);
        })
        .catch((err) => console.warn(err));
}

// Quadrat mit 50 % Opazität (fillOpacity: 0.5)
loadGeoJsonIntoGroup(GEOJSON_PATHS.square, squareLayerGroup, {
    color: "#d9534f",
    weight: 2,
    fillColor: "#d9534f",
    fillOpacity: 0.5
});

// Administrative Ebenen a0 -> a1 -> a2 -> a3
loadGeoJsonIntoGroup(GEOJSON_PATHS.a0, adminLayers.a0, { color: "#1A472A", weight: 2.5, fillOpacity: 0.05 });
loadGeoJsonIntoGroup(GEOJSON_PATHS.a1, adminLayers.a1, { color: "#2b6cb0", weight: 2, fillOpacity: 0.05 });
loadGeoJsonIntoGroup(GEOJSON_PATHS.a2, adminLayers.a2, { color: "#d69e2e", weight: 1.5, fillOpacity: 0.05 });
loadGeoJsonIntoGroup(GEOJSON_PATHS.a3, adminLayers.a3, { color: "#805ad5", weight: 1, fillOpacity: 0.05 });

let activeBaseMapName = "OpenStreetMap";
adminMap.on("baselayerchange", (e) => {
    activeBaseMapName = e.name;
    updateLegend();
});

function updateAdminLevelByZoom() {
    const z = adminMap.getZoom();
    let targetKey = "a0";
    if (z >= 10) {
        targetKey = "a3";
    } else if (z >= 8) {
        targetKey = "a2";
    } else if (z >= 7) {
        targetKey = "a1";
    }

    Object.entries(adminLayers).forEach(([key, layer]) => {
        if (key === targetKey) {
            if (!adminMap.hasLayer(layer)) adminMap.addLayer(layer);
        } else if (adminMap.hasLayer(layer)) {
            adminMap.removeLayer(layer);
        }
    });
}

adminMap.on("zoomend", updateAdminLevelByZoom);
updateAdminLevelByZoom();

addNorthArrow(adminMap);
addScale(adminMap);
L.control.layers(baseMaps, null, { position: "topleft" }).addTo(adminMap);

const legendControl = L.control({ position: "bottomleft" });
let legendDiv = null;

function updateLegend() {
    if (!legendDiv) return;
    legendDiv.innerHTML = `
        <strong>Legend</strong><br>
        Base map: <span>${activeBaseMapName}</span><br>
        GeoJSONs:
        <ul style="margin:4px 0 0 16px; padding:0;">
            <li>window_landsat_satelliteimage.geojson (50% opacity)</li>
            <li>geoBoundaries-MDG-ADM0.geojson</li>
            <li>geoBoundaries-MDG-ADM1.geojson</li>
            <li>geoBoundaries-MDG-ADM2_simplified.geojson</li>
            <li>geoBoundaries-MDG-ADM3_simplified.geojson</li>
        </ul>
    `;
}

legendControl.onAdd = function () {
    legendDiv = L.DomUtil.create("div", "leaflet-map-legend");
    updateLegend();
    return legendDiv;
};
legendControl.addTo(adminMap);

// 2. Urbanisation Map
const urbanisationMap = L.map("urbanisation-map").setView(ANKADIVORY_COORDS, 13);
createOsmLayer().addTo(urbanisationMap);
addNorthArrow(urbanisationMap);
addScale(urbanisationMap);
addYearToggle(urbanisationMap);
