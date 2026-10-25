# FlashRescue 0-24 Mentésirányítási Rendszer
## Szakmai Vizsgaremek Védési Útmutató & Értékelési Elemzés
**Készítette:** Bognár Dávid & Horváth Ádám  
**Képesítés:** Szoftverfejlesztő és -tesztelő technikus (2026)  
**Dokumentum verzió:** 1.0 (Végleges vizsgaállapot)

---

# 1. RÉSZ: Hányas lesz? – Szakmai Értékelési Elemzés

### 🏆 Becsült érdemjegy: **5 (Jeles / Kitűnő – 95-100%)**

A szakmai vizsgabizottságok (Szoftverfejlesztő és -tesztelő technikus) a következő 6 pillér alapján értékelik a vizsgaremeket:

| Értékelési Szempont | Elvárt Technikus Szint | A FlashRescue Projekt Szintje | Eredmény |
| :--- | :--- | :--- | :--- |
| **1. Adatbázis-architektúra** | 3-4 egyszerű tábla, minimális kapcsolatok | **9 normalizált tábla** (`roles`, `users`, `drivers`, `tow_trucks`, `service_types`, `rescue_requests`, `request_status_logs`, `invoices`, `customer_reviews`), idegen kulcsok, indexek, 3NF normálforma, dual-engine (SQLite zero-install + MySQL). | **Kiemelkedő (Max pont)** |
| **2. Backend Architektúra** | Alapvető CRUD műveletek, sokszor rétegzettség nélkül | **C# ASP.NET Core 9 LTS Web API**, Entity Framework Core, aszinkron `async/await`, Controller-Service mintázat, DTO-k, Dependency Injection. | **Kiemelkedő (Max pont)** |
| **3. Külső Integrációk** | Statikus minták, nincsenek valódi külső API-k | **Valódi Google SMTP e-mail küldés** (MailKit, StartTLS, HTML sablon), **OpenStreetMap + OSRM közúti távolság- és útvonalszámítás**, **Leaflet.js GPS térképes nyomkövetés**. | **Egyetemi / Junior+ szint** |
| **4. Üzleti Logika & Biztonság** | Egyszerű formok, kliensoldali ellenőrzés nélkül | **Többszintű validáció**: beteg/szabadságos sofőr beosztásának automatikus blokkolása, autópálya-kulcsszavas automatikus sürgősség, SHA-256 jelszóhashelés, szerepkör-alapú jogosultság (Admin vs Diszpécser). | **Kiemelkedő (Max pont)** |
| **5. Frontend & Felhasználói Élmény** | Bootstrap sablon, ritkán reszponzív | **Teljesen egyedi, modern UI**: 4 lépéses varázsló, helyi beágyazott vektoros illusztrációk (offline működés), valós idejű állapotfrissítés, nyomtatható munkalap & ÁFÁ-s számla, CSV export. | **Kiemelkedő (Max pont)** |
| **6. Tesztelés & Verziókezelés** | Tesztek hiánya, 1 db óriási git commit | **11/11 lefutott automatizált integrációs teszt** (`test_api.ps1`), logikus, több lépéses Git commit-történet a GitHubon. | **Kiemelkedő (Max pont)** |

> [!TIP]
> **Miért garantált az 5-ös?**  
> A legtöbb technikus diák egy egyszerű PHP-MySQL webshopot vagy egy minimális teendőlistát ad le. A FlashRescue egy **komplett, valódi vállalati problémát megoldó mentésirányítási ERP rendszer**, amely a valóságban is azonnal bevezethető lenne egy autómentő vállalkozásnál.

---

# 2. RÉSZ: Magyar Védési Forgatókönyv (3-5 perces élő bemutató)

### 1. Bevezetés (30 másodperc)
> *"Tisztelt Vizsgabizottság!  
> Projektünk a **FlashRescue 0-24 Autómentő és Mentésirányítási Rendszer**, melyet Horváth Ádámmal készítettünk.  
> Célunk egy olyan digitális platform megvalósítása volt, amely kiváltja a papíralapú, nehezen követhető mentési naplókat, és zökkenőmentes kapcsolatot teremt a bajbajutott autós, a diszpécserközpont és a mentőautó-flotta között, kiemelten Zala vármegyében és az országos autópályákon."*

