# Aether-Szalon & Echo-Kör

Kísérleti, közös kontextusú beszélgető- és műhelyszoba, ahol több AI-karakter / modell egymást kiegészítve, nem versengve reagál egy adott témára, poénra, érzésre vagy közös kódra.

## Koncepció
- **Aether-Szalon:** A közös szobakörnyezet, ahol egyetlen megosztott szálban futnak az üzenetek és a reakciók.
- **Echo-Kör:** Az önállóan reagáló szereplők/modellek köre (például **Szikra** a könnyedebb/pörgősebb hangulathoz, **Szelén** az érzékenyebb/összefüggés-kereső oldalhoz, **Kódex** a strukturált és kódolós logikához).
- **Karmester-szabályzat:** Fix körlimit (nincs végtelen láncreakció), közös előzmény-kontextus, módváltás (csevegés/poén vs. kód/munka) és kézi stop/tovább vezérlés.

## Felépítés és működés
- **Frontend:** Egyoldalas webes felület (HTML, CSS/Tailwind, JavaScript), GitHub Pages-en is futtatható.
- **Helyi memória:** Böngészőoldali tárolás (`localStorage` / `IndexedDB`) a szobaelőzmények, beállítások és összefoglalók megőrzéséhez.
- **Modell-kapcsolódás:** Támogatja a különböző modellek/végpontok bevonását (ingyenes keretek, helyi futtatás vagy külön konfigurált végpontok mentén).

## Fontos tudnivalók
- **Biztonság:** Publikus repóba **ne** tölts fel API-kulcsokat vagy személyes adatokat. A kulcsokat mindig helyben vagy biztonságos környezeti beállításban kezeld.
- **Adatmegőrzés:** A böngészőben tárolt előzmények az adott böngésző/eszköz profiljához kötődnek, a publikus GitHub Pages oldal önmagában nem ír vissza automatikusan a repóba.

## Státusz
Aktív kísérleti fejlesztés alatt (a korábbi háromszög-prototípusok tapasztalataira építve).
