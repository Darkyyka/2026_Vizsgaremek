/**
 * API Kommunikációs modul
 * REST API hívásokat végez a C# backend felé (http://localhost:5000/api),
 * vagy automatikusan a LocalStorage tárolóhoz fordul, ha a backend nem elérhető.
 */

const API_BASE_URL = 'http://localhost:5000/api';

const RescueApi = {
  // Ellenőrzi, hogy a valódi C# backend válaszol-e
  async checkBackendAvailability() {
    try {
      const response = await fetch(`${API_BASE_URL}/health`, { method: 'GET', signal: AbortSignal.timeout(1200) });
      return response.ok;
    } catch (e) {
      return false;
    }
  },

  // Szolgáltatások / árszabás lekérése
  async getServices() {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/services`);
        return await res.json();
      }
    } catch (err) {
      console.warn('Backend nem elérhető, fallback a helyi adatokra.');
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SERVICES) || '[]');
  },

  // Mentési megbízások listázása
  async getRequests() {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests`);
        return await res.json();
      }
    } catch (err) {
      console.warn('Backend nem elérhető, fallback a helyi adatokra.');
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
  },

  // Egy konkrét mentés lekérése azonosító alapján (pl. REC-8241)
  async getRequestById(id) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests/${id}`);
        if (res.ok) return await res.json();
      }
    } catch (err) {
      console.warn('Backend nem elérhető, fallback a helyi adatokra.');
    }
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    return requests.find(r => r.id.toLowerCase() === id.trim().toLowerCase()) || null;
  },

  // Új mentési kérés leadása (Ügyfél űrlap)
  async createRequest(requestData) {
    // Generálunk egy valósághű azonosítót pl: REC-4821
    const newId = 'REC-' + Math.floor(1000 + Math.random() * 9000);
    const fullRequest = {
      id: newId,
      ...requestData,
      status: 'Pending',
      driverId: null,
      truckId: null,
      createdAt: new Date().toISOString(),
      statusLogs: [
        {
          status: 'Pending',
          timestamp: new Date().toISOString(),
          note: 'Bejelentés rögzítve, diszpécseri megerősítésre vár'
        }
      ]
    };

    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fullRequest)
        });
        if (res.ok) return await res.json();
      }
    } catch (err) {
      console.warn('Backend nem elérhető, mentés a helyi tárba.');
    }

    // Fallback: mentés LocalStorage-ba
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    requests.unshift(fullRequest);
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    return fullRequest;
  },

  // Sofőr és jármű hozzárendelése (Diszpécser pult)
  async assignDriver(requestId, driverId, truckId) {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (!req) return null;

    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const newDriverId = parseInt(driverId);
    const newTruckId = parseInt(truckId);

    // Ha korábban volt más sofőr vagy jármű hozzárendelve, azokat felszabadítjuk
    if (req.driverId && req.driverId !== newDriverId) {
      const prevDriver = drivers.find(d => d.id === req.driverId);
      if (prevDriver) prevDriver.status = 'Available';
    }
    if (req.truckId && req.truckId !== newTruckId) {
      const prevTruck = trucks.find(t => t.id === req.truckId);
      if (prevTruck) prevTruck.status = 'Available';
    }

    // Az új sofőrt és autót átállítjuk 'Busy' (Mentésen) státuszra
    const driver = drivers.find(d => d.id === newDriverId);
    const truck = trucks.find(t => t.id === newTruckId);

    // Érvényesítés: szabadságon, betegen, szabadnapon vagy már mentésen lévő sofőr nem osztható be
    if (driver) {
      if (['OnLeave', 'Sick', 'OffDuty'].includes(driver.status)) {
        const statusLabels = { OnLeave: 'Szabadságon', Sick: 'Betegállományban', OffDuty: 'Szabadnapos' };
        throw new Error(`Nem osztható be! ${driver.name} jelenleg ${statusLabels[driver.status] || driver.status} van.`);
      }
      if (driver.status === 'Busy' && req.driverId !== newDriverId) {
        throw new Error(`Foglalt! ${driver.name} jelenleg már egy másik mentésen dolgozik.`);
      }
    }

    // Érvényesítés mentőjárműre: ha az autó már mentésen van
    if (truck && truck.status === 'Busy' && req.truckId !== newTruckId) {
      throw new Error(`A(z) ${truck.model} mentőautó jelenleg foglalt egy másik megbízásnál!`);
    }

    if (driver) driver.status = 'Busy';
    if (truck) truck.status = 'Busy';

    req.driverId = newDriverId;
    req.truckId = newTruckId;
    req.status = 'Assigned';
    req.statusLogs.push({
      status: 'Assigned',
      timestamp: new Date().toISOString(),
      note: `Kijelölt mentőegység: ${driver ? driver.name : 'Sofőr'} (${truck ? truck.model : 'Mentőautó'})`
    });

    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    return req;
  },

  // Státusz módosítása (Diszpécser pult)
  async updateStatus(requestId, newStatus, note = '') {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (!req) return null;

    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');

    req.status = newStatus;
    req.statusLogs.push({
      status: newStatus,
      timestamp: new Date().toISOString(),
      note: note || `Státusz frissítve: ${newStatus}`
    });

    // Ha a mentés befejeződött (Completed) vagy lemondták (Cancelled), felszabadítjuk a sofőrt és a teherautót
    if (newStatus === 'Completed' || newStatus === 'Cancelled') {
      if (req.driverId) {
        const driver = drivers.find(d => d.id === req.driverId);
        if (driver && driver.status === 'Busy') driver.status = 'Available';
      }
      if (req.truckId) {
        const truck = trucks.find(t => t.id === req.truckId);
        if (truck && truck.status === 'Busy') truck.status = 'Available';
      }
    } else if (req.driverId && ['Assigned', 'OnWay', 'OnSite', 'Towing'].includes(newStatus)) {
      const driver = drivers.find(d => d.id === req.driverId);
      if (driver) driver.status = 'Busy';
      const truck = trucks.find(t => t.id === req.truckId);
      if (truck) truck.status = 'Busy';
    }

    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    return req;
  },

  // Sürgősségi prioritás módosítása (Diszpécser pult)
  async updateUrgent(requestId, isUrgent) {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (!req) return null;

    req.isUrgent = isUrgent;
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    return req;
  },

  // Ügyfél értékelés mentése
  async submitReview(requestId, rating, comment) {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (!req) return null;

    req.review = {
      rating: parseInt(rating),
      comment: comment.trim(),
      createdAt: new Date().toISOString()
    };

    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    return req;
  },

  // Mentési megbízás törlése (Diszpécser pult)
  async deleteRequest(requestId) {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (!req) return false;

    // Ha volt hozzárendelve sofőr vagy autó, felszabadítjuk őket
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    if (req.driverId) {
      const driver = drivers.find(d => d.id === req.driverId);
      if (driver && driver.status === 'Busy') driver.status = 'Available';
    }
    if (req.truckId) {
      const truck = trucks.find(t => t.id === req.truckId);
      if (truck && truck.status === 'Busy') truck.status = 'Available';
    }

    const filtered = requests.filter(r => r.id !== requestId);
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(filtered));
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    return true;
  },

  // Új sofőr felvétele
  async addDriver(driverData) {
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const newId = drivers.length > 0 ? Math.max(...drivers.map(d => d.id)) + 1 : 1;
    const newDriver = {
      id: newId,
      name: driverData.name.trim(),
      phone: driverData.phone.trim(),
      license: driverData.license || 'C+E',
      status: driverData.status || 'Available'
    };
    drivers.push(newDriver);
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    return newDriver;
  },

  // Sofőr státuszának módosítása (pl. szabadság, betegállomány, szabad)
  async updateDriverStatus(driverId, newStatus) {
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const driver = drivers.find(d => d.id === parseInt(driverId));
    if (!driver) return null;

    driver.status = newStatus;
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    return driver;
  },

  // Sofőr törlése
  async deleteDriver(driverId) {
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const filtered = drivers.filter(d => d.id !== parseInt(driverId));
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(filtered));
    return true;
  },

  // Új mentőjármű felvétele a flottába
  async addTruck(truckData) {
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const newId = trucks.length > 0 ? Math.max(...trucks.map(t => t.id)) + 1 : 1;
    const newTruck = {
      id: newId,
      model: truckData.model.trim(),
      plateNumber: truckData.plateNumber.trim().toUpperCase(),
      capacityKg: parseInt(truckData.capacityKg) || 3500,
      hasWinch: truckData.hasWinch === true,
      hasCrane: truckData.hasCrane === true,
      status: truckData.status || 'Available'
    };
    trucks.push(newTruck);
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    return newTruck;
  },

  // Mentőjármű státuszának módosítása (Szabad, Mentésen, Szervizben)
  async updateTruckStatus(truckId, newStatus) {
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const truck = trucks.find(t => t.id === parseInt(truckId));
    if (!truck) return null;

    truck.status = newStatus;
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    return truck;
  },

  // Mentőjármű törlése a flottából
  async deleteTruck(truckId) {
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const filtered = trucks.filter(t => t.id !== parseInt(truckId));
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(filtered));
    return true;
  },

  // Sofőrök és teherautók lekérése
  async getDrivers() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
  },

  async getTrucks() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
  }
};
