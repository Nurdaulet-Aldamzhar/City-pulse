import { useEffect, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";

import { CAT_RU } from "../format";
import type { Alert, CategoryId, District, MapData } from "../types";

type LatLng = [number, number];
type Bounds = [[number, number], [number, number]];

interface Props {
  bounds: Bounds;
  districts: District[];
  map: MapData;
  alerts: Alert[];
  active: CategoryId | null;
}

const CATEGORY_COLORS: Record<CategoryId, string> = {
  roads: "#e58b42",
  lighting: "#e4b83f",
  waste: "#37a77b",
  heating: "#df6b60",
  other: "#8b78c9",
};

function toLatLng(
  [x, y]: [number, number],
  [[south, west], [north, east]]: Bounds,
): LatLng {
  return [
    north - (y / 420) * (north - south),
    west + (x / 600) * (east - west),
  ];
}

function alertIcon(alert: Alert) {
  return L.divIcon({
    className: "alert-marker",
    html: `<div class="alert-badge">${alert.count} / ${alert.windowHours}ч</div>`,
    iconSize: [74, 26],
    iconAnchor: [37, 13],
  });
}

/** Обновляет размеры Leaflet после открытия полноэкранного режима. */
function MapResizer({ expanded }: { expanded: boolean }) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => window.clearTimeout(timer);
  }, [expanded, map]);

  return null;
}

export function CityMap({ bounds, districts, map, alerts, active }: Props) {
  const [expanded, setExpanded] = useState(false);

  const alerted = new Set(alerts.map((alert) => alert.district.id));

  // Точки по адресу и примерные точки по району (у всех есть координаты).
  const exactPoints = map.points.filter(
    (point) =>
      point.lat !== null &&
      point.lng !== null &&
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng),
  );

  const approxCount = exactPoints.filter((point) => point.approx).length;

  return (
    <div className={`city-map-shell ${expanded ? "city-map-expanded" : ""}`}>
      <div className="city-map-toolbar">
        <div>
          <div className="city-map-title">Карта обращений</div>
          <div className="city-map-subtitle">
            {exactPoints.length - approxCount} по адресу
            {approxCount > 0 ? ` · по району: ${approxCount}` : ""}
            {active ? ` · ${CAT_RU[active]}` : " · Все категории"}
          </div>
        </div>

        <button
          type="button"
          className="city-map-expand"
          onClick={() => setExpanded((value) => !value)}
          aria-label={
            expanded ? "Свернуть карту" : "Открыть карту на весь экран"
          }
        >
          {expanded ? "↙ Свернуть" : "⛶ На весь экран"}
        </button>
      </div>

      <div className="city-map-canvas">
        <MapContainer
          className="leaflet-map"
          bounds={bounds}
          boundsOptions={{ padding: [20, 20] }}
          scrollWheelZoom
          doubleClickZoom
          zoomControl
          style={{ width: "100%", height: "100%" }}
        >
          <MapResizer expanded={expanded} />

          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors"
            maxNativeZoom={16}
            maxZoom={19}
          />
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={16}
            maxZoom={19}
          />

          {/* Районы оставляем как полупрозрачные границы, без надписей. */}
          {districts.map((district) => {
            const isAlerted = alerted.has(district.id);
            const color = isAlerted ? "#df625b" : "#087d80";

            return (
              <Polygon
                key={district.id}
                positions={district.polygon.map((point) =>
                  toLatLng(point, bounds),
                )}
                pathOptions={{
                  color,
                  weight: isAlerted ? 2 : 1,
                  fillColor: color,
                  fillOpacity: isAlerted ? 0.09 : 0.025,
                  opacity: 0.65,
                }}
              />
            );
          })}

          {/* Точки обращений: по адресу или примерно по району. */}
          {exactPoints.map((point) => {
            const center: LatLng = [point.lat!, point.lng!];
            const dim = active !== null && point.category !== active;
            const pointColor = CATEGORY_COLORS[point.category];

            return (
              <CircleMarker
                key={point.id}
                center={center}
                radius={dim ? 5 : 7}
                pathOptions={{
                  color: point.approx ? pointColor : "#ffffff",
                  weight: 2,
                  fillColor: point.approx ? "#ffffff" : pointColor,
                  fillOpacity: dim ? 0.2 : point.approx ? 0.85 : 0.95,
                  opacity: dim ? 0.35 : 1,
                }}
              >
                <Popup>
                  <div className="map-popup">
                    <div className="map-popup-category">
                      {CAT_RU[point.category]}
                    </div>

                    <strong>Обращение №{point.id}</strong>

                    <div className="map-popup-address">
                      {point.address || "Адрес не указан"}
                    </div>

                    {point.approx && (
                      <div>Примерное место: точный адрес не определён.</div>
                    )}

                    <div>Инцидент №{point.clusterId}</div>
                    <div>Срочность: {point.urgency}/100</div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {/* AI-маркеры показывают районный всплеск, а не адрес дома. */}
          {alerts.map((alert) => {
            const district = districts.find(
              (item) => item.id === alert.district.id,
            );

            if (!district) return null;

            return (
              <Marker
                key={`${alert.category}-${alert.district.id}`}
                position={toLatLng(district.center, bounds)}
                icon={alertIcon(alert)}
                opacity={active && alert.category !== active ? 0.3 : 1}
                zIndexOffset={1000}
              >
                <Popup>
                  <div className="map-popup">
                    <div className="map-popup-category">
                      AI · Всплеск обращений
                    </div>

                    <strong>{district.name}</strong>
                    <div>Категория: {alert.categoryLabel}</div>
                    <div>Обращений: {alert.count}</div>
                    <div>Период: {alert.windowHours} ч.</div>
                    <div>
                      Вероятность: {Math.round(alert.probability * 100)}%
                    </div>
                    <p>{alert.messageRu}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      <div className="city-map-legend">
        {(Object.keys(CATEGORY_COLORS) as CategoryId[]).map((category) => (
          <div className="city-map-legend-item" key={category}>
            <span
              className="city-map-legend-dot"
              style={{ background: CATEGORY_COLORS[category] }}
            />
            {CAT_RU[category]}
          </div>
        ))}
      </div>
    </div>
  );
}