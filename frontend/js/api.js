/**
 * API Kommunikációs modul
 * REST API hívásokat végez a C# ASP.NET Core backend felé (http://localhost:5000/api),
 * vagy zökkenőmentesen a LocalStorage tárolóhoz fordul, ha a backend nem elérhető.
 */

const API_BASE_URL = 'http://localhost:5000/api';

let lastHealthCheck = 0;
let isBackendLiveCached = false;

// Sofőr adatstruktúra normalizálása backend (C#) és frontend között
function normalizeDriver(d) {
  const statusMap = {
    'Szabad': 'Available',
    'Mentésen': 'Busy',
    'Szabadságon': 'OnLeave',
    'Betegállományban': 'Sick',
    'Szabadnapos': 'OffDuty',
    'Available': 'Available',
    'Busy': 'Busy',
    'OnLeave': 'OnLeave',
    'Sick': 'Sick',
    'OffDuty': 'OffDuty'
  };
  return {
    id: d.id,
    name: d.fullName || d.name || 'Ismeretlen sofőr',
    fullName: d.fullName || d.name || 'Ismeretlen sofőr',
    phone: d.phone || '',
    license: d.licenseNumber || d.license || 'C+E',
    licenseNumber: d.licenseNumber || d.license || 'C+E',
    status: statusMap[d.status] || d.status || 'Available'
  };
}

// Mentőautó adatstruktúra normalizálása
function normalizeTruck(t) {
  const statusMap = {
    'Aktív': 'Available',
    'Mentésen': 'Busy',
    'Karbantartás alatt': 'Maintenance',
    'Szervizben': 'Maintenance',
    'Available': 'Available',
    'Busy': 'Busy',
    'Maintenance': 'Maintenance'
  };
  return {
    id: t.id,
    plateNumber: t.plateNumber,
    model: t.model,
    capacityKg: t.capacityKg || 3500,
    hasWinch: t.hasWinch === true,
    hasCrane: t.hasCrane === true,
    status: statusMap[t.readinessStatus || t.status] || 'Available'
  };
}

// Mentési megbízás normalizálása
function normalizeRequest(r) {
  return {
    id: r.id,
    clientName: r.clientName || 'Névtelen',
    clientPhone: r.clientPhone || '',
    clientEmail: r.clientEmail || '',
    vehicleType: r.vehicleType || 'Személyautó',
    vehiclePlate: r.vehiclePlate || '',
    problemType: r.problemTypeCode || r.problemType || 'FLATBED_TOW',
    problemTypeCode: r.problemTypeCode || r.problemType || 'FLATBED_TOW',
    problemDescription: r.problemDescription || '',
    pickupAddress: r.pickupAddress || '',
    pickupLat: r.pickupLat || 46.8417,
    pickupLng: r.pickupLng || 16.8416,
    dropoffAddress: r.dropoffAddress || '',
    dropoffLat: r.dropoffLat || null,
    dropoffLng: r.dropoffLng || null,
    estimatedDistanceKm: r.estimatedKm ?? r.estimatedDistanceKm ?? 0,
    estimatedKm: r.estimatedKm ?? r.estimatedDistanceKm ?? 0,
    estimatedCost: r.estimatedCost || 25000,
    isUrgent: r.isUrgent === true,
    status: r.status || 'Pending',
    driverId: r.assignedDriverId ?? r.driverId ?? null,
    assignedDriverId: r.assignedDriverId ?? r.driverId ?? null,
    truckId: r.assignedTruckId ?? r.truckId ?? null,
    assignedTruckId: r.assignedTruckId ?? r.truckId ?? null,
    createdAt: r.createdAt || new Date().toISOString(),
    completedAt: r.completedAt || null,
    statusLogs: r.statusLogs || [
      {
        status: r.status || 'Pending',
        timestamp: r.createdAt || new Date().toISOString(),
        note: 'Rendszerbe rögzítve'
      }
    ]
  };
}

