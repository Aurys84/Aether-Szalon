export const GMAPS_URL = 'https://www.google.com/maps';
export const WAZE_URL = 'https://waze.com/ul';

export const PLACE_NICKNAME_MAP = [
  { rx: /\bolad(?:ra|on|ról|rol|hoz|ig)?\b/i, resolved: 'Szombathely, Olad' },
  { rx: /\bher[ée]ny(?:be|ben|ből|bol|hez|ig)?\b/i, resolved: 'Szombathely, Herény' },
  { rx: /\bk[áa]mon(?:ba|ban|ból|bol|hoz|ig)?\b/i, resolved: 'Szombathely, Kámon' },
  { rx: /\bnyerges[úu]jfal\w*\b/i, resolved: 'Nyergesújfalu' }
];

export const NON_PLACE_WORDS_RX = /^(szeretnek|szeretnék|kellene|kell|jutni|eljutni|utazni|utazás|utiterv|útiterv|utvonal|útvonal|hogyan|mikor|mennyi|hany|hány|hanyas|hányas|auto|autó|autoval|autóval|bicaj|bicajjal|bringaval|bringával|motor|motorral|busz|buszt|buszra|busszal|buszjarat|buszjárat|jarat|járat|vonat|vonatot|vonatra|vonattal|tomegkozlekedes|tömegközlekedés|menetrend|helykozi|helyközi|helyi|uljek|üljek|szalljak|szálljak|megy|arra|erre|ide|oda|jelenlegi|helyadat|helyadatbeallitassal|helyadatbeállítással|helypozicio|helypozíció|helypoziciorol|helypozícióról|pozicio|pozíció|poziciorol|pozícióról|varos|város|varosba|városba|varosban|városban|belvaros|belváros|belvarosba|belvárosba|kozpont|központ|kozpontba|központba|falu|faluba|tudtok|tudsz|sracok|srácok|cica|csibe|melyik|akarok)$/i;

export function normalizePlaceText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bvarmegye\b/g, 'megye');
}

