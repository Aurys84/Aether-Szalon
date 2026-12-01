export const GMAPS_URL = 'https://www.google.com/maps';
export const WAZE_URL = 'https://waze.com/ul';

export const PLACE_NICKNAMES = {
  sari: 'Sárvár',
  sarika: 'Sárvár',
  szombathelyi: 'Szombathely',
  minerva: 'Szombathely, Minerva lakópark',
  bathyany: 'Batthyány utca',
  batthyany: 'Batthyány utca'
};

export function normalizePlaceText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolvePlaceNicknames(text) {
  let out = String(text || '');
  for (const [nick, full] of Object.entries(PLACE_NICKNAMES)) {
    const rx = new RegExp(`\\b${nick}\\b`, 'gi');
    out = out.replace(rx, full);
  }
  return out;
}

export function extractExplicitCityFromText(text) {
  const resolved = resolvePlaceNicknames(text);
  const cities = [
    'Sárvár', 'Szombathely', 'Budapest', 'Győr', 'Sopron', 'Nyergesújfalu',
    'Kőszeg', 'Celldömölk', 'Körmend', 'Szentgotthárd', 'Vép', 'Bük', 'Répcelak',
    'Zalaegerszeg', 'Veszprém', 'Székesfehérvár', 'Debrecen', 'Szeged', 'Pécs', 'Miskolc'
  ];
  const norm = normalizePlaceText(resolved);
  for (const c of cities) {
    if (norm.includes(normalizePlaceText(c))) return c;
  }
  return '';
}

