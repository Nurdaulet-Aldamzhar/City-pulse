import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Marker, Polygon, TileLayer, Tooltip } from 'react-leaflet';
import { CAT_RU } from '../format';
import type { Alert, CategoryId, District, MapData } from '../types';

type LatLng = [number, number];
type Bounds = [[number, number], [number, number]];

interface Props {
  /** Рамка города на настоящей карте: [[юг, запад], [север, восток]]. */
  bounds: Bounds;
  districts: District[];
  map: MapData;
  alerts: Alert[];
  /** Выбранная категория: остальные точки гаснут. */
  active: CategoryId | null;
}

/**
 * Схема районов хранится в условных координатах (x: 0..600, y: 0..420).
 * Здесь мы растягиваем её на рамку города и получаем широту и долготу для карты.
 * Нужна для районов и для обращений, у которых адрес не удалось найти.
 */
function toLatLng([x, y]: [number, number], [[south, west], [north, east]]: Bounds): LatLng {
  return [north - (y / 420) * (north - south), west + (x / 600) * (east - west)];
}

/** Красная метка со счётчиком над районом, где найден всплеск. */
function alertIcon(a: Alert) {
  return L.divIcon({
    className: 'alert-marker',
    html: `<div class="alert-badge">${a.count} / ${a.windowHours}ч</div>`,
    iconSize: [74, 26],
    iconAnchor: [37, 40], // метка поднята над подписью района
  });
}

/** Настоящая карта (OpenStreetMap): районы, точки обращений и метки всплесков. */
export function CityMap({ bounds, districts, map, alerts, active }: Props) {
  const alerted = new Set(alerts.map((a) => a.district.id));

  return (
    <div id="map" role="region" aria-label="Карта обращений по районам города">
      <MapContainer
        className="leaflet-map"
        bounds={bounds}
        boundsOptions={{ padding: [8, 8] }}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          maxZoom={19}
        />

        {districts.map((d) => (
          <Polygon
            key={d.id}
            positions={d.polygon.map((p) => toLatLng(p, bounds))}
            pathOptions={{
              color: alerted.has(d.id) ? 'var(--alert)' : 'var(--accent)',
              weight: 1.5,
              fillColor: alerted.has(d.id) ? 'var(--alert)' : 'var(--accent)',
              fillOpacity: 0.1,
            }}
          >
            <Tooltip permanent direction="center" className="district-label">
              {d.name}
            </Tooltip>
          </Polygon>
        ))}

        {map.points.map((p) => {
          // Настоящие координаты, если адрес нашёлся; иначе точка на схеме района.
          const center: LatLng | null =
            p.lat !== null && p.lng !== null
              ? [p.lat, p.lng]
              : p.x !== null && p.y !== null
                ? toLatLng([p.x, p.y], bounds)
                : null;
          if (!center) return null;
          const dim = active !== null && p.category !== active;
          return (
            <CircleMarker
              key={p.id}
              center={center}
              radius={4}
              pathOptions={{
                color: 'var(--surface)',
                weight: 1,
                fillColor: `var(--c-${p.category})`,
                fillOpacity: dim ? 0.08 : 0.9,
                opacity: dim ? 0.15 : 1,
              }}
            >
              <Tooltip>
                {CAT_RU[p.category]} · инцидент №{p.clusterId}
              </Tooltip>
            </CircleMarker>
          );
        })}

        {alerts.map((a) => {
          const d = districts.find((x) => x.id === a.district.id);
          if (!d) return null;
          return (
            <Marker
              key={`${a.category}-${a.district.id}`}
              position={toLatLng(d.center, bounds)}
              icon={alertIcon(a)}
              opacity={active && a.category !== active ? 0.3 : 1}
              zIndexOffset={1000}
            />
          );
        })}
      </MapContainer>
    </div>
  );
}