export function resolvePlaceNicknames(text) {
  let out = String(text || '');
  for (const item of PLACE_NICKNAME_MAP) {
    if (item.rx.test(out)) {
      out = out.replace(item.rx, item.resolved);
    }
  }
  return out;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = d => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatDurationSeconds(sec) {
  const mins = Math.max(1, Math.round(sec / 60));
  if (mins < 60) return `${mins} perc`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h} óra ${m} perc`;
}

export function formatEtaMinutes(km) {
  const mins = Math.max(1, Math.round((km / 45) * 60));
  if (mins < 60) return `~${mins} perc (légvonal becslés)`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `~${h} óra ${m} perc (légvonal becslés)`;
}

export function extractMajorRoadSteps(legs) {
  if (!Array.isArray(legs) || !legs.length) return [];
  const steps = Array.isArray(legs[0].steps) ? legs[0].steps : [];
  const roadLabels = [];
  let lastLabel = '';
  for (const st of steps) {
    const ref = (st.ref || '').trim();
    const name = (st.name || '').trim();
    const label = ref && name && !name.includes(ref)
      ? `${ref} (${name})`
      : (ref || name);
    if (!label || label === lastLabel) continue;
    lastLabel = label;
    roadLabels.push(label);
  }
  if (roadLabels.length <= 7) return roadLabels;
  return [
    roadLabels[0],
    roadLabels[1],
    roadLabels[Math.floor(roadLabels.length / 2)],
    roadLabels[roadLabels.length - 2],
    roadLabels[roadLabels.length - 1]
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);
}

export function buildPlaceCandidatesFromWord(rawWord) {
  const base = String(rawWord || '').trim().replace(/[?!.,;:()"'„”]+/g, '');
  if (!base) return [];
  const normBase = normalizePlaceText(base);
  if (NON_PLACE_WORDS_RX.test(normBase)) return [];

  for (const nick of PLACE_NICKNAME_MAP) {
    if (nick.rx.test(base)) {
      return [nick.resolved];
    }
  }

  const candidates = new Set();
  const stripped = base
    .replace(/\s+(felé|fele|irányába|iranyaba|városába|varosaba|központjába|kozpontjaba)$/i, '')
    .replace(/(ura|üre|ra|re|ba|be|hoz|hez|höz|ig|ból|ből|ról|ről|tól|től)$/i, (m) => {
      if (/ura$/i.test(m)) return 'u';
      if (/üre$/i.test(m)) return 'ű';
      return '';
    })
    .trim();

  if (stripped.length >= 3 && !NON_PLACE_WORDS_RX.test(normalizePlaceText(stripped))) {
    candidates.add(stripped);
  }
  if (base.length >= 3 && !NON_PLACE_WORDS_RX.test(normBase)) {
    candidates.add(base);
  }
  return [...candidates];
}

export function extractRouteEndpointsFromText(text) {
  const cleaned = resolvePlaceNicknames(String(text || '').trim());
  const originCandidates = [];
  const destCandidates = [];

  for (const nick of PLACE_NICKNAME_MAP) {
    if (cleaned.includes(nick.resolved)) {
      destCandidates.push(nick.resolved);
    }
  }

  const fromToMatch = cleaned.match(/([A-ZÁÉÍÓÖŐÚÜŰa-záéíóöőúüű\-]{3,32})(?:ból|ből|ról|ről|tól|től)\s+([A-ZÁÉÍÓÖŐÚÜŰa-záéíóöőúüű\-]{3,35})(?:ura|üre|ra|re|ba|be|hoz|hez|höz|ig)\b/i);
  if (fromToMatch) {
    const oCands = buildPlaceCandidatesFromWord(fromToMatch[1]);
    const dCands = buildPlaceCandidatesFromWord(fromToMatch[2]);
    if (oCands.length) originCandidates.push(...oCands);
    if (dCands.length) destCandidates.push(...dCands);
  }

  const tokens = cleaned.split(/\s+/);
  for (const tok of tokens) {
    const cleanTok = tok.replace(/[?!.,;:()"'„”]+/g, '');
    if (cleanTok.length < 4) continue;
    if (NON_PLACE_WORDS_RX.test(normalizePlaceText(cleanTok))) continue;

    if (/(ura|üre|ra|re|ba|be|hoz|hez|höz|ig)$/i.test(cleanTok)) {
      destCandidates.push(...buildPlaceCandidatesFromWord(cleanTok));
    } else if (/(ból|ből|ról|ről|tól|től)$/i.test(cleanTok)) {
      originCandidates.push(...buildPlaceCandidatesFromWord(cleanTok));
    }
  }

  if (!destCandidates.length) {
    for (const tok of tokens) {
      const cleanTok = tok.replace(/[?!.,;:()"'„”]+/g, '');
      if (cleanTok.length >= 4 && /^[A-ZÁÉÍÓÖŐÚÜŰ]/.test(cleanTok) && !NON_PLACE_WORDS_RX.test(normalizePlaceText(cleanTok))) {
        destCandidates.push(...buildPlaceCandidatesFromWord(cleanTok));
      }
    }
  }

  return {
    originCandidates: [...new Set(originCandidates)],
    destCandidates: [...new Set(destCandidates)]
  };
}

export function extractExplicitCityFromText(text) {
  const resolved = resolvePlaceNicknames(text);
  const known = ['Szombathely, Olad', 'Sárvár', 'Szombathely', 'Budapest', 'Győr', 'Sopron', 'Debrecen', 'Nyíregyháza', 'Zalaegerszeg', 'Pécs', 'Szeged', 'Miskolc', 'Nyergesújfalu', 'Esztergom', 'Tatabánya', 'Kőszeg', 'Celldömölk'];
  const norm = normalizePlaceText(resolved);
  for (const c of known) {
    if (norm.includes(normalizePlaceText(c))) return c;
  }
  return '';
}

export function createMapController({ fetchViaProxyOrDirect, dom }) {
  let mapInstance = null;
  let pinMarker = null;
  let gpsMarker = null;
  let gpsAccuracyCircle = null;
  let routeLine = null;
  let poiLayerGroup = null;
  let pinnedCoords = null;
  let liveGpsCoords = null;
  let latestRoadRoute = null;
  let gpsWatchId = null;

  async function reverseGeocodeStreet(lat, lon) {
    if (lat === null || lon === null) return '';
    const data = await fetchViaProxyOrDirect(
      `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&format=jsonv2&accept-language=hu`
    );
    const addr = data?.address || {};
    const city = addr.city || addr.town || addr.village || '';
    const road = addr.road || addr.pedestrian || addr.suburb || addr.neighbourhood || '';
    const house = addr.house_number || '';
    const streetPart = [road, house].filter(Boolean).join(' ').trim();
    if (city && streetPart) return `${city}, ${streetPart}`;
    return streetPart || city;
  }

  async function geocodePlaceHungary(placeName) {
    const q = String(placeName || '').trim();
    if (!q || q.length < 3 || NON_PLACE_WORDS_RX.test(normalizePlaceText(q))) return null;
    const data = await fetchViaProxyOrDirect(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&countrycodes=hu&accept-language=hu`
    );
    const hit = Array.isArray(data) ? data[0] : null;
    if (!hit?.lat || !hit?.lon) return null;
    const shortLabel = (hit.display_name || q).split(',').slice(0, 2).join(', ').trim();
    return {
      lat: Number(hit.lat),
      lon: Number(hit.lon),
      label: shortLabel || q
    };
  }

  async function geocodeFromCandidates(candidates) {
    for (const cand of candidates) {
      const res = await geocodePlaceHungary(cand);
      if (res) return res;
    }
    return null;
  }

  async function fetchOsrmRoadRoute(startLat, startLon, endLat, endLon, withSteps = true) {
    const url = `https://router.project-osrm.org/route/v1/driving/${encodeURIComponent(startLon)},${encodeURIComponent(startLat)};${encodeURIComponent(endLon)},${encodeURIComponent(endLat)}?overview=full&geometries=geojson&steps=${withSteps ? 'true' : 'false'}`;
    const data = await fetchViaProxyOrDirect(url);
    const route = data?.routes?.[0];
    if (!route || typeof route.distance !== 'number' || typeof route.duration !== 'number') {
      return null;
    }
    const coords = Array.isArray(route.geometry?.coordinates)
      ? route.geometry.coordinates.map(([lon, lat]) => [lat, lon])
      : [];
    const majorRoads = withSteps ? extractMajorRoadSteps(route.legs) : [];
    return {
      distanceKm: route.distance / 1000,
      durationSec: route.duration,
      latLngs: coords,
      majorRoads
    };
  }

  function renderPoiMarkers(poiEntries = []) {
    if (!mapInstance || typeof L === 'undefined') return;
    if (!poiLayerGroup) {
      poiLayerGroup = L.layerGroup().addTo(mapInstance);
    } else {
      poiLayerGroup.clearLayers();
    }

    const boundsPoints = [];
    for (const entry of poiEntries) {
      if (typeof entry.lat !== 'number' || typeof entry.lon !== 'number') continue;
      const marker = L.circleMarker([entry.lat, entry.lon], {
        radius: 6,
        color: '#fde047',
        weight: 2,
        fillColor: '#f59e0b',
        fillOpacity: 0.92
      });
      const title = entry.addr || entry.name || 'Helyi pont';
      const distText = typeof entry.distKm === 'number' ? `<br><small>${formatDistance(entry.distKm)}</small>` : '';
      marker.bindPopup(`<strong>${title}</strong>${distText}`);
      marker.addTo(poiLayerGroup);
      boundsPoints.push([entry.lat, entry.lon]);
    }

    if (boundsPoints.length && !pinnedCoords) {
      try {
        mapInstance.fitBounds(boundsPoints, { padding: [30, 30], maxZoom: 15 });
      } catch (_) {}
    }
  }

  function clearPoiMarkers() {
    if (poiLayerGroup) {
      poiLayerGroup.clearLayers();
    }
  }

  async function refreshNavLinksAndRoute() {
    const { openGmapsLink, openWazeLink, routeSummaryBar } = dom;
    const target = pinnedCoords || liveGpsCoords;
    if (target) {
      openGmapsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${target.lat},${target.lon}`)}`;
      openWazeLink.href = `https://waze.com/ul?ll=${encodeURIComponent(`${target.lat},${target.lon}`)}&navigate=yes`;
    } else {
      openGmapsLink.href = GMAPS_URL;
      openWazeLink.href = WAZE_URL;
    }

    if (liveGpsCoords && pinnedCoords) {
      routeSummaryBar.textContent = 'OSRM közúti útvonal tervezése...';
      routeSummaryBar.classList.remove('hidden');

      const osrm = await fetchOsrmRoadRoute(
        liveGpsCoords.lat,
        liveGpsCoords.lon,
        pinnedCoords.lat,
        pinnedCoords.lon,
        true
      );

      if (mapInstance && typeof L !== 'undefined') {
        if (routeLine) {
          mapInstance.removeLayer(routeLine);
          routeLine = null;
        }
        if (osrm?.latLngs?.length) {
          routeLine = L.polyline(osrm.latLngs, {
            color: '#10b981',
            weight: 5,
            opacity: 0.92
          }).addTo(mapInstance);
          try {
            mapInstance.fitBounds(routeLine.getBounds(), { padding: [35, 35] });
          } catch (_) {}
        } else {
          routeLine = L.polyline(
            [
              [liveGpsCoords.lat, liveGpsCoords.lon],
              [pinnedCoords.lat, pinnedCoords.lon]
            ],
            { color: '#38bdf8', weight: 4, dashArray: '8, 8' }
          ).addTo(mapInstance);
        }
      }

      if (osrm) {
        const distStr = formatDistance(osrm.distanceKm);
        const durStr = formatDurationSeconds(osrm.durationSec);
        latestRoadRoute = {
          targetLabel: pinnedCoords.label || 'Kijelölt célpont',
          distanceText: distStr,
          durationText: durStr,
          majorRoads: osrm.majorRoads || []
        };
        routeSummaryBar.textContent = `OSRM Közúti Útvonal -> ${latestRoadRoute.targetLabel}: ${distStr} · ${durStr}`;
      } else {
        const distKm = haversineKm(liveGpsCoords.lat, liveGpsCoords.lon, pinnedCoords.lat, pinnedCoords.lon);
        latestRoadRoute = {
          targetLabel: pinnedCoords.label || 'Kijelölt célpont',
          distanceText: `${formatDistance(distKm)} (légvonal)`,
          durationText: formatEtaMinutes(distKm),
          majorRoads: []
        };
        routeSummaryBar.textContent = `GPS -> ${latestRoadRoute.targetLabel}: ${latestRoadRoute.distanceText} · ${latestRoadRoute.durationText}`;
      }
      return;
    }

    latestRoadRoute = null;
    if (routeLine && mapInstance) {
      mapInstance.removeLayer(routeLine);
      routeLine = null;
    }
    routeSummaryBar.classList.add('hidden');
  }

  function updatePinLabel() {
    const { pinnedCoordLabel } = dom;
    if (!pinnedCoords) {
      pinnedCoordLabel.textContent = liveGpsCoords
        ? `GPS: ${liveGpsCoords.lat.toFixed(4)}, ${liveGpsCoords.lon.toFixed(4)}`
        : 'Nincs rögzített pont';
      refreshNavLinksAndRoute();
      return;
    }
    const lbl = pinnedCoords.label ? ` (${pinnedCoords.label})` : '';
    pinnedCoordLabel.textContent = `Cél: ${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lon.toFixed(4)}${lbl}`;
    refreshNavLinksAndRoute();
  }

  function updateGpsMarker(lat, lon, accuracyMeters = 25, zoomTo = false) {
    liveGpsCoords = { lat: Number(lat), lon: Number(lon), accuracy: Number(accuracyMeters || 25) };
    if (mapInstance && typeof L !== 'undefined') {
      if (!gpsMarker) {
        gpsMarker = L.circleMarker([liveGpsCoords.lat, liveGpsCoords.lon], {
          radius: 8,
          color: '#ffffff',
          weight: 2,
          fillColor: '#38bdf8',
          fillOpacity: 1
        }).addTo(mapInstance).bindPopup('Jelenlegi GPS-pozíciód');
      } else {
        gpsMarker.setLatLng([liveGpsCoords.lat, liveGpsCoords.lon]);
      }

      if (!gpsAccuracyCircle) {
        gpsAccuracyCircle = L.circle([liveGpsCoords.lat, liveGpsCoords.lon], {
          radius: liveGpsCoords.accuracy,
          color: '#38bdf8',
          weight: 1,
          fillColor: '#38bdf8',
          fillOpacity: 0.14
        }).addTo(mapInstance);
      } else {
        gpsAccuracyCircle.setLatLng([liveGpsCoords.lat, liveGpsCoords.lon]).setRadius(liveGpsCoords.accuracy);
      }

      if (zoomTo) {
        mapInstance.setView([liveGpsCoords.lat, liveGpsCoords.lon], 15);
      }
    }
    updatePinLabel();
  }

  async function setMapPin(lat, lon, label = '', zoomTo = false, resolveStreet = true) {
    pinnedCoords = { lat: Number(lat), lon: Number(lon), label };
    updatePinLabel();
    if (mapInstance && typeof L !== 'undefined') {
      if (pinMarker) {
        pinMarker.setLatLng([pinnedCoords.lat, pinnedCoords.lon]);
      } else {
        pinMarker = L.marker([pinnedCoords.lat, pinnedCoords.lon]).addTo(mapInstance);
      }
      pinMarker.bindPopup(label || `${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lon.toFixed(4)}`).openPopup();
      if (zoomTo) {
        mapInstance.setView([pinnedCoords.lat, pinnedCoords.lon], 13);
      }
    }
    if (resolveStreet) {
      const street = await reverseGeocodeStreet(pinnedCoords.lat, pinnedCoords.lon);
      if (street && pinnedCoords && Math.abs(pinnedCoords.lat - lat) < 0.0001) {
        pinnedCoords.label = street;
        if (pinMarker) pinMarker.bindPopup(street).openPopup();
        updatePinLabel();
      }
    }
  }

  function ensureSalonMap() {
    if (mapInstance || typeof L === 'undefined') return;
    const startCenter = liveGpsCoords ? [liveGpsCoords.lat, liveGpsCoords.lon] : [47.5, 19.0];
    const startZoom = liveGpsCoords ? 14 : 4;
    mapInstance = L.map('salon-map', {
      center: startCenter,
      zoom: startZoom
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap közreműködők'
    }).addTo(mapInstance);

    poiLayerGroup = L.layerGroup().addTo(mapInstance);

    mapInstance.on('click', (e) => {
      setMapPin(e.latlng.lat, e.latlng.lng, 'Kijelölt térképpont', false, true);
    });

    if (liveGpsCoords) {
      updateGpsMarker(liveGpsCoords.lat, liveGpsCoords.lon, liveGpsCoords.accuracy, false);
    }
    if (pinnedCoords) {
      setMapPin(pinnedCoords.lat, pinnedCoords.lon, pinnedCoords.label, true, false);
    }
  }

  async function switchToCurrentLocation() {
    const { geoStatusSub } = dom;
    ensureSalonMap();
    if (!navigator.geolocation) {
      geoStatusSub.textContent = 'A böngésző nem támogatja a helymeghatározást.';
      return;
    }
    geoStatusSub.textContent = 'Jelenlegi helyadat lekérése...';
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        updateGpsMarker(latitude, longitude, accuracy, true);
        const addr = await reverseGeocodeStreet(latitude, longitude);
        geoStatusSub.textContent = `Jelenlegi helyadat: ${latitude.toFixed(4)}, ${longitude.toFixed(4)} (±${Math.round(accuracy)} m)${addr ? ' · ' + addr : ''}`;
      },
      (err) => {
        geoStatusSub.textContent = `Helyadat nem érhető el: ${err.message || 'engedély szükséges'}`;
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
  }

  function stopLiveGps() {
    const { liveGpsBtn } = dom;
    if (gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    liveGpsBtn.textContent = 'Élő GPS: KI';
    liveGpsBtn.className = 'text-xs bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium';
  }

  function startLiveGps() {
    const { liveGpsBtn, geoStatusSub } = dom;
    ensureSalonMap();
    if (!navigator.geolocation) {
      geoStatusSub.textContent = 'A böngésző nem támogatja a helymeghatározást.';
      return;
    }
    if (gpsWatchId !== null) return;

    liveGpsBtn.textContent = 'Élő GPS: BE';
    liveGpsBtn.className = 'text-xs bg-rose-700 hover:bg-rose-600 text-white px-3 py-1.5 rounded-lg font-medium';
    geoStatusSub.textContent = 'Élő GPS-követés aktív — pozíció és OSRM útvonal frissül.';

    gpsWatchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const firstFix = !liveGpsCoords;
        updateGpsMarker(latitude, longitude, accuracy, firstFix);
        const addr = await reverseGeocodeStreet(latitude, longitude);
        geoStatusSub.textContent = `Élő GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)} (±${Math.round(accuracy)} m)${addr ? ' · ' + addr : ''}`;
      },
      (err) => {
        geoStatusSub.textContent = `GPS-hiba: ${err.message || 'nem elérhető'}`;
        stopLiveGps();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }

  function clearPin() {
    pinnedCoords = null;
    latestRoadRoute = null;
    if (pinMarker && mapInstance) {
      mapInstance.removeLayer(pinMarker);
      pinMarker = null;
    }
    if (routeLine && mapInstance) {
      mapInstance.removeLayer(routeLine);
      routeLine = null;
    }
    updatePinLabel();
  }

  function getAnchorCoords() {
    return pinnedCoords || liveGpsCoords;
  }

  function getPinnedCoords() {
    return pinnedCoords;
  }

  function getLiveGpsCoords() {
    return liveGpsCoords;
  }

  function getLatestRoadRoute() {
    return latestRoadRoute;
  }

  function isLiveGpsActive() {
    return gpsWatchId !== null;
  }

  function getMapInstance() {
    return mapInstance;
  }

  return {
    ensureSalonMap,
    setMapPin,
    updateGpsMarker,
    updatePinLabel,
    clearPin,
    renderPoiMarkers,
    clearPoiMarkers,
    switchToCurrentLocation,
    startLiveGps,
    stopLiveGps,
    isLiveGpsActive,
    reverseGeocodeStreet,
    geocodePlaceHungary,
    geocodeFromCandidates,
    getAnchorCoords,
    getPinnedCoords,
    getLiveGpsCoords,
    getLatestRoadRoute,
    getMapInstance
  };
}
