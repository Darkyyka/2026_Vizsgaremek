# 2026_Vizsgaremek – Projektterv és Rendszerkoncepció

**Készítők:** Bognár Dávid, Horváth Ádám  
**Projekt címe:** Autómentő és Mentésirányítási Rendszer (*Rescue Logistics & Towing Service*)  
**Szakterület:** Szoftverfejlesztő és -tesztelő technikus (2026)  

---

## 1. Projektösszefoglaló

A projekt egy korszerű, reszponzív webalkalmazás, amely egy professzionális autómentő vállalkozás mindennapi működését digitalizálja és automatizálja. A rendszer összekapcsolja a bajba jutott autósokat (ügyfelek), a központi mentésirányítást (diszpécser) és a terepen dolgozó autómentő egységeket (sofőrök és mentőjárművek).

A korábbi, túlterjeszkedő koncepció helyett a projekt célzottan a **valós idejű mentési logisztikára, a diszpécseri irányításra és az ügyfélélményre** fókuszál. Ez biztosítja a vizsgakövetelmények maradéktalan teljesítését, miközben felesleges, nehezen védhető komplexitás nélkül mutat be prémium funkcionalitást.

---

## 2. Kiemelt, innovatív funkciók

A rendszer a hagyományos adminisztrációs felületeken felül az alábbi gyakorlatorientált megoldásokat tartalmazza:

* **Térképalapú / GPS helymeghatározás és állapotkövetés:**
  Az ügyfél a böngésző helymeghatározása segítségével vagy a beépített interaktív térképen (Leaflet / OpenStreetMap) közvetlenül rábökhet a lerobbant jármű pontos helyére. A diszpécser azonnal látja a beérkező eseteket és az elhelyezkedést.

* **Interaktív diagnosztikai hibafa és azonnali díjkalkulátor:**
  A bajba jutott autós egy gyors, lépésről lépésre vezető kérdéssoron megy végig (pl. fék/futóműhiba, árokba borulás, motorleállás, kerékcsere/bikázás). A rendszer ez alapján:
  1. Meghatározza a mentéshez szükséges mentőjármű típusát (pl. darus, csörlős platós vagy sima tréler).
  2. Előzetes, átlátható árbecslést kalkulál (alapdíj + km-díj + speciális mentési felár).

* **Digitális Diszpécser Vezérlőpult:**
  Egyetlen átlátható felületen kezeli a segélyhívásokat, a járműflotta és a sofőrök státuszát (szabad, úton, helyszínen, elfoglalt), valamint pár kattintással hozzárendeli a legmegfelelőbb mentőegységet.

* **Valós idejű eseménynapló és digitális elszámolás:**
  A mentés folyamata státuszokon keresztül transzparensen követhető (*Bejelentve* &rarr; *Kiosztva* &rarr; *Úton* &rarr; *Helyszínen* &rarr; *Szállítás alatt* &rarr; *Befejezve*), a végén pedig automatikusan generálódik a költségösszesítő és a számlaadatok.

---

## 3. Technológiai architektúra

A rendszer tiszta, iparági szabványoknak megfelelő több-rétegű architektúrára épül:

| Réteg | Alkalmazott technológia | Indoklás |
| :--- | :--- | :--- |
| **Backend** | **C# ASP.NET Core Web API (.NET 9)** | Erősen típusos, biztonságos, modern REST API réteg, Dependency Injectionnel és tiszta kódstruktúrával. |
| **ORM / Adatkezelés** | **Entity Framework Core** | Adatbázis-független modellezés, LINQ lekérdezések, megbízható tranzakciókezelés. |
| **Adatbázis** | **MySQL (8+ normalizált tábla)** | Relációs integritás, idegen kulcsok (FK), indexelt lekérdezések, szigorú relációk. |
| **Frontend** | **HTML5, CSS3, Bootstrap 5, JavaScript** | Könnyűsúlyú, keretrendszer-független kliensoldali logika. Dinamikus Fetch API hívások, aszinkron DOM kezelés, interaktív térkép modul. |
| **Mobil támogatás** | **Reszponzív PWA / Mobil felület** | Mobilböngészőre optimalizált nézet a helyszíni adatrögzítéshez és sofőri státuszfrissítéshez. |

---

## 4. Adatbázis-modell (9 relációs tábla)

A relációs adatmodell lefedi az autómentés teljes üzleti folyamatát redundanciamentes, normalizált formában:

1. **`users`**: Rendszerfelhasználók hitelesítése és alapadatai.
2. **`roles`**: Szerepkörök és jogosultságok (Ügyfél, Diszpécser/Admin, Autómentő sofőr).
3. **`drivers`**: Sofőrök szakmai adatai (jogosítvány kategória, telefonszám, aktuális készenléti állapot).
4. **`tow_trucks`**: Mentőflotta nyilvántartása (rendszám, típus, max. teherbírás kg-ban, csörlő/daru felszereltség, műszaki vizsga érvényesség).
5. **`service_types`**: Szolgáltatástípusok és díjszabások (alapdíj, km-díj, speciális mentési felárak).
6. **`rescue_requests`**: A központi mentési megbízások (helyszín koordináták és cím, leadási célpont, jármű típus, hiba leírása, hozzárendelt sofőr és jármű).
7. **`request_status_logs`**: Állapotváltozások időbélyeges naplózása az auditálhatóság és a nyomkövetés érdekében.
8. **`invoices`**: Pénzügyi elszámolás (kalkulált díjtételek, fizetési mód, számlázási adatok, fizetési státusz).
9. **`customer_reviews`**: Ügyfélértékelések és minőségbiztosítási visszajelzések a mentést követően.

---

## 5. A szakmai vizsgán demonstrálható készségek

* **CRUD műveletek:** Teljes körű adatkezelés mind a diszpécseri, mind az ügyféli oldalon.
* **RESTful API kommunikáció:** Szabványos HTTP metódusok (GET, POST, PUT, DELETE), JSON adatcsere, státuszkódok és hibakezelés.
* **Kliensoldali aszinkronitás:** JavaScript `async/await`, Fetch API, űrlapvalidáció, dinamikus DOM renderelés, interaktív térképes eseménykezelés.
* **Strukturált relációs adatbázis-tervezés:** Normalizálás, kapcsolatok (1:N, N:M), integritási feltételek.
* **Védhetőség és magyarázhatóság:** Tiszta, logikus kódstruktúra sablonos mesterséges intelligencia túlbonyolítások nélkül.
