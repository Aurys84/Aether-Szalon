# Aether-Szalon & Echo-Kör

Kísérleti, közös kontextusú beszélgető- és műhelyfelület, ahol két AI-karakter, **Lilla** és **Kódex**, ugyanarra a felhasználói üzenetre reagál egymást kiegészítve. A felület emellett gyakorlati eszközöket is tartalmaz: piaci keresőlinkeket, GPS- és térképfunkciókat, helyi tudásbázist, valamint export- és importlehetőséget.

> **Státusz:** aktív kísérleti fejlesztés. A projekt modularizálása folyamatban van, ezért a kódbázisban működő funkciók, félkész rétegek és jelenleg nem bekötött modulok is találhatók. Ez a README a ténylegesen működő állapotot írja le, nem a tervezett végeredményt.

## Szereplők

- **Lilla** közvetlen, szívélyes beszélgetőpartner. Válaszai rövidek és lendületesek; a modellhőmérséklete `0.35`.
- **Kódex** higgadt, tárgyilagos elemző. Válaszai rövidek és lényegre törők; a modellhőmérséklete `0.15`.

Mindkét karakter jelenleg ugyanazt a modellt használja: `openai/gpt-oss-120b`. A különbséget a rendszerprompt és a hőmérséklet adja.

A karakterek egymás után válaszolnak. Kódex megkapja Lilla aktuális válaszát is, ezért reagálhat rá és elkerülheti az ismétlést. A promptok tiltják a kitalált tényeket, eseményeket és a hamis fizikai környezetet: az Aether-Szalon digitális beszélgetőtér, nem kávézó vagy más valós helyszín.

## Kontextus és memória

Egy válasz elkészítéséhez a karakterek megkapják:

- a felhasználó aktuális üzenetét;
- a legutóbbi hat üzenetet a közös előzményből;
- a korábbi beszélgetés rövid, automatikusan frissülő összefoglalóját;
- Kódex esetében Lilla aktuális válaszát is.

Az adatok jelenleg elsősorban a böngésző `localStorage` tárában maradnak:

- az üzenetekből legfeljebb az utolsó 40 őrződik meg;
- a memóriafoglaló, a tudásbázis és a beállítások szintén helyben tárolódnak;
- az export és import JSON-fájllal működik.

A `js/db.js` tartalmaz egy IndexedDB-réteget is, de az üzenetek és a tudásbázis jelenleg nem ezen keresztül tárolódnak. A modul egyelőre főként konfigurációolvasásra és későbbi átalakítás alapjaként van jelen.

## Eszközök és felület

A frontend egyoldalas HTML-, CSS/Tailwind- és JavaScript-alkalmazás. GitHub Pages környezetben futtatható, manifesttel és ikonokkal rendelkezik.

A felületen elérhető többek között:

- közös beszélgetési felület Lillával és Kódexszel;
- munka-, piac-, szakember-, közlekedési, tudás- és médiajellegű menüpontok és külső keresőlinkek;
- GPS-helymeghatározás, térkép, címkeresés és navigációs hivatkozások;
- kézzel bővíthető és kereshető helyi tudásbázis;
- beszélgetés, memóriafoglaló és tudásbázis exportja, illetve importja;
- alap- és karakterenkénti API-beállítások.

A `worker.js` egy külön Cloudflare Worker-proxy, amely csak meghatározott HTTPS-forrásokat enged át. A jelenlegi beszélgetési folyamat azonban nem minden külső adatforrást használ automatikusan.

## Modell- és API-beállítás

Az API-kulcsot a felület beállításaiban kell megadni. A kulcs nem része a repónak, hanem a felhasználó böngészőjében tárolódik.

A kód több konfigurációt is kipróbálhat tartalékként: a karakter saját beállítását, a másik karakter beállítását és az alapbeállítást. A végpont és az API-kulcs így tartalékolható.

Fontos jelenlegi korlát: a felületen megadható modellnév ellenére a `js/round.js` minden hívásban az `openai/gpt-oss-120b` modellt használja. A karakterenkénti modellválasztás tehát még nincs ténylegesen bekötve.

API-kulcs nélkül a karakterek rövid helyi tartalékválaszt adnak.

## Kódstruktúra

- `index.html` – a felület szerkezete és menürendszere.
- `js/app.js` – az alkalmazás fő vezérlése, állapotkezelése, renderelése és eseménykezelése.
- `js/round.js` – Lilla és Kódex szereppromptjai, a közös válaszadási kör és az API-hívások.
- `js/channels.js` – külső adatforrások, helyi tudáskeresés és szándékfelismerés előkészített logikája.
- `js/map.js` – térkép- és GPS-funkciók.
- `js/panels-market.js` – piaci panel és keresőlinkek.
- `js/location-filter.js` – helynevek és bemenetek tisztítása.
- `js/db.js` – konfigurációolvasás és előkészített IndexedDB-réteg.
- `worker.js` – engedélyezett külső forrásokhoz készült proxy.
- `manifest.json`, `sw.js` – PWA-hoz kapcsolódó fájlok.

## Ismert korlátok

- A `js/channels.js` külső adatlekérő és tudásbázis-kereső logikája jelenleg nincs bekötve a beszélgetési körbe. A tudásbázis kézzel kereshető, de a találatok nem kerülnek automatikusan Lilla és Kódex kontextusába.
- Az IndexedDB-réteg nagyrészt kihasználatlan; a tényleges tárolás `localStorage`-alapú.
- A karakterenkénti modellbeállítás még nem érvényesül, mert a modell neve a körvezérlőben rögzített.
- A Stop gomb nem szakítja meg ténylegesen a már elindított API-kérést, csak a további feldolgozást állítja le.
- A GPS-állapot mentésében ismert hiba van, ezért az állapot böngészőfrissítés után nem feltétlenül áll vissza.
- A `sw.js` service worker nincs regisztrálva az alkalmazásban, és offline gyorsítótárat sem tartalmaz. A projekt ezért jelenleg nem tekinthető teljes értékű offline PWA-nak.
- Automatizált tesztek és csomagkezelő konfiguráció jelenleg nincsenek a repóban.

## Biztonság és adatkezelés

- API-kulcsot vagy személyes adatot ne tölts fel a publikus repóba.
- Az API-kulcs a böngésző helyi tárában marad. Közös vagy idegen eszközön ezt figyelembe kell venni.
- A GitHub Pages felület nem ír vissza automatikusan a repóba.
- Az importált JSON-fájlok tartalma a böngésző helyi állapotába kerül; csak megbízható forrásból származó exportot érdemes importálni.
- A külső szolgáltatásokra mutató linkek és API-hívások az adott szolgáltató feltételei szerint működnek.

## Fejlesztési irány

A következő logikus lépések:

1. egységesíteni a konfiguráció és a memória tárolását;
2. bekötni a tudásbázist és a külső forrásokat a karakterek kontextusába;
3. ténylegesen engedélyezni a karakterenkénti modellválasztást;
4. javítani a GPS-mentést és az API-hívások megszakítását;
5. eltávolítani vagy befejezni a kihasználatlan modulokat;
6. teszteket adni a kritikus beszélgetési és tárolási folyamatokhoz.

Az Aether-Szalon célja nem az, hogy a karakterek mindentudónak tettessék magukat, hanem hogy közös kontextusban, eltérő hangon, kitalált tények nélkül tudjanak együtt gondolkodni a felhasználóval.
