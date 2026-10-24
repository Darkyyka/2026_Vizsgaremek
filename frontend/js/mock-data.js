/**
 * Mock adatok és helyi állapotkezelés (LocalStorage)
 * Biztosítja a felület azonnali, önálló működését a backend indítása nélkül is.
 */

const STORAGE_KEYS = {
  REQUESTS: 'rescue_system_requests',
  DRIVERS: 'rescue_system_drivers',
  TRUCKS: 'rescue_system_trucks',
  SERVICES: 'rescue_system_services'
};

const DEFAULT_DRIVERS = [
  { id: 1, name: "Kovács Péter", phone: "+36 30 123 4567", license: "C+E", status: "Available" },
  { id: 2, name: "Németh Zoltán", phone: "+36 20 987 6543", license: "C", status: "Busy" },
  { id: 3, name: "Szabó Tamás", phone: "+36 70 555 4321", license: "B+E", status: "Available" },
  { id: 4, name: "Tóth Gábor", phone: "+36 30 444 8899", license: "C+E", status: "OffDuty" }
];

const DEFAULT_TRUCKS = [
  { id: 1, plateNumber: "AA-TR-101", model: "Mercedes Atego Platós", capacityKg: 4500, hasWinch: true, hasCrane: false, status: "Available" },
  { id: 2, plateNumber: "AA-TR-202", model: "MAN TGL Darus Mentő", capacityKg: 6500, hasWinch: true, hasCrane: true, status: "Busy" },
  { id: 3, plateNumber: "AA-TR-303", model: "Iveco Daily Tréler", capacityKg: 2800, hasWinch: true, hasCrane: false, status: "Available" }
];

const DEFAULT_SERVICES = [
  { id: 1, code: "FLATBED_TOW", name: "Normál mentés (Platós tréler)", basePrice: 22000, pricePerKm: 450, desc: "Gurulóképes, normál személyautó elszállítása" },
  { id: 2, code: "WINCH_RESCUE", name: "Csörlős mentés / Árokból mentés", basePrice: 32000, pricePerKm: 480, desc: "Árokba csúszott, mozgásképtelen jármű csörlőzése" },
  { id: 3, code: "CRANE_RESCUE", name: "Darus mentés (Súlyos futóműsérülés)", basePrice: 45000, pricePerKm: 550, desc: "Nem guruló, kitört kerekű jármű emelése" },
  { id: 4, code: "ON_SITE_BATTERY", name: "Helyszíni gyorssegély (Bikázás)", basePrice: 15000, pricePerKm: 350, desc: "Akkumulátor lemerülés, helyszíni indítás" },
  { id: 5, code: "ON_SITE_TIRE", name: "Helyszíni kerékcsere / defekt", basePrice: 16000, pricePerKm: 350, desc: "Pótkerék felszerelése a helyszínen" }
];

const DEFAULT_REQUESTS = [
  {
    id: "REC-8241",
    clientName: "Kiss Ferenc",
    clientPhone: "+36 30 771 2233",
    vehicleType: "Személyautó",
    vehiclePlate: "ABC-123",
    problemType: "WINCH_RESCUE",
    problemDescription: "Árokba csúszott a vizes úton, futómű nem sérült.",
    pickupAddress: "1117 Budapest, Budafoki út 56.",
    pickupLat: 47.4722,
    pickupLng: 19.0520,
    dropoffAddress: "1112 Budapest, Budaörsi út 112. (Szerviz)",
    estimatedDistanceKm: 14,
    estimatedCost: 38720,
    status: "OnWay", // Pending, Assigned, OnWay, OnSite, Towing, Completed, Cancelled
    driverId: 2,
    truckId: 2,
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    statusLogs: [
      { status: "Pending", timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(), note: "Bejelentés rögzítve" },
      { status: "Assigned", timestamp: new Date(Date.now() - 35 * 60 * 1000).toISOString(), note: "Sofőr kijelölve: Németh Zoltán (MAN TGL Darus Mentő)" },
      { status: "OnWay", timestamp: new Date(Date.now() - 20 * 60 * 1000).toISOString(), note: "Mentőautó elindult a helyszínre" }
    ]
  },
  {
    id: "REC-9104",
    clientName: "Bognár Eszter",
    clientPhone: "+36 70 882 1199",
    vehicleType: "Furgon / Kisteherautó",
    vehiclePlate: "XYZ-987",
    problemType: "FLATBED_TOW",
    problemDescription: "Motor leállt az M0-son, füstöl a motortér.",
    pickupAddress: "M0 Autópálya 12. km, Törökbálint",
    pickupLat: 47.4330,
    pickupLng: 18.9180,
    dropoffAddress: "1222 Budapest, Háros utca 7.",
    estimatedDistanceKm: 22,
    estimatedCost: 31900,
    status: "Pending",
    driverId: null,
    truckId: null,
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    statusLogs: [
      { status: "Pending", timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString(), note: "Bejelentés beérkezett, diszpécseri megerősítésre vár" }
    ]
  }
];

// Kezdeti adatok betöltése localStorage-be ha még nem léteznek
function initMockStorage() {
  if (!localStorage.getItem(STORAGE_KEYS.REQUESTS)) {
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(DEFAULT_REQUESTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.DRIVERS)) {
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(DEFAULT_DRIVERS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.TRUCKS)) {
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(DEFAULT_TRUCKS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SERVICES)) {
    localStorage.setItem(STORAGE_KEYS.SERVICES, JSON.stringify(DEFAULT_SERVICES));
  }
}

initMockStorage();