### 2. Architektúra ismertetése (45 másodperc)
> *"A rendszer háromrétegű architektúrára épül:  
> - **Adatbázis:** 9 relációs táblából álló, harmadik normálformát követő séma, amely támogatja a nulla telepítéses SQLite működést és az éles MySQL környezetet is.  
> - **Backend:** C# ASP.NET Core 9 Web API Entity Framework Core-ral. Kiemelt figyelmet fordítottunk az aszinkron működésre és a hibatűrésre: a rendszer MailKit segítségével valódi titkosított Google SMTP e-mail értesítést küld az ügyfélnek, és üzleti szabályokkal védi a flottát (például beteg vagy szabadságos sofőrt a szerver nem enged beosztani).  
> - **Frontend:** Tiszta, reszponzív felület külső nehéz keretrendszerek nélkül, Leaflet térképes és OSRM közúti távolságszámítási integrációval."*

### 3. Élő demonstráció 4 lépésben (2-3 perc)
1. **Ügyféloldali mentéskérés:**
   - Nyisd meg a `http://localhost:5000` oldalt.
   - Mutasd be a 4 lépéses varázslót: válaszd ki a problémát (pl. normál platós mentés).
   - Írj be egy címet (pl. *8380 Hévíz, Park u. 9.* &rarr; *Keszthely TESCO*): mutasd meg a térképi geokódolást és a valós közúti km-díjszámítást!
   - Írd be a nevedet, telefonszámodat és e-mail címedet.
   - Leadás után mutasd fel a mentési azonosítót (pl. `REC-XXXX`), és hogy megérkezett a valódi megerősítő e-mail a postafiókodba!
2. **Élő GPS követés (`tracking.html`):**
   - Kattints a kapott követési kódra vagy linkre: a térképen látható a gépjármű helyzete és a státuszfolyamat.
3. **Diszpécser központ (`dispatcher.html`):**
   - Jelentkezz be: `admin` / `admin123`.
   - Mutasd meg a beérkezett megbízást a táblázat tetején.
   - Kattints a **Kezelés** gombra: rendelj hozzá egy szabad sofőrt és autót. (Demonstráld, hogy a beteg vagy szabadságos kollégák szürkék/tiltottak!).
   - Léptesd a státuszt *Úton* &rarr; *Helyszínen* &rarr; *Befejezve* állapotra.
   - Nyisd meg a **Munkalap & Számla** előnézetet: mutasd meg a nyomtatási nézetet és a CSV exportot!
4. **Automatizált tesztek bemutatása:**
   - Mutasd meg a terminálban futtatott `test_api.ps1` eredményét: **11/11 teszt sikeres!**

---

### Tipikus Bizottsági Kérdések és Válaszok (Magyarul)

**1. Kérdés: Miért választottátok az ASP.NET Core-t és az Entity Framework-öt?**
> *Válasz:* A .NET 9 LTS kiemelkedő teljesítményt, típusbiztonságot és stabil vállalati hátteret nyújt. Az Entity Framework Core ORM segítségével a lekérdezések típusbiztosak (LINQ), védettek az SQL injection támadások ellen, és a kód módosítása nélkül tudunk váltani a helyi SQLite és a szerveroldali MySQL adatbázis között.

**2. Kérdés: Hogyan garantálja a rendszer, hogy ne osszanak be olyan sofőrt, aki nem dolgozik?**
> *Válasz:* Kettős védelemmel: a frontend diszpécser felületén a `Sick` (Betegállomány) és `OnLeave` (Szabadságon) státuszú munkatársak le vannak tiltva a legördülő menüben. Ha ezt valaki mégis megkerülné, a C# `RequestsController.AssignDriver` végpontja a szerveroldalon ellenőrzi az adatbázist, és azonnal `400 Bad Request` hibát ad vissza a kérés elutasításával.