const RescueApi = {
  // Ellenőrzi, hogy a C# backend elérhető-e (3 másodperces gyorsítótárazással a villódzás ellen)
  async checkBackendAvailability() {
    const now = Date.now();
    if (now - lastHealthCheck < 3000) {
      return isBackendLiveCached;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/health`, { method: 'GET', signal: AbortSignal.timeout(1500) });
      isBackendLiveCached = response.ok;
      lastHealthCheck = now;
      return isBackendLiveCached;
    } catch (e) {
      isBackendLiveCached = false;
      lastHealthCheck = now;
      return false;
    }
  },

  // Szolgáltatások / árszabás lekérése
  async getServices() {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/services`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) return data;
        }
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
        if (res.ok) {
          const raw = await res.json();
          const list = raw.map(normalizeRequest);
          localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(list));
          return list;
        }
      }
    } catch (err) {
      console.warn('Backend nem elérhető, fallback a helyi adatokra.');
    }
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    return local.map(normalizeRequest);
  },

  // Egy konkrét mentés lekérése azonosító alapján (pl. REC-8241)
  async getRequestById(id) {
    if (!id) return null;
    const cleanId = id.trim().toUpperCase();
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests/${cleanId}`);
        if (res.ok) {
          return normalizeRequest(await res.json());
        }
      }
    } catch (err) {
      console.warn('Backend nem elérhető, fallback a helyi adatokra.');
    }
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const found = requests.find(r => r.id.toUpperCase() === cleanId);
    return found ? normalizeRequest(found) : null;
  },

  // Új mentési kérés leadása (Ügyfél űrlap és telefonos diszpécser)
  async createRequest(requestData) {
    const newId = requestData.id || ('REC-' + Math.floor(1000 + Math.random() * 9000));
    const fullRequest = {
      id: newId,
      clientName: requestData.clientName || 'Névtelen',
      clientPhone: requestData.clientPhone || '',
      clientEmail: requestData.clientEmail || null,
      vehicleType: requestData.vehicleType || 'Személyautó',
      vehiclePlate: (requestData.vehiclePlate || '').toUpperCase(),
      problemTypeCode: requestData.problemType || requestData.problemTypeCode || 'FLATBED_TOW',
      problemDescription: requestData.problemDescription || '',
      pickupAddress: requestData.pickupAddress || '',
      pickupLat: requestData.pickupLat || 46.8417,
      pickupLng: requestData.pickupLng || 16.8416,
      dropoffAddress: requestData.dropoffAddress || '',
      dropoffLat: requestData.dropoffLat || null,
      dropoffLng: requestData.dropoffLng || null,
      estimatedKm: requestData.estimatedDistanceKm || requestData.estimatedKm || 10,
      estimatedCost: requestData.estimatedCost || 25000,
      isUrgent: requestData.isUrgent === true,
      status: 'Pending',
      assignedDriverId: requestData.driverId ? parseInt(requestData.driverId) : null,
      assignedTruckId: requestData.truckId ? parseInt(requestData.truckId) : null,
      createdAt: new Date().toISOString()
    };

    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fullRequest)
        });
        if (res.ok) {
          const created = await res.json();
          const norm = normalizeRequest(created);
          // Helyi tárhely frissítése
          const localRequests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
          localRequests.unshift(norm);
          localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(localRequests));
          return norm;
        }
      }
    } catch (err) {
      console.warn('Backend hiba, mentés helyi tárba:', err);
    }

    // Fallback: mentés LocalStorage-ba
    const norm = normalizeRequest(fullRequest);
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    requests.unshift(norm);
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    return norm;
  },

  // Sofőr és jármű hozzárendelése (Diszpécser pult)
  async assignDriver(requestId, driverId, truckId) {
    const numDriverId = parseInt(driverId);
    const numTruckId = truckId ? parseInt(truckId) : null;

    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests/${requestId}/assign`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            driverId: numDriverId,
            truckId: numTruckId
          })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Hiba a mentőegység kijelölésekor');
        }
      }
    } catch (err) {
      console.warn('Backend assignDriver hiba:', err);
      if (err.message && !err.message.includes('fetch')) {
        throw err;
      }
    }

    // Helyi tár szinkronizálása
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (req) {
      req.driverId = numDriverId;
      req.assignedDriverId = numDriverId;
      req.truckId = numTruckId;
      req.assignedTruckId = numTruckId;
      req.status = 'Assigned';
      req.statusLogs = req.statusLogs || [];
      req.statusLogs.push({
        status: 'Assigned',
        timestamp: new Date().toISOString(),
        note: 'Mentőegység kijelölve'
      });
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    }
    return req;
  },

  // Státusz módosítása (Diszpécser pult)
  async updateStatus(requestId, newStatus, note = '') {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/requests/${requestId}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: newStatus,
            notes: note || `Státusz frissítve: ${newStatus}`
          })
        });
      }
    } catch (err) {
      console.warn('Backend updateStatus hiba:', err);
    }

    // Helyi tár frissítése
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (req) {
      req.status = newStatus;
      req.statusLogs = req.statusLogs || [];
      req.statusLogs.push({
        status: newStatus,
        timestamp: new Date().toISOString(),
        note: note || `Státusz frissítve: ${newStatus}`
      });
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    }
    return req;
  },

  // Sürgősségi prioritás módosítása (Diszpécser pult)
  async updateUrgent(requestId, isUrgent) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/requests/${requestId}/urgency`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isUrgent: isUrgent === true })
        });
      }
    } catch (err) {
      console.warn('Backend updateUrgent hiba:', err);
    }

    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (req) {
      req.isUrgent = isUrgent === true;
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    }
    return req;
  },

  // Mentési megbízás törlése (Diszpécser pult - Admin)
  async deleteRequest(requestId) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/requests/${requestId}`, {
          method: 'DELETE'
        });
      }
    } catch (err) {
      console.warn('Backend deleteRequest hiba:', err);
    }

    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const filtered = requests.filter(r => r.id !== requestId);
    localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(filtered));
    return true;
  },

  // Sofőrök lekérése
  async getDrivers() {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/drivers`);
        if (res.ok) {
          const raw = await res.json();
          const list = raw.map(normalizeDriver);
          localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(list));
          return list;
        }
      }
    } catch (err) {
      console.warn('Backend getDrivers hiba, fallback local.');
    }
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    return local.map(normalizeDriver);
  },

  // Mentőjárművek lekérése
  async getTrucks() {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/trucks`);
        if (res.ok) {
          const raw = await res.json();
          const list = raw.map(normalizeTruck);
          localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(list));
          return list;
        }
      }
    } catch (err) {
      console.warn('Backend getTrucks hiba, fallback local.');
    }
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    return local.map(normalizeTruck);
  },

  // Új sofőr felvétele
  async addDriver(driverData) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/drivers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: driverData.name.trim(),
            phone: driverData.phone.trim(),
            licenseNumber: driverData.license || 'C+E',
            status: 'Szabad',
            notes: 'Webes felületről rögzítve'
          })
        });
        if (res.ok) {
          const created = await res.json();
          return normalizeDriver(created);
        }
      }
    } catch (err) {
      console.warn('Backend addDriver hiba:', err);
    }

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

  // Sofőr státuszának módosítása
  async updateDriverStatus(driverId, newStatus) {
    const statusMapToBackend = {
      'Available': 'Szabad',
      'Busy': 'Mentésen',
      'OnLeave': 'Szabadságon',
      'Sick': 'Betegállományban',
      'OffDuty': 'Szabadnapos'
    };
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/drivers/${driverId}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: statusMapToBackend[newStatus] || newStatus })
        });
      }
    } catch (err) {
      console.warn('Backend updateDriverStatus hiba:', err);
    }

    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const driver = drivers.find(d => d.id === parseInt(driverId));
    if (driver) {
      driver.status = newStatus;
      localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    }
    return driver;
  },

  // Sofőr törlése
  async deleteDriver(driverId) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/drivers/${driverId}`, { method: 'DELETE' });
      }
    } catch (err) {
      console.warn('Backend deleteDriver hiba:', err);
    }
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const filtered = drivers.filter(d => d.id !== parseInt(driverId));
    localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(filtered));
    return true;
  },

  // Új mentőjármű felvétele
  async addTruck(truckData) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/trucks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plateNumber: truckData.plateNumber.trim().toUpperCase(),
            model: truckData.model.trim(),
            capacityKg: parseInt(truckData.capacityKg) || 3500,
            hasWinch: truckData.hasWinch === true,
            hasCrane: truckData.hasCrane === true,
            truckType: 'Platós mentő',
            readinessStatus: 'Aktív'
          })
        });
        if (res.ok) {
          const created = await res.json();
          return normalizeTruck(created);
        }
      }
    } catch (err) {
      console.warn('Backend addTruck hiba:', err);
    }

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

  // Mentőjármű státuszának módosítása
  async updateTruckStatus(truckId, newStatus) {
    const statusMapToBackend = {
      'Available': 'Aktív',
      'Busy': 'Mentésen',
      'Maintenance': 'Karbantartás alatt'
    };
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/trucks/${truckId}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: statusMapToBackend[newStatus] || newStatus })
        });
      }
    } catch (err) {
      console.warn('Backend updateTruckStatus hiba:', err);
    }

    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const truck = trucks.find(t => t.id === parseInt(truckId));
    if (truck) {
      truck.status = newStatus;
      localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(trucks));
    }
    return truck;
  },

  // Mentőjármű törlése
  async deleteTruck(truckId) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/trucks/${truckId}`, { method: 'DELETE' });
      }
    } catch (err) {
      console.warn('Backend deleteTruck hiba:', err);
    }
    const trucks = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRUCKS) || '[]');
    const filtered = trucks.filter(t => t.id !== parseInt(truckId));
    localStorage.setItem(STORAGE_KEYS.TRUCKS, JSON.stringify(filtered));
    return true;
  },

  // Ügyfél értékelés mentése
  async submitReview(requestId, rating, comment) {
    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const req = requests.find(r => r.id === requestId);
    if (req) {
      req.review = {
        rating: parseInt(rating),
        comment: comment.trim(),
        createdAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    }
    return req;
  },

  // Felhasználói bejelentkezés (Admin, Diszpécser, Sofőr)
  async login(username, password) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        if (res.ok) {
          return await res.json();
        }
      }
    } catch (err) {
      console.warn('Backend login hiba, fallback helyi azonosításra:', err);
    }

    // Offline / Demo fallback
    const u = username.trim().toLowerCase();
    const p = password.trim();

    if (u === 'admin' && p === 'admin123') {
      return { id: 1, username: 'admin', fullName: 'Bognár Dávid (Rendszergazda)', role: 'Admin', driverId: null };
    }
    if (u === 'diszpecser' && p === 'rescue2026') {
      return { id: 2, username: 'diszpecser', fullName: 'Horváth Ádám (Diszpécser)', role: 'Dispatcher', driverId: null };
    }
    if (u === 'sofor1' && p === 'rescue2026') {
      return { id: 101, username: 'sofor1', fullName: 'Kovács Péter (Autómentő)', role: 'Driver', driverId: 1 };
    }
    if (u === 'sofor2' && p === 'rescue2026') {
      return { id: 102, username: 'sofor2', fullName: 'Németh Zoltán (Autómentő)', role: 'Driver', driverId: 2 };
    }
    if (u.startsWith('sofor') && p === 'rescue2026') {
      return { id: 103, username: u, fullName: 'Autómentő Sofőr', role: 'Driver', driverId: 1 };
    }
    return null;
  },

  // Sofőr élő GPS pozíciójának beküldése
  async updateDriverLocation(driverId, lat, lng) {
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        await fetch(`${API_BASE_URL}/drivers/${driverId}/location`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lng })
        });
      }
    } catch (err) {
      console.warn('Backend updateDriverLocation hiba:', err);
    }

    // Helyi szinkronizáció
    const drivers = JSON.parse(localStorage.getItem(STORAGE_KEYS.DRIVERS) || '[]');
    const driver = drivers.find(d => d.id === parseInt(driverId));
    if (driver) {
      driver.currentLat = lat;
      driver.currentLng = lng;
      localStorage.setItem(STORAGE_KEYS.DRIVERS, JSON.stringify(drivers));
    }
  },

  // Sofőr aktív folyamatban lévő mentésének lekérése
  async getActiveRequestForDriver(driverId) {
    const numId = parseInt(driverId);
    try {
      const isLive = await this.checkBackendAvailability();
      if (isLive) {
        const res = await fetch(`${API_BASE_URL}/requests/driver/${numId}/active`);
        if (res.ok) {
          const req = await res.json();
          return req ? normalizeRequest(req) : null;
        }
      }
    } catch (err) {
      console.warn('Backend getActiveRequestForDriver hiba, fallback.');
    }

    const requests = JSON.parse(localStorage.getItem(STORAGE_KEYS.REQUESTS) || '[]');
    const active = requests.find(r => 
      (r.driverId === numId || r.assignedDriverId === numId) &&
      ['Assigned', 'OnWay', 'OnSite', 'Towing'].includes(r.status)
    );
    return active ? normalizeRequest(active) : null;
  }
};