export function extractRouteEndpointsFromText(text) {
  const resolved = resolvePlaceNicknames(text).trim();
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
  let candidateAddresses = [];
  let candidateIndex = 0;

  function revealMapPanel() {
    if (dom.geoPanel?.classList.contains('hidden')) {
      dom.geoPanel.classList.remove('hidden');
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

  function updateNavLinks(lat, lon) {
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const coordStr = `${lat},${lon}`;
      if (dom.openGmapsLink) {
        dom.openGmapsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordStr)}`;
      }
      if (dom.openWazeLink) {
        dom.openWazeLink.href = `https://waze.com/ul?ll=${encodeURIComponent(coordStr)}&navigate=yes`;
      }
    } else {
      if (dom.openGmapsLink) dom.openGmapsLink.href = GMAPS_URL;
      if (dom.openWazeLink) dom.openWazeLink.href = WAZE_URL;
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

  async function reverseGeocodeStreet(lat, lon) {
    try {
      const data = await fetchViaProxyOrDirect(
        `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&format=jsonv2&zoom=18&addressdetails=1&accept-language=hu`
      );
      const addr = data?.address || {};
      const city = addr.city || addr.town || addr.village || addr.municipality || '';
      const road = addr.road || addr.pedestrian || addr.industrial || addr.suburb || '';
      const house = addr.house_number ? ` ${addr.house_number}` : '';
      const combined = [city, road ? `${road}${house}` : ''].filter(Boolean).join(', ');
      return combined || (data?.display_name ? data.display_name.split(',').slice(0, 2).join(',').trim() : '');
    } catch (_) {
      return '';
    }
  }

  async function geocodePlaceHungary(query) {
    if (!query || !query.trim()) return null;
    const clean = resolvePlaceNicknames(query).trim();
    const data = await fetchViaProxyOrDirect(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=jsonv2&limit=1&countrycodes=hu&accept-language=hu`
    );
    const hit = Array.isArray(data) ? data[0] : null;
    if (!hit) return null;
    return {
      lat: Number(hit.lat),
      lon: Number(hit.lon),
      label: hit.display_name ? hit.display_name.split(',').slice(0, 2).join(', ').trim() : clean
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
        targetLabel: destLabel || `${dest.lat.toFixed(4)}, ${dest.lon.toFixed(4)}`,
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
        const label = destLabel || `${dest.lat.toFixed(4)}, ${dest.lon.toFixed(4)}`;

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
    const label = destLabel || `${dest.lat.toFixed(4)}, ${dest.lon.toFixed(4)}`;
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

    const resolvedLabel = customLabel || await reverseGeocodeStreet(lat, lon) || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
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
      dom.pinnedCoordLabel.textContent = `Cél: ${lat.toFixed(4)}, ${lon.toFixed(4)} (${resolvedLabel})`;
    }
    updateNavLinks(lat, lon);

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
    candidateAddresses = [];
    candidateIndex = 0;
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
    if (dom.geoSearchInput) {
      dom.geoSearchInput.value = '';
    }
    updateNavLinks(null, null);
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
    revealMapPanel();

    candidateAddresses = items
      .map(it => it.addr || it.name || '')
      .filter(Boolean);
    candidateIndex = 0;

    if (candidateAddresses.length) {
      fillSearchBoxWithCandidate(candidateAddresses[0]);
      candidateIndex = 1;
    }

    if (!mapInstance) return;

    if (!poiLayerGroup) {
      poiLayerGroup = L.layerGroup().addTo(mapInstance);
    } else {
      poiLayerGroup.clearLayers();
    }

    const bounds = [];

    for (const it of items) {
      if (typeof it.lat !== 'number' || typeof it.lon !== 'number') continue;
      const title = it.addr || it.name || 'Találat';
      const marker = L.circleMarker([it.lat, it.lon], {
        radius: 8,
        color: '#f59e0b',
        fillColor: '#fbbf24',
        fillOpacity: 0.9,
        weight: 2
      }).bindPopup(title);
      marker.on('click', () => {
        fillSearchBoxWithCandidate(title);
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
    liveGpsCoords = { lat, lon, label: streetLabel || `${lat.toFixed(4)}, ${lon.toFixed(4)}` };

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
      dom.geoStatusSub.textContent = `Jelenlegi helyadat: ${lat.toFixed(4)}, ${lon.toFixed(4)} (±${acc} m)${streetLabel ? ' · ' + streetLabel : ''}`;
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
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'Helyadat lekérése...';
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          await applyPosition(pos, false);
          resolve(liveGpsCoords);
        },
        (err) => {
          if (dom.geoStatusSub) dom.geoStatusSub.textContent = `GPS hiba: ${err.message}`;
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  function startLiveGps() {
    if (!navigator.geolocation) {
      if (dom.geoStatusSub) dom.geoStatusSub.textContent = 'A böngésző nem támogatja az élő GPS-t.';
      return;
    }
    if (watchId !== null) return;
    if (dom.liveGpsBtn) {
      dom.liveGpsBtn.textContent = 'Élő GPS: BE';
      dom.liveGpsBtn.classList.remove('bg-emerald-700', 'hover:bg-emerald-600');
      dom.liveGpsBtn.classList.add('bg-amber-600', 'hover:bg-amber-500');
    }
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
    if (dom.liveGpsBtn) {
      dom.liveGpsBtn.textContent = 'Élő GPS: KI';
      dom.liveGpsBtn.classList.remove('bg-amber-600', 'hover:bg-amber-500');
      dom.liveGpsBtn.classList.add('bg-emerald-700', 'hover:bg-emerald-600');
    }
  }

  function ensureSalonMap() {
    if (mapInstance || !dom.salonMap || typeof L === 'undefined') return;
    const startLat = liveGpsCoords?.lat || 47.2468;
    const startLon = liveGpsCoords?.lon || 16.9394;
    mapInstance = L.map(dom.salonMap).setView([startLat, startLon], 13);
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
    switchToCurrentLocation,
    startLiveGps,
    stopLiveGps,
    isLiveGpsActive: () => watchId !== null,
    getPinnedCoords: () => pinnedCoords,
    getLiveGpsCoords: () => liveGpsCoords,
    getAnchorCoords: () => pinnedCoords || liveGpsCoords,
    getLatestRoadRoute: () => latestRoadRoute
  };
}
