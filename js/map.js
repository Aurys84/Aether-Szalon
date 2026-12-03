export const GMAPS_URL = 'https://www.google.com/maps';
export const WAZE_URL = 'https://waze.com/ul';

export const PLACE_NICKNAMES = {};

const DEFAULT_FALLBACK_COORDS = {
  lat: 47.26843,
  lon: 16.63565,
  label: 'Szombathely'
};

const MAX_POI_RESULTS = 5;

export function normalizePlaceText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolvePlaceNicknames(text) {
  return String(text || '');
}

export function extractExplicitCityFromText(text) {
  const cities = [
    'Sárvár', 'Meggyeskovácsi', 'Szombathely', 'Budapest', 'Győr', 'Sopron', 'Nyergesújfalu',
    'Kőszeg', 'Celldömölk', 'Körmend', 'Szentgotthárd', 'Vép', 'Bük', 'Répcelak',
    'Zalaegerszeg', 'Veszprém', 'Székesfehérvár', 'Debrecen', 'Szeged', 'Pécs', 'Miskolc',
    'Bécs', 'Wien', 'Graz', 'Pozsony', 'Bratislava'
  ];
  const norm = normalizePlaceText(text);
  for (const c of cities) {
    if (norm.includes(normalizePlaceText(c))) return c;
  }
  return '';
}