**3. Kérdés: Mi történik, ha nincs internetkapcsolat a helyszínen?**
> *Válasz:* A frontend hibrid architektúrát használ (`api.js`). Amennyiben a backend szerver vagy a hálózat átmenetileg nem elérhető, a rendszer zökkenőmentesen a kliensoldali `localStorage` tárolóhoz fordul, így az adatok nem vesznek el, és az oldal offline is használható marad.

---

# 3. PART: Project Defense Guide (In English)

### 1. Project Overview & Pitch
> *"Dear Members of the Examination Committee,  
> Our vocational thesis project is **FlashRescue**, an end-to-end 24/7 Roadside Assistance and Emergency Dispatch System developed by Dávid Bognár and Ádám Horváth.  
> The software bridges the communication gap between stranded motorists, central emergency dispatchers, and rescue tow truck fleets operating primarily in Zala County and major Hungarian highways."*

### 2. Architectural Highlights
- **Database Layer:** Fully normalized 9-table schema adhering to 3rd Normal Form (3NF). Built-in dual support for zero-configuration SQLite (`rescue.db`) and scalable MySQL/MariaDB instances.
- **Backend API:** Built on **C# .NET 9 LTS** with ASP.NET Core Web API and Entity Framework Core. Features automated Google SMTP transactional mailing via MailKit, role-based authorization, and robust server-side business rules.
- **Frontend Architecture:** Lightweight, responsive single-page architecture (Vanilla JS + Bootstrap 5) eliminating bulky framework overhead. Integrated with OpenStreetMap/OSRM routing engines and Leaflet.js real-time tracking maps.
- **Quality Assurance:** Full test coverage via automated PowerShell integration suite verifying 11 distinct endpoint scenarios (11/11 passing).

---

### Frequently Asked Questions by the Committee (English)

**Q1: How does the system handle security and authentication?**
> *Answer:* We implemented role-based access control separating System Administrators from Dispatchers. Sensitive actions (such as permanent record deletion or adding new personnel) are restricted to Administrators. User credentials are encrypted using SHA-256 password hashing. In addition, all database transactions utilize parameterized LINQ queries through Entity Framework Core, completely neutralizing SQL Injection risks.

**Q2: How does the emergency priority detection work?**
> *Answer:* When a client submits their breakdown location, the backend and frontend analyze the address strings for high-speed motorway keywords (such as M7, M70, M76). If detected, the incident is automatically flagged as `IsUrgent = true` and pinned to the very top of the dispatcher queue, accompanied by acoustic alerts and specialized safety instructions in the confirmation email.

**Q3: What makes this project production-ready?**
> *Answer:* Beyond basic CRUD functionality, the platform implements enterprise capabilities: real transactional emails sent via Google SMTP with secure application tokens, offline-first fallback storage, printable official service worksheets with VAT-compliant invoice calculations, and automated Excel-compatible CSV exports.

---

# 4. RÉSZ: Rendszer Ellenőrzési Adatlap (Checklist)

| Komponens | Konfigurált Érték / Állapot | Ellenőrzés Eredménye |
| :--- | :--- | :--- |
| **Központi E-mail cím** | `ugyelet.flashrescue@gmail.com` | ✅ Minden felületen, kódban és adatbázisban egységes |
| **Ügyeleti Telefonszám** | `+36 70 675 1503` | ✅ Valós, hívható szám beállítva |
| **Fejlesztők / Szerzők** | Bognár Dávid & Horváth Ádám | ✅ Fejlécben, láblécben, adatbázis seedben rögzítve |
| **SMTP Hitelesítés** | Google StartTLS (Port 587) + App Password | ✅ Kézbesítés éles teszttel igazolva |
| **Webszerver elérés** | `http://localhost:5000` | ✅ Működik, statikus fájlok + REST API egyben |
| **Diszpécser belépés** | `admin` / `admin123` vagy `diszpecser` / `rescue2026` | ✅ Sikeresen tesztelve |
| **Git Verziókezelés** | `Darkyyka/2026_Vizsgaremek` (GitHub Desktop) | ✅ Tiszta munkakönyvtár, push-ra kész |
