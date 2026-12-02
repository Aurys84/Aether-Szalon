<!DOCTYPE html>
<html lang="hu">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aether-Szalon · Echo-Kör</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    crossorigin=""
  />
  <script
    src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    crossorigin=""
  ></script>
  <style>
    html, body {
      min-height: 100%;
      background-color: #030712;
      color: #f3f4f6;
      overflow-x: hidden;
    }
    #salon-map {
      width: 100%;
      height: 300px;
      border-radius: 0.75rem;
      position: relative;
      z-index: 1;
    }
    select, input, button, textarea {
      position: relative;
      z-index: 2;
    }
  </style>
</head>
<body class="bg-gray-950 text-gray-100 min-h-screen flex flex-col">
  <div class="max-w-6xl w-full mx-auto flex-1 flex flex-col p-3 sm:p-5 gap-3">
    <!-- Fejléc és felső menügombok -->
    <header class="bg-gray-900/95 border border-gray-800 rounded-2xl p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 font-bold text-base shrink-0">
            Æ
          </div>
          <div class="min-w-0">
            <h1 class="text-base sm:text-lg font-bold tracking-tight text-white truncate">
              Aether-Szalon · Echo-Kör
            </h1>
            <div id="status-line" class="text-xs text-gray-400 truncate">
              Kész · GPS tartózkodási hely alap
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button id="toggle-geo-btn" type="button" class="text-xs bg-sky-700 hover:bg-sky-600 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            GPS &amp; Térkép
          </button>
          <button id="toggle-company-btn" type="button" class="text-xs bg-teal-700 hover:bg-teal-600 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Cégkereső
          </button>
          <button id="toggle-market-btn" type="button" class="text-xs bg-amber-700 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Piac
          </button>
          <a href="https://menetrendek.hu" target="_blank" rel="noopener noreferrer" class="text-xs bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-1.5 rounded-xl font-medium">
            Menetrendek.hu
          </a>
          <a href="https://emma.mav.hu" target="_blank" rel="noopener noreferrer" class="text-xs bg-emerald-900 hover:bg-emerald-800 text-emerald-100 px-3 py-1.5 rounded-xl font-medium">
            EMMA
          </a>
          <button id="toggle-kb-btn" type="button" class="text-xs bg-purple-800 hover:bg-purple-700 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Tudásbázis
          </button>
          <button id="export-chat-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-200 px-3 py-1.5 rounded-xl font-medium border border-gray-700 cursor-pointer">
            Export
          </button>
          <button id="import-chat-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-200 px-3 py-1.5 rounded-xl font-medium border border-gray-700 cursor-pointer">
            Import
          </button>
          <input id="import-file-input" type="file" accept="application/json" class="hidden" />
          <button id="toggle-settings-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-200 px-3 py-1.5 rounded-xl font-medium border border-gray-700 cursor-pointer">
            ⚙ Beállítások
          </button>
        </div>
      </div>

      <!-- Csatornakereső sor (egyértelmű, nem csúszik egymásra) -->
      <div class="flex flex-col md:flex-row gap-2 pt-2 border-t border-gray-800/80">
        <select
          id="topic-select"
          aria-label="Témakör"
          class="md:w-52 shrink-0 bg-gray-950 border border-indigo-600/60 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-indigo-400"
        >
          <option value="auto">Automata (16 csatorna)</option>
          <option value="geo">GPS &amp; Térkép / Útvonal</option>
          <option value="jobs">Állások</option>
          <option value="trade">Piac &amp; Adásvétel</option>
          <option value="vehicle">Jármű &amp; VIN</option>
          <option value="tech">Műszaki &amp; Kisgép</option>
          <option value="weather">Időjárás</option>
          <option value="fx">Devizaárfolyam</option>
          <option value="holidays">Ünnepnapok</option>
          <option value="safety">Biztonság (FDA)</option>
          <option value="wiki">Wikipédia / Wikidata</option>
          <option value="local_kb">Saját tudásbázis</option>
        </select>

        <select
          id="subtopic-select"
          aria-label="Alcsatorna"
          class="md:w-60 shrink-0 bg-gray-950 border border-emerald-700/60 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-400"
        >
          <option value="all">Minden automatikus csatorna</option>
        </select>

        <div id="job-filter-wrap" class="md:w-44 shrink-0 hidden">
          <input
            id="job-filter-input"
            type="text"
            placeholder="Város / megye..."
            class="w-full bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-400"
          />
        </div>

        <div class="flex-1 flex gap-2 min-w-0">
          <input
            id="channel-search-input"
            type="text"
            placeholder="Kulcsszó bármely témához (pl. autószerelő, EUR HUF, időjárás)..."
            class="flex-1 min-w-0 bg-gray-950 border border-sky-700/60 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-sky-400"
          />
          <button
            id="channel-search-btn"
            type="button"
            class="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 cursor-pointer"
          >
            Csatornakeresés
          </button>
        </div>
      </div>

      <div id="channel-guide-text" class="text-xs text-sky-200/90 bg-sky-950/30 border border-sky-800/50 rounded-xl px-3 py-2">
        Tipp: Írj be 1–3 konkrét kulcsszót (pl. tárgy + város, devizapár vagy alvázszám), és az automata kiválasztja a megfelelő csatornát.
      </div>
    </header>

    <!-- Cégkereső fiók (100 görgethető szakma + több forrás: Overpass, Nominatim, Wikidata, Saját tudásbázis) -->
    <section id="company-panel" class="hidden bg-gray-900/95 border border-teal-700/50 rounded-2xl p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-teal-300">Cégkereső · Szolgáltatások és vállalkozások</h2>
          <p class="text-[11px] text-gray-400">
            100 görgethető szakma + saját tudásbázis, Wikidata, Overpass és Nominatim források.
          </p>
        </div>
        <span class="text-[11px] text-teal-200/80 bg-teal-950/60 border border-teal-800/60 px-2.5 py-1 rounded-lg">
          100 szakma · Több csatorna
        </span>
      </div>

      <div class="flex flex-col lg:flex-row gap-2">
        <select
          id="company-trade-select"
          aria-label="Szolgáltatási szakmák (100 db)"
          class="lg:w-72 shrink-0 bg-gray-950 border border-teal-600/70 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-teal-400"
        >
          <option value="">— Szolgáltatási szakmák (100 db) —</option>
        </select>

        <input
          id="company-sector-input"
          type="text"
          placeholder="Szakma vagy cégkulcsszó..."
          class="flex-1 min-w-0 bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-teal-400"
        />

        <div class="flex gap-2 lg:w-80 shrink-0">
          <input
            id="company-city-input"
            type="text"
            placeholder="Település (GPS helyadat)"
            class="flex-1 min-w-0 bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-teal-400"
          />
          <button
            id="company-search-btn"
            type="button"
            class="bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 cursor-pointer"
          >
            Cégkeresés
          </button>
        </div>
      </div>

      <div id="company-status-line" class="text-xs text-teal-200">
        Válassz szakmát a görgethető listából, vagy írj be keresőszót, majd kattints a „Cégkeresés” gombra.
      </div>
      <div id="company-results-list" class="space-y-1.5 max-h-72 overflow-y-auto pr-1"></div>
    </section>

    <!-- GPS & Térkép fiók -->
    <section id="geo-panel" class="hidden bg-gray-900/95 border border-sky-700/50 rounded-2xl p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <button id="current-loc-btn" type="button" class="text-xs bg-sky-700 hover:bg-sky-600 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Jelenlegi helyadat
          </button>
          <button id="live-gps-btn" type="button" class="text-xs bg-emerald-800 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Élő GPS: KI
          </button>
          <button id="clear-pin-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-200 px-3 py-1.5 rounded-xl font-medium border border-gray-700 cursor-pointer">
            Pont törlése
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button id="lead-there-btn" type="button" class="text-xs bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-xl font-semibold cursor-pointer">
            Vezess oda
          </button>
          <a id="open-gmaps-link" href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer" class="text-xs bg-blue-700 hover:bg-blue-600 text-white px-3 py-1.5 rounded-xl font-medium">
            Google Maps
          </a>
          <a id="open-waze-link" href="https://waze.com/ul" target="_blank" rel="noopener noreferrer" class="text-xs bg-cyan-800 hover:bg-cyan-700 text-white px-3 py-1.5 rounded-xl font-medium">
            Waze
          </a>
          <button id="close-geo-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 px-3 py-1.5 rounded-xl font-medium border border-gray-700 cursor-pointer">
            Bezár
          </button>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-2">
        <input id="geo-search-input" type="text" placeholder="Célpont vagy hely neve (pl. utca, város, szerviz)..." class="flex-1 min-w-0 bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2.5 focus:outline-none focus:border-sky-400" />
        <button id="geo-search-btn" type="button" class="bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 cursor-pointer">
          Keresés térképen
        </button>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300">
        <div id="geo-status-sub">GPS tartózkodási hely alap</div>
        <div id="pinned-coord-label" class="text-sky-300 font-medium">Nincs rögzített pont</div>
      </div>

      <div id="route-summary-bar" class="hidden text-xs text-emerald-200 bg-emerald-950/60 border border-emerald-700/60 rounded-xl px-3 py-2 font-medium"></div>

      <div id="salon-map" class="border border-gray-800"></div>
    </section>

    <!-- Piac fiók -->
    <section id="market-panel" class="hidden bg-gray-900/95 border border-amber-700/50 rounded-2xl p-3.5 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-amber-300">Piac &amp; Árkeret</h2>
        <span class="text-[11px] text-gray-400">Alap: GPS tartózkodási hely</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <input id="market-item-input" type="text" placeholder="Keresett / eladó tárgy..." class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="market-city-input" type="text" placeholder="Település (GPS helyadat)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="market-min-price-input" type="number" placeholder="Min. ár (Ft)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="market-max-price-input" type="number" placeholder="Max. ár (Ft)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <button id="market-apply-btn" type="button" class="text-xs bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-xl font-semibold cursor-pointer">
            Szűrők alkalmazása
          </button>
          <button id="market-map-shop-btn" type="button" class="text-xs bg-sky-700 hover:bg-sky-600 text-white px-3 py-1.5 rounded-xl font-medium cursor-pointer">
            Szaküzlet a térképen
          </button>
        </div>

        <div class="flex flex-wrap gap-2 text-xs">
          <a id="vatera-link" href="https://www.vatera.hu" target="_blank" rel="noopener noreferrer" class="bg-gray-800 hover:bg-gray-700 text-amber-200 px-3 py-1.5 rounded-xl border border-gray-700">Vatera</a>
          <a id="jofogas-link" href="https://www.jofogas.hu" target="_blank" rel="noopener noreferrer" class="bg-gray-800 hover:bg-gray-700 text-amber-200 px-3 py-1.5 rounded-xl border border-gray-700">Jófogás</a>
          <a id="temu-link" href="https://www.temu.com" target="_blank" rel="noopener noreferrer" class="bg-gray-800 hover:bg-gray-700 text-amber-200 px-3 py-1.5 rounded-xl border border-gray-700">Temu</a>
          <a id="ebay-link" href="https://www.ebay.com" target="_blank" rel="noopener noreferrer" class="bg-gray-800 hover:bg-gray-700 text-amber-200 px-3 py-1.5 rounded-xl border border-gray-700">eBay</a>
        </div>
      </div>
    </section>

    <!-- Tudásbázis fiók -->
    <section id="kb-panel" class="hidden bg-gray-900/95 border border-purple-700/50 rounded-2xl p-3.5 space-y-3">
      <h2 class="text-sm font-bold text-purple-300">Saját helyi tudásbázis (a Cégkeresőben is előkerül!)</h2>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input id="kb-keywords-input" type="text" placeholder="Kulcsszavak (pl. villanyszerelő, Szombathely, Kovács)..." class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="kb-fact-input" type="text" placeholder="Cég / szakember neve, település, infó..." class="sm:col-span-2 bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
      </div>
      <div class="flex justify-end">
        <button id="kb-add-btn" type="button" class="text-xs bg-purple-600 hover:bg-purple-500 text-white px-4 py-1.5 rounded-xl font-semibold cursor-pointer">
          Tétel hozzáadása
        </button>
      </div>
      <div id="kb-list" class="space-y-1.5 max-h-52 overflow-y-auto"></div>
    </section>

    <!-- Beállítások fiók -->
    <section id="settings-panel" class="hidden bg-gray-900/95 border border-gray-700 rounded-2xl p-3.5 space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-bold text-gray-200">API és modell beállítások</h2>
        <div class="flex gap-1 bg-gray-950 p-1 rounded-xl border border-gray-800">
          <button type="button" data-member="lilla" class="member-tab text-xs px-3 py-1 rounded-lg bg-gray-800 text-white font-medium cursor-pointer">Lilla</button>
          <button type="button" data-member="kodex" class="member-tab text-xs px-3 py-1 rounded-lg text-gray-400 font-medium cursor-pointer">Kódex</button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <input id="endpoint-input" type="text" placeholder="API Endpoint URL" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="model-input" type="text" placeholder="Modell név" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="max-tokens-input" type="number" placeholder="Max tokens" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        <input id="api-key-input" type="password" placeholder="API Key" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
      </div>

      <div class="border-t border-gray-800 pt-2.5 space-y-2">
        <div class="flex items-center justify-between">
          <span id="member-override-label" class="text-xs text-gray-400">Lilla az alap beállításokat használja.</span>
          <button id="clear-member-override-btn" type="button" class="text-xs text-rose-400 hover:text-rose-300 cursor-pointer">
            Felülírás törlése
          </button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="member-endpoint-input" type="text" placeholder="Egyéni Endpoint (opcionális)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
          <input id="member-model-input" type="text" placeholder="Egyéni Modell (opcionális)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
          <input id="member-api-key-input" type="password" placeholder="Egyéni API Key (opcionális)" class="bg-gray-950 border border-gray-700 text-gray-100 text-xs rounded-xl px-3 py-2" />
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2">
        <div id="settings-status" class="text-xs text-gray-400"></div>
        <div class="flex gap-2">
          <button id="test-api-btn" type="button" class="text-xs bg-gray-800 hover:bg-gray-700 text-gray-100 px-3 py-1.5 rounded-xl border border-gray-700 cursor-pointer">
            API Teszt
          </button>
          <button id="save-settings-btn" type="button" class="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-1.5 rounded-xl font-semibold cursor-pointer">
            Mentés
          </button>
        </div>
      </div>
    </section>

    <!-- Beszélgetési folyam -->
    <main id="chat-feed" class="flex-1 bg-gray-900/50 border border-gray-800 rounded-2xl p-3.5 space-y-2.5 overflow-y-auto min-h-[260px]"></main>

    <!-- Üzenetküldő sáv -->
    <footer class="bg-gray-900/90 border border-gray-800 rounded-2xl p-3 flex items-end gap-2">
      <textarea
        id="user-input"
        rows="1"
        placeholder="Írj Lilla és Kódexnek..."
        class="flex-1 min-w-0 bg-gray-950 border border-gray-700 text-gray-100 text-sm rounded-xl px-3.5 py-2.5 resize-none focus:outline-none focus:border-emerald-400"
      ></textarea>
      <button id="send-btn" type="button" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 cursor-pointer">
        Küldés
      </button>
      <button id="stop-btn" type="button" class="hidden bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 cursor-pointer">
        Megállít
      </button>
      <button id="clear-btn" type="button" class="bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-medium px-3 py-2.5 rounded-xl border border-gray-700 shrink-0 cursor-pointer">
        Törlés
      </button>
    </footer>
  </div>

  <script type="module" src="./app.js"></script>
</body>
</html>