export function extractRouteEndpointsFromText(text) {
  const resolved = String(text || '').trim();
  const destCandidates = [];

  const toMatch = resolved.match(/\b(?:ide|oda|ideig|cél(?:pont)?[:\s]+|felé|irányába|ba|be|ra|re)\s+([a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ\s.-]{3,50})/i);
  if (toMatch?.[1]) {
    destCandidates.push(toMatch[1].replace(/\b(útvonal|útiterv|navigáció|távolság|menetidő|kérlek|most)\b/gi, '').trim());
  }

  const city = extractExplicitCityFromText(resolved);
  if (city) destCandidates.push(city);

  return {
    destCandidates: [...new Set(destCandidates.filter(Boolean))]
  };
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km) {
  if (!Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function formatDurationMinutes(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return '';
  const mins = Math.max(1, Math.round(minutes));
  if (mins < 60) return `${mins} perc`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} óra ${m} perc` : `${h} óra`;
}

export function createMapController({ fetchViaProxyOrDirect, dom }) {
  let mapInstance = null;
  let pinMarker = null;
  let gpsMarker = null;
  let gpsAccuracyCircle = null;
  let routePolyline = null;
  let poiLayerGroup = null;

  let pinnedCoords = null;
  let liveGpsCoords = null;
  let watchId = null;
  let latestRoadRoute = null;
  let candidateItems = [];
  let candidateAddresses = [];
  let candidateIndex = 0;
  let candidateBarEl = null;

  function applyLiveGpsButtonStyle(isActive) {
    const btn = dom.liveGpsBtn || document.getElementById('live-gps-btn');
    if (!btn) return;
    if (isActive) {
      btn.textContent = 'Élő GPS: BE';
      btn.classList.remove('bg-rose-700', 'hover:bg-rose-600', 'bg-emerald-700', 'hover:bg-emerald-600');
      btn.classList.add('bg-amber-600', 'hover:bg-amber-500', 'text-white');
    } else {
      btn.textContent = 'Élő GPS: KI';
      btn.classList.remove('bg-amber-600', 'hover:bg-amber-500', 'bg-emerald-700', 'hover:bg-emerald-600');
      btn.classList.add('bg-rose-700', 'hover:bg-rose-600', 'text-white');
    }
  }

  function revealMapPanel() {
    const panel = dom.geoPanel || document.getElementById('geo-panel');
    if (panel?.classList.contains('hidden')) {
      panel.classList.remove('hidden');
    }
    ensureSalonMap();
    setTimeout(() => mapInstance?.invalidateSize(), 120);
  }

  function fillSearchBoxWithCandidate(addrText) {
    const inputEl = dom.geoSearchInput || document.getElementById('geo-search-input');
    if (!inputEl || !addrText) return;
    inputEl.value = String(addrText).trim();
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function updateNavLinks(lat, lon, label = '') {
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
    const coordStr = hasCoords ? `${lat},${lon}` : '';
    const cleanLabel = String(label || '').trim();

    if (dom.openGmapsLink) {
      dom.openGmapsLink.href = hasCoords
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordStr)}`
        : (cleanLabel
          ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanLabel)}`
          : GMAPS_URL);
    }
    if (dom.openWazeLink) {
      dom.openWazeLink.href = hasCoords
        ? `https://waze.com/ul?ll=${encodeURIComponent(coordStr)}&navigate=yes`
        : (cleanLabel
          ? `https://waze.com/ul?q=${encodeURIComponent(cleanLabel)}&navigate=yes`
          : WAZE_URL);
    }
  }

  function updateRouteBar(text, visible = true) {
    if (!dom.routeSummaryBar) return;
    if (!visible || !text) {
      dom.routeSummaryBar.textContent = '';
      dom.routeSummaryBar.classList.add('hidden');
      return;
    }
    dom.routeSummaryBar.textContent = text;
    dom.routeSummaryBar.classList.remove('hidden');
  }

  function ensureCandidateBar() {
    if (candidateBarEl) return candidateBarEl;
    const panel = dom.geoPanel || document.getElementById('geo-panel');
    const mapEl = dom.salonMap || document.getElementById('salon-map');
    if (!panel || !mapEl) return null;

    const bar = document.createElement('div');
    bar.id = 'geo-candidate-bar';
    bar.className = 'hidden flex flex-wrap items-center gap-1.5 pt-0.5';
    panel.insertBefore(bar, mapEl);
    candidateBarEl = bar;
    return bar;
  }

  function renderCandidateButtons(items = []) {
    const bar = ensureCandidateBar();
    if (!bar) return;
    bar.innerHTML = '';

    const valid = items.filter(it => (it.addr || it.name)).slice(0, MAX_POI_RESULTS);
    if (!valid.length) {
      bar.classList.add('hidden');
      return;
    }

    const prefix = document.createElement('span');
    prefix.className = 'text-[11px] text-gray-400 mr-1';
    prefix.textContent = 'Célpontok:';
    bar.appendChild(prefix);

    valid.forEach((it, idx) => {
      const title = String(it.addr || it.name).trim();
      const shortLabel = title.length > 36 ? `${title.slice(0, 34)}…` : title;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${idx + 1}. ${shortLabel}`;
      btn.title = title;
      btn.dataset.label = title;
      if (typeof it.lat === 'number') btn.dataset.lat = String(it.lat);
      if (typeof it.lon === 'number') btn.dataset.lon = String(it.lon);
      btn.className = idx === 0
        ? 'text-[11px] bg-amber-600/90 hover:bg-amber-500 text-white px-2 py-1 rounded-lg font-medium'
        : 'text-[11px] bg-gray-800 hover:bg-gray-700 text-amber-200 border border-gray-700 px-2 py-1 rounded-lg';

      btn.addEventListener('click', async () => {
        fillSearchBoxWithCandidate(title);
        for (const child of bar.querySelectorAll('button')) {
          child.className = 'text-[11px] bg-gray-800 hover:bg-gray-700 text-amber-200 border border-gray-700 px-2 py-1 rounded-lg';
        }
        btn.className = 'text-[11px] bg-amber-600/90 hover:bg-amber-500 text-white px-2 py-1 rounded-lg font-medium';

        if (typeof it.lat === 'number' && typeof it.lon === 'number') {
          await setMapPin(it.lat, it.lon, title, true, true);
        } else {
          const hit = await geocodePlaceHungary(title);
          if (hit) {
            await setMapPin(hit.lat, hit.lon, hit.label || title, true, true);
          }
        }
      });

      bar.appendChild(btn);
    });

    bar.classList.remove('hidden');
  }

  async function reverseGeocodeStreet(lat, lon) {
    try {
      const data = await fetchViaProxyOrDirect(
        `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&format=jsonv2&zoom=18&addressdetails=1&accept-language=hu`
      );
      const addr = data?.address || {};
      const road = addr.road || addr.pedestrian || '';
      const house = addr.house_number ? ` ${addr.house_number}` : '';
      return road ? `${road}${house}` : '';
    } catch (_) {
      return '';
    }
  }

  async function reverseGeocodeCity(lat, lon) {
    try {
      const data = await fetchViaProxyOrDirect(
        `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&format=jsonv2&zoom=14&addressdetails=1&accept-language=hu`
      );
      const addr = data?.address || {};
      return addr.city || addr.town || addr.village || addr.municipality || '';
    } catch (_) {
      return '';
    }
  }

  async function geocodePlaceHungary(query) {
    if (!query || !query.trim()) return null;
    const clean = String(query).trim();
    const isForeign = /\b(becs|wien|vienna|graz|linz|salzburg|pozsony|bratislava|praga|praha|austria|ausztria)\b/i.test(
      normalizePlaceText(clean)
    );
    const countryParam = isForeign ? '' : '&countrycodes=hu';
    const data = await fetchViaProxyOrDirect(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=jsonv2&addressdetails=1&limit=1${countryParam}&accept-language=hu`
    );
    const hit = Array.isArray(data) ? data[0] : null;
    if (!hit) return null;
    const addr = hit.address || {};
    const cityName = addr.city || addr.town || addr.village || addr.municipality || '';
    const baseLabel = hit.display_name ? hit.display_name.split(',')[0].trim() : clean;
    const label = cityName && !baseLabel.toLowerCase().includes(cityName.toLowerCase())
      ? `${baseLabel} (${cityName})`
      : baseLabel;
    return {
      lat: Number(hit.lat),
      lon: Number(hit.lon),
      city: cityName,
      label
    };
  }

  async function geocodeFromCandidates(candidates = []) {
    for (const c of candidates) {
      const hit = await geocodePlaceHungary(c);
      if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lon)) {
        return hit;
      }
    }
    return null;
  }

  async function computeRoadRoute(origin, dest, destLabel = '') {
    if (!origin || !dest) return null;
    const distStraightKm = haversineKm(origin.lat, origin.lon, dest.lat, dest.lon);
    if (distStraightKm < 0.03) {
      latestRoadRoute = {
        targetLabel: destLabel || `${dest.lat.toFixed(5)}, ${dest.lon.toFixed(5)}`,
        distanceText: '0 m',
        durationText: '0 perc'
      };
      updateRouteBar(`Célpont beállítva (a közeledben van): ${latestRoadRoute.targetLabel}`, true);
      return latestRoadRoute;
    }

    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${dest.lon},${dest.lat}?overview=full&geometries=geojson`;
      const data = await fetchViaProxyOrDirect(url);
      const route = data?.routes?.[0];
      if (route && typeof route.distance === 'number' && typeof route.duration === 'number') {
        const distText = formatDistance(route.distance / 1000);
        const durText = formatDurationMinutes(route.duration / 60);
        const label = destLabel || `${dest.lat.toFixed(5)}, ${dest.lon.toFixed(5)}`;

        latestRoadRoute = {
          targetLabel: label,
          distanceText: distText,
          durationText: durText
        };

        if (mapInstance && route.geometry?.coordinates?.length) {
          if (routePolyline) {
            mapInstance.removeLayer(routePolyline);
            routePolyline = null;
          }
          const latLngs = route.geometry.coordinates.map(([lng, lt]) => [lt, lng]);
          routePolyline = L.polyline(latLngs, { color: '#38bdf8', weight: 4, opacity: 0.85 }).addTo(mapInstance);
        }

        updateRouteBar(`Útvonal -> ${label}: ${distText} · ${durText}`, true);
        return latestRoadRoute;
      }
    } catch (_) {}

    const fallbackDist = formatDistance(distStraightKm);
    const estMins = formatDurationMinutes((distStraightKm / 45) * 60);
    const label = destLabel || `${dest.lat.toFixed(5)}, ${dest.lon.toFixed(5)}`;
    latestRoadRoute = {
      targetLabel: label,
      distanceText: fallbackDist,
      durationText: estMins
    };
    updateRouteBar(`Iránypont -> ${label}: ~${fallbackDist} (${estMins})`, true);
    return latestRoadRoute;
  }

  async function setMapPin(lat, lon, customLabel = '', centerMap = true, shouldRoute = true) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (liveGpsCoords && haversineKm(liveGpsCoords.lat, liveGpsCoords.lon, lat, lon) < 0.025 && !customLabel) {
      return;
    }

    revealMapPanel();

    const resolvedLabel = customLabel || await reverseGeocodeStreet(lat, lon) || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    pinnedCoords = { lat, lon, label: resolvedLabel };
    fillSearchBoxWithCandidate(resolvedLabel);

    if (mapInstance) {
      if (!pinMarker) {
        pinMarker = L.marker([lat, lon]).addTo(mapInstance);
      } else {
        pinMarker.setLatLng([lat, lon]);
      }
      pinMarker.bindPopup(`Célpont: ${resolvedLabel}`).openPopup();
      if (centerMap) {
        mapInstance.setView([lat, lon], Math.max(mapInstance.getZoom() || 14, 14));
      }
    }

    if (dom.pinnedCoordLabel) {
      dom.pinnedCoordLabel.textContent = `Cél: ${lat.toFixed(5)}, ${lon.toFixed(5)} (${resolvedLabel})`;
    }
    updateNavLinks(lat, lon, resolvedLabel);

    const origin = liveGpsCoords || null;
    if (shouldRoute && origin) {
      await computeRoadRoute(origin, pinnedCoords, resolvedLabel);
    } else {
      latestRoadRoute = {
        targetLabel: resolvedLabel,
        distanceText: '',
        durationText: ''
      };
      updateRouteBar(`Célpont kijelölve: ${resolvedLabel}`, true);
    }
  }

  function clearPin() {
    pinnedCoords = null;
    latestRoadRoute = null;
    candidateItems = [];
    candidateAddresses = [];
    candidateIndex = 0;
    if (candidateBarEl) {
      candidateBarEl.innerHTML = '';
      candidateBarEl.classList.add('hidden');
    }
    if (mapInstance && pinMarker) {
      mapInstance.removeLayer(pinMarker);
      pinMarker = null;
    }
    if (mapInstance && routePolyline) {
      mapInstance.removeLayer(routePolyline);
      routePolyline = null;
    }
    if (dom.pinnedCoordLabel) {
      dom.pinnedCoordLabel.textContent = 'Nincs rögzített pont';
    }
    const inputEl = dom.geoSearchInput || document.getElementById('geo-search-input');
    if (inputEl) {
      inputEl.value = '';
    }
    updateNavLinks(null, null, '');
    updateRouteBar('', false);
  }

  function clearPoiMarkers() {
    if (poiLayerGroup) {
      poiLayerGroup.clearLayers();
    }
  }

  function cycleCandidateAddress() {
    if (!candidateAddresses.length) return '';
    const addr = candidateAddresses[candidateIndex % candidateAddresses.length];
    candidateIndex += 1;
    fillSearchBoxWithCandidate(addr);
    return addr;
  }

  async function renderPoiMarkers(items = []) {
    if (!Array.isArray(items) || !items.length) return;

    const anchor = liveGpsCoords || pinnedCoords || DEFAULT_FALLBACK_COORDS;
    const sortedItems = [...items]
      .sort((a, b) => {
        const distA = (typeof a.lat === 'number' && typeof a.lon === 'number')
          ? haversineKm(anchor.lat, anchor.lon, a.lat, a.lon)
          : (typeof a.distKm === 'number' ? a.distKm : 99999);
        const distB = (typeof b.lat === 'number' && typeof b.lon === 'number')
          ? haversineKm(anchor.lat, anchor.lon, b.lat, b.lon)
          : (typeof b.distKm === 'number' ? b.distKm : 99999);
        return distA - distB;
      })
      .slice(0, MAX_POI_RESULTS);

    candidateItems = sortedItems;
    candidateAddresses = sortedItems
      .map(it => it.addr || it.name || '')
      .filter(Boolean);
    candidateIndex = 0;

    renderCandidateButtons(sortedItems);

    if (candidateAddresses.length) {
      fillSearchBoxWithCandidate(candidateAddresses[0]);
      candidateIndex = 1;
    }

    revealMapPanel();
    if (!mapInstance) return;

    if (!poiLayerGroup) {
      poiLayerGroup = L.layerGroup().addTo(mapInstance);
    } else {
      poiLayerGroup.clearLayers();
    }

    const bounds = [];

    for (const it of sortedItems) {
      if (typeof it.lat !== 'number' || typeof it.lon !== 'number') continue;
      const title = it.addr || it.name || 'Találat';
      const distKm = haversineKm(anchor.lat, anchor.lon, it.lat, it.lon);
      const popupText = Number.isFinite(distKm) ? `${title} (~${formatDistance(distKm)})` : title;
      const marker = L.circleMarker([it.lat, it.lon], {
        radius: 8,
        color: '#f59e0b',
        fillColor: '#fbbf24',
        fillOpacity: 0.9,
        weight: 2
      }).bindPopup(popupText);
      marker.on('click', async () => {
        await setMapPin(it.lat, it.lon, title, true, true);
      });
      poiLayerGroup.addLayer(marker);
      bounds.push([it.lat, it.lon]);
    }

    if (bounds.length) {
      if (liveGpsCoords) bounds.push([liveGpsCoords.lat, liveGpsCoords.lon]);
      if (pinnedCoords) bounds.push([pinnedCoords.lat, pinnedCoords.lon]);
      setTimeout(() => {
        try {
          mapInstance.invalidateSize();
          mapInstance.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
        } catch (_) {}
      }, 150);
    }
  }

  async function applyPosition(pos, isLive = false) {
    const lat = pos.coords.latitude;
    const lon = pos.coords.longitude;
    const acc = Math.round(pos.coords.accuracy || 0);
    const streetLabel = await reverseGeocodeStreet(lat, lon);
    const cityLabel = await reverseGeocodeCity(lat, lon);
    liveGpsCoords = {
      lat,
      lon,
      city: cityLabel,
      label: [cityLabel, streetLabel].filter(Boolean).join(', ') || `${lat.toFixed(5)}, ${lon.toFixed(5)}`
    };

    ensureSalonMap();
    if (mapInstance) {
      if (!gpsMarker) {
        gpsMarker = L.circleMarker([lat, lon], {
          radius: 8,
          color: '#10b981',
          fillColor: '#34d399',
          fillOpacity: 0.9,
          weight: 2
        }).addTo(mapInstance).bindPopup('Jelenlegi helyadat (itt vagy)');
      } else {
        gpsMarker.setLatLng([lat, lon]);
      }

      if (acc > 0) {
        if (!gpsAccuracyCircle) {
          gpsAccuracyCircle = L.circle([lat, lon], { radius: acc, color: '#10b981', weight: 1, fillOpacity: 0.1 }).addTo(mapInstance);
        } else {
          gpsAccuracyCircle.setLatLng([lat, lon]).setRadius(acc);
        }
      }

      if (!isLive || !pinnedCoords) {
        mapInstance.setView([lat, lon], Math.max(mapInstance.getZoom() || 15, 15));
      }
    }

    if (dom.geoStatusSub) {
      dom.geoStatusSub.textContent = `Jelenlegi helyadat: ${lat.toFixed(5)}, ${lon.toFixed(5)} (±${acc} m)${liveGpsCoords.label ? ' · ' + liveGpsCoords.label : ''}`;
    }

    if (pinnedCoords && haversineKm(lat, lon, pinnedCoords.lat, pinnedCoords.lon) >= 0.03) {
      await computeRoadRoute(liveGpsCoords, pinnedCoords, pinnedCoords.label);
    }
  }

  function switchToCurrentLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'A böngésző nem támogatja a GPS-t.';
        resolve(null);
        return;
      }
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'Pontos GPS-helyadat lekérése...';
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          await applyPosition(pos, false);
          resolve(liveGpsCoords);
        },
        (err) => {
          if (dom.geoStatusSub) dom.geoStatusSub.textContent = `GPS hiba: ${err.message}`;
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }

  function startLiveGps() {
    if (!navigator.geolocation) {
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'A böngésző nem támogatja az élő GPS-t.';
      applyLiveGpsButtonStyle(false);
      return;
    }
    if (watchId !== null) {
      applyLiveGpsButtonStyle(true);
      return;
    }
    applyLiveGpsButtonStyle(true);
    watchId = navigator.geolocation.watchPosition(
      (pos) => { applyPosition(pos, true); },
      (err) => {
        if (dom.geoStatusSub) dom.geoStatusSub.textContent = `Élő GPS hiba: ${err.message}`;
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  function stopLiveGps() {
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    applyLiveGpsButtonStyle(false);
  }

  function ensureSalonMap() {
    applyLiveGpsButtonStyle(watchId !== null);
    if (mapInstance || !dom.salonMap || typeof L === 'undefined') return;
    const anchor = liveGpsCoords || pinnedCoords || DEFAULT_FALLBACK_COORDS;
    mapInstance = L.map(dom.salonMap).setView([anchor.lat, anchor.lon], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(mapInstance);

    mapInstance.on('click', async (e) => {
      await setMapPin(e.latlng.lat, e.latlng.lng, '', true, true);
    });
  }

  return {
    ensureSalonMap,
    getMapInstance: () => mapInstance,
    setMapPin,
    clearPin,
    clearPoiMarkers,
    renderPoiMarkers,
    cycleCandidateAddress,
    geocodePlaceHungary,
    geocodeFromCandidates,
    reverseGeocodeStreet,
    reverseGeocodeCity,
    switchToCurrentLocation,
    startLiveGps,
    stopLiveGps,
    isLiveGpsActive: () => watchId !== null,
    getPinnedCoords: () => pinnedCoords,
    getLiveGpsCoords: () => liveGpsCoords,
    getAnchorCoords: () => pinnedCoords || liveGpsCoords,
    getLatestRoadRoute: () => latestRoadRoute,
    getCandidateItems: () => candidateItems
  };
}
