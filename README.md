# Aether-Szalon & Echo-Kör

Kísérleti, közös kontextusú beszélgető- és műhelyszoba, ahol AI-karakterek (**Lilla** és **Kódex**) közös szálon, egymást kiegészítve reagálnak a beszélgetésre, miközben konkrét külső keresésekhez és műveletekhez a felső menürendszer nyújt irányt.

## Koncepció és szereplők
 modular-v2
* **Aether-Szalon:** Közös szobakörnyezet, ahol egyetlen megosztott előzményben futnak az üzenetek, a válaszok és a tudásbázis-mentések.

* **Aether-Szalon:** Közös szobakörnyezet, ahol egyetlen megosztott előzményben futnak a üzenetek, a válaszok és a tudásbázis-mentések.
 main
* **Echo-Kör:** Több szereplős beszélgetési kör (**Lilla** barátságos, közvetlen társalgási stílusban; **Kódex** nyugodt, tárgyilagos hangon), egységesen `openai/gpt-oss-120b` modell-alapú beállítással és többlépcsős kulcs/konfiguráció-tartalékkal.
* **Zéró-hallucináció és menü-irányítás:** A karakterek kötetlen beszélgetésnél és teszteknél természetesen válaszolnak, kitalált tények és adatok nélkül; konkrét külső keresésnél vagy adatkérésnél nem találják ki a választ, hanem a felső menüpontokra irányítanak.

## Felépítés és funkciók
* **Frontend és PWA:** Egyoldalas webes felület (HTML, CSS/Tailwind, JavaScript), GitHub Pages-en futtatható és asztali/mobil alkalmazásként (PWA) is telepíthető.
* **Felső menü és eszközök:** Gyors elérés a `Munka`, `Piac`, `Szakemberek`, `Közlekedés & GPS`, `Tudás & Játék`, `Tudásbázis`, valamint az `Export`, `Import` és `Beállítások` nézetekhez.
* **Helyi memória:** Böngészőoldali tárolás (`localStorage` / `IndexedDB`) a szobaelőzmények, a tudásbázis, a beállítások és az összefoglalók megőrzéséhez.
 modular-v2
* **Modell-kapcsolódás és API-kulcs:** Az API-kulcsokat külön, a felületen/beállításokban kell megadni; a rendszer támogatja a konfigurált végpontok és kulcsok használatát beépített fallback-sorrenddel.

## Fontos tudnivalók
* **Biztonság:** Publikus repóba ne tölts fel API-kulcsokat vagy személyes adatokat; az API-kulcsot külön, helyben add meg és kezeld.
* **Adatmegőrzés:** A böngészőben tárolt előzmények, kulcsok és mentések az adott böngésző/eszköz profiljához kötődnek; a GitHub Pages oldal nem ír vissza automatikusan a repóba.

* **Modell-kapcsolódás:** Támogatja a konfigurált végpontok és API-kulcsok használatát (beépített fallback-sorrenddel).

## Fontos tudnivalók
* **Biztonság:** Publikus repóba ne tölts fel API-kulcsokat vagy személyes adatokat; a kulcsokat helyben vagy biztonságos beállításban kezeld.
* **Adatmegőrzés:** A böngészőben tárolt előzmények és mentések az adott böngésző/eszköz profiljához kötődnek; a GitHub Pages oldal nem ír vissza automatikusan a repóba.
 main
* **Státusz:** Aktív kísérleti fejlesztés alatt.
