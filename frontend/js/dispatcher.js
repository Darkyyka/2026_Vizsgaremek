/**
 * Diszpécseri vezérlőpult logikája (dispatcher.js)
 * Kezeli a mentések listázását, szűrését, sofőr és jármű hozzárendelését, státuszléptetést.
 */

let allRequests = [];
let allDrivers = [];
let allTrucks = [];
let activeFilter = 'ALL';
let currentSelectedRequestId = null;

const STATUS_CONFIG = {
  Pending: { label: 'Új kérés', class: 'status-pending' },
  Assigned: { label: 'Kiosztva', class: 'status-assigned' },
  OnWay: { label: 'Úton', class: 'status-on-way' },
  OnSite: { label: 'Helyszínen', class: 'status-on-site' },
  Towing: { label: 'Szállítás alatt', class: 'status-towing' },
  Completed: { label: 'Befejezve', class: 'status-completed' },
  Cancelled: { label: 'Lemondva', class: 'status-cancelled' }
};

// Autentikációs őr: ha nincs bejelentkezve, azonnal a login oldalra dobjuk
const currentUserJson = localStorage.getItem('rescue_auth_user');
if (!currentUserJson) {
  window.location.href = 'login.html';
}
const currentUser = JSON.parse(currentUserJson || '{}');

// Éjszakai (Dark Mode) ergonómiai téma kezelése
function initTheme() {
  const savedTheme = localStorage.getItem('flashrescue_dispatcher_theme') || 'light';
  applyTheme(savedTheme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light';
  const newTheme = current === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
  localStorage.setItem('flashrescue_dispatcher_theme', newTheme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-bs-theme', theme);
  const icon = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  if (icon && label) {
    if (theme === 'dark') {
      icon.className = 'bi bi-sun-fill text-warning';
      label.textContent = 'Nappali';
    } else {
      icon.className = 'bi bi-moon-stars-fill';
      label.textContent = 'Éjszakai';
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  setupUserHeader();
  await loadInitialData();
  setupEventListeners();
  renderDashboard();

  // Valós idejű szinkronizáció fülek között (ha új mentés érkezik az index.html-ről)
  window.addEventListener('storage', async (e) => {
    if (e.key === 'rescue_system_requests' || !e.key) {
      await loadInitialData();
      renderDashboard();
    }
  });

  // 4 másodpercenkénti automatikus csendes frissítés (csak ha nincs nyitott modál)
  setInterval(async () => {
    if (document.querySelector('.modal.show')) return;
    await loadInitialData();
    renderDashboard();
  }, 4000);
});

function setupUserHeader() {
  const userDisplay = document.getElementById('loggedInUserDisplay');
  if (userDisplay && currentUser.fullName) {
    const isAdmin = currentUser.role === 'Admin';
    const roleBadge = isAdmin
      ? '<span class="badge bg-danger text-white me-1"><i class="bi bi-shield-lock-fill"></i> Rendszergazda (Admin)</span>'
      : '<span class="badge bg-primary text-white me-1"><i class="bi bi-headset"></i> Diszpécser</span>';
    userDisplay.innerHTML = `${roleBadge} <strong>${currentUser.fullName}</strong>`;
  }
}

function handleLogout() {
  localStorage.removeItem('rescue_auth_user');
  window.location.href = 'login.html';
}

let previousRequestCount = null;

async function loadInitialData() {
  const newRequests = await RescueApi.getRequests();
  allDrivers = await RescueApi.getDrivers();
  allTrucks = await RescueApi.getTrucks();

  // Ha új mentés érkezett, megszólal a diszpécseri értesítő hang és felugrik a toast
  if (previousRequestCount !== null && newRequests.length > previousRequestCount) {
    const newest = newRequests[0];
    showDispatcherNewOrderToast(newest);
  }
  allRequests = newRequests;
  previousRequestCount = allRequests.length;
}

function showDispatcherNewOrderToast(req) {
  const toastEl = document.getElementById('dispatcherLiveToast');
  if (toastEl && req) {
    document.getElementById('dispatcherToastTitle').textContent = req.isUrgent ? 'SÜRGŐS segélyhívás érkezett!' : 'Új mentési kérés érkezett!';
    document.getElementById('dispatcherToastMessage').textContent = `${req.clientName} (${req.vehiclePlate}) - ${req.pickupAddress}`;
    const toast = new bootstrap.Toast(toastEl, { delay: 5000 });
    toast.show();
  }
  playNotificationSound('alert');
}

function playNotificationSound(type = 'alert') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 1100].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.15);
      gain.gain.setValueAtTime(0.25, now + idx * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.22);
    });
  } catch (err) {}
}

function setupEventListeners() {
  // Szűrő gombok
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderTable();
    });
  });

  // Szöveges kereső
  const searchInput = document.getElementById('tableSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      renderTable();
    });
  }

  // Sofőr és jármű mentése a modálban
  const assignForm = document.getElementById('assignModalForm');
  if (assignForm) {
    assignForm.addEventListener('submit', handleAssignSubmit);
  }

  // Manuális telefonos segélyhívás űrlap kezelése
  const manualForm = document.getElementById('manualOrderForm');
  if (manualForm) {
    manualForm.addEventListener('submit', handleManualOrderSubmit);
  }

  // Új sofőr felvétele űrlap
  const addDriverForm = document.getElementById('addDriverForm');
  if (addDriverForm) {
    addDriverForm.addEventListener('submit', handleAddDriverSubmit);
  }

  // Új mentőautó felvétele űrlap
  const addTruckForm = document.getElementById('addTruckForm');
  if (addTruckForm) {
    addTruckForm.addEventListener('submit', handleAddTruckSubmit);
  }

  // Manuális űrlap árkalkuláció események
  ['manualProblemType', 'manualVehicleType', 'manualKm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateManualCalculatedCost);
  });

  // Manuális űrlap távolságszámítás gomb
  const manualCalcBtn = document.getElementById('manualCalcDistanceBtn');
  if (manualCalcBtn) {
    manualCalcBtn.addEventListener('click', calculateManualDistance);
  }
  const manualDropoffInput = document.getElementById('manualDropoff');
  if (manualDropoffInput) {
    manualDropoffInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        calculateManualDistance();
      }
    });
  }

  // Státusz gyorsmódosítás gomb
  const updateStatusBtn = document.getElementById('updateStatusBtn');
  if (updateStatusBtn) {
    updateStatusBtn.addEventListener('click', handleStatusUpdate);
  }
}

function renderDashboard() {
  renderKpiCards();
  renderTable();
  renderFleetOverview();
  populateManualOrderDropdowns();
}

// Manuális telefonos modál legördülőinek feltöltése
function populateManualOrderDropdowns() {
  const driverSel = document.getElementById('manualDriverSelect');
  const truckSel = document.getElementById('manualTruckSelect');
  if (!driverSel || !truckSel) return;

  const statusHu = {
    Available: '🟢 Szabad',
    Busy: '🟡 Mentésen (Foglalt) ⛔',
    OnLeave: '🔵 Szabadságon ⛔',
    Sick: '🔴 Betegállomány ⛔',
    OffDuty: '⚪ Szabadnapos ⛔'
  };

  driverSel.innerHTML = '<option value="">-- Kijelölés később (Várakozó sor) --</option>' + 
    allDrivers.map(d => {
      const isUnavailable = d.status !== 'Available';
      return `<option value="${d.id}" ${isUnavailable ? 'disabled style="color: #999;"' : ''}>
        ${d.name} (${d.license}) - ${statusHu[d.status] || d.status}
      </option>`;
    }).join('');

  truckSel.innerHTML = '<option value="">-- Kijelölés később --</option>' + 
    allTrucks.map(t => {
      const isTruckUnavailable = t.status !== 'Available';
      return `<option value="${t.id}" ${isTruckUnavailable ? 'disabled style="color: #999;"' : ''}>
        ${t.model} [${t.plateNumber}] - ${t.status === 'Available' ? '🟢 Szabad' : '🟡 Mentésen (Foglalt) ⛔'}
      </option>`;
    }).join('');
}

// Mentési megbízás törlése (Csak Admin jogosultsággal!)
async function handleDeleteRequest(requestId) {
  if (currentUser.role !== 'Admin') {
    alert('Hozzáférés megtagadva!\nMentési megbízások végleges törléséhez Rendszergazda (Admin) jogosultság szükséges.\n\nDiszpécserként a megbízást "Lemondva" státuszra tudja állítani a Kezelés gombbal!');
    return;
  }

  if (!confirm(`Biztosan törölni szeretné a(z) ${requestId} azonosítójú mentési megbízást?\nA művelet nem vonható vissza!`)) {
    return;
  }
  await RescueApi.deleteRequest(requestId);
  await loadInitialData();
  renderDashboard();
}

// Manuális telefonos felvételnél a két cím közti távolság és ár automatikus számítása
async function calculateManualDistance() {
  const pickup = document.getElementById('manualPickup').value.trim();
  const dropoff = document.getElementById('manualDropoff').value.trim();
  const statusEl = document.getElementById('manualGeoStatusText');

  if (!pickup || !dropoff) {
    statusEl.innerHTML = '<span class="text-warning"><i class="bi bi-exclamation-circle"></i> Kérjük, adja meg a felvételi és a leadási címet is a számításhoz!</span>';
    return;
  }

  statusEl.innerHTML = '<span class="spinner-border spinner-border-sm text-primary"></span> Címek geokódolása és közúti távolság számítása...';

  try {
    const [resPickup, resDropoff] = await Promise.all([
      fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(pickup)}&format=json&limit=1&accept-language=hu`).then(r => r.json()),
      fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(dropoff)}&format=json&limit=1&accept-language=hu`).then(r => r.json())
    ]);

    if (resPickup && resPickup.length > 0 && resDropoff && resDropoff.length > 0) {
      const lat1 = parseFloat(resPickup[0].lat);
      const lon1 = parseFloat(resPickup[0].lon);
      const lat2 = parseFloat(resDropoff[0].lat);
      const lon2 = parseFloat(resDropoff[0].lon);

      // Valós közúti útvonal lekérése OSRM-ből (valódi közutakon körbevezetve, nem légvonalban!)
      let roadKm = null;
      try {
        const osrmRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${lon1},${lat1};${lon2},${lat2}?overview=false`);
        if (osrmRes.ok) {
          const osrmData = await osrmRes.json();
          if (osrmData && osrmData.routes && osrmData.routes.length > 0) {
            roadKm = Math.max(3, Math.round(osrmData.routes[0].distance / 1000));
          }
        }
      } catch (e) {
        console.warn('OSRM router hiba:', e);
      }

      if (!roadKm) {
        // Fallback képlet ha nem elérhető a router
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        roadKm = Math.max(3, Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.35));
      }

      document.getElementById('manualKm').value = roadKm;
      updateManualCalculatedCost();

      statusEl.innerHTML = `<span class="text-success fw-bold"><i class="bi bi-check-circle-fill"></i> Címek sikeresen beazonosítva! Valós közúti távolság: ${roadKm} km</span>`;
    } else {
      statusEl.innerHTML = '<span class="text-warning"><i class="bi bi-exclamation-triangle"></i> Valamelyik címet nem sikerült beazonosítani, kérjük pontosítsa (pl. városnévvel)!</span>';
    }
  } catch (err) {
    statusEl.innerHTML = '<span class="text-danger">Hiba a távolság kiszámításakor.</span>';
  }
}

// Manuális űrlap dinamikus árszámítása
function updateManualCalculatedCost() {
  const problemType = document.getElementById('manualProblemType').value;
  const vehicleType = document.getElementById('manualVehicleType').value;
  const km = parseInt(document.getElementById('manualKm').value) || 10;

  const basePrices = {
    FLATBED_TOW: { base: 22000, perKm: 450 },
    WINCH_RESCUE: { base: 32000, perKm: 480 },
    CRANE_RESCUE: { base: 45000, perKm: 550 },
    ON_SITE_BATTERY: { base: 15000, perKm: 350 },
    ON_SITE_TIRE: { base: 16000, perKm: 350 }
  };

  const p = basePrices[problemType] || basePrices.FLATBED_TOW;
  let mult = 1.0;
  if (vehicleType === 'Furgon / Kisteherautó') mult = 1.25;
  if (vehicleType === 'SUV / Terepjáró') mult = 1.15;
  if (vehicleType === 'Motorkerékpár') mult = 0.85;

  const calculated = Math.round(p.base * mult) + (km * p.perKm);
  document.getElementById('manualCost').value = calculated;
}

// Telefonos mentés beküldése
async function handleManualOrderSubmit(e) {
  e.preventDefault();

  const driverId = document.getElementById('manualDriverSelect').value;
  const truckId = document.getElementById('manualTruckSelect').value;

  // Érvényesítés: szabadságon, betegállományban, szabadnapon vagy mentésen lévő sofőr nem jelölhető ki
  if (driverId) {
    const driver = allDrivers.find(d => d.id === parseInt(driverId));
    if (driver && driver.status !== 'Available') {
      const labels = {
        Busy: 'már másik mentésen dolgozik',
        OnLeave: 'szabadságon van',
        Sick: 'betegállományban van',
        OffDuty: 'szabadnapon van'
      };
      alert(`Hiba! ${driver.name} jelenleg ${labels[driver.status] || driver.status}, ezért nem osztható be!\nKérjük válasszon szabad munkatársat, vagy hagyja üresen a mezőt (így a kérés a várakozó sorba kerül, amíg fel nem szabadul egy sofőr).`);
      return;
    }
  }

  if (truckId) {
    const truck = allTrucks.find(t => t.id === parseInt(truckId));
    if (truck && truck.status !== 'Available') {
      alert(`Hiba! A(z) ${truck.model} mentőautó jelenleg foglalt!\nKérjük válasszon szabad járművet.`);
      return;
    }
  }

  const newRequest = {
    clientName: document.getElementById('manualClientName').value.trim(),
    clientPhone: document.getElementById('manualClientPhone').value.trim(),
    vehicleType: document.getElementById('manualVehicleType').value,
    vehiclePlate: document.getElementById('manualVehiclePlate').value.trim().toUpperCase(),
    pickupAddress: document.getElementById('manualPickup').value.trim(),
    pickupLat: 47.4979,
    pickupLng: 19.0543,
    dropoffAddress: document.getElementById('manualDropoff').value.trim(),
    problemType: document.getElementById('manualProblemType').value,
    problemDescription: document.getElementById('manualNotes').value.trim() || 'Telefonos bejelentés',
    estimatedDistanceKm: parseInt(document.getElementById('manualKm').value) || 15,
    estimatedCost: parseInt(document.getElementById('manualCost').value) || 25000,
    isUrgent: document.getElementById('manualUrgentSwitch') ? document.getElementById('manualUrgentSwitch').checked : false
  };

  const created = await RescueApi.createRequest(newRequest);

  // Ha azonnal kijelölt sofőrt és teherautót:
  if (driverId && truckId) {
    await RescueApi.assignDriver(created.id, driverId, truckId);
  }

  // Újratöltjük az adatokat
  await loadInitialData();
  renderDashboard();

  // Modál bezárása és űrlap ürítése
  document.getElementById('manualOrderForm').reset();
  bootstrap.Modal.getInstance(document.getElementById('manualOrderModal')).hide();

  alert(`A mentés sikeresen rögzítve!\nAzonosító: ${created.id}`);
}

// Felső KPI mutatók kiszámítása
function renderKpiCards() {
  const total = allRequests.length;
  const pending = allRequests.filter(r => r.status === 'Pending').length;
  const inProgress = allRequests.filter(r => ['Assigned', 'OnWay', 'OnSite', 'Towing'].includes(r.status)).length;
  const completed = allRequests.filter(r => r.status === 'Completed').length;

  document.getElementById('kpiTotal').textContent = total;
  document.getElementById('kpiPending').textContent = pending;
  document.getElementById('kpiInProgress').textContent = inProgress;
  document.getElementById('kpiCompleted').textContent = completed;
}

// Táblázat kirajzolása a szűrők alapján
function renderTable() {
  const tbody = document.getElementById('requestsTableBody');
  const searchTerm = (document.getElementById('tableSearchInput').value || '').toLowerCase().trim();

  let filtered = allRequests.filter(r => {
    if (activeFilter === 'PENDING') return r.status === 'Pending';
    if (activeFilter === 'IN_PROGRESS') return ['Assigned', 'OnWay', 'OnSite', 'Towing'].includes(r.status);
    if (activeFilter === 'COMPLETED') return r.status === 'Completed';
    return true; // 'ALL'
  });

  if (searchTerm) {
    filtered = filtered.filter(r => 
      r.id.toLowerCase().includes(searchTerm) ||
      r.clientName.toLowerCase().includes(searchTerm) ||
      r.vehiclePlate.toLowerCase().includes(searchTerm) ||
      (r.pickupAddress && r.pickupAddress.toLowerCase().includes(searchTerm))
    );
  }

  // Prioritási rendezés: a SÜRGŐS várakozó esetek kerülnek mindig a lista legtetejére!
  filtered.sort((a, b) => {
    if (a.status === 'Pending' && a.isUrgent && !(b.status === 'Pending' && b.isUrgent)) return -1;
    if (b.status === 'Pending' && b.isUrgent && !(a.status === 'Pending' && a.isUrgent)) return 1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-4 text-muted">
          <i class="bi bi-inbox fs-2 d-block mb-1"></i>
          Nincs megjeleníthető mentési kérés a megadott szűrőkkel.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(req => {
    const statusObj = STATUS_CONFIG[req.status] || { label: req.status, class: 'bg-secondary text-white' };
    const driver = allDrivers.find(d => d.id === req.driverId);
    const truck = allTrucks.find(t => t.id === req.truckId);
    const dateFormatted = new Date(req.createdAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });

    return `
      <tr>
        <td class="fw-bold text-primary">
          ${req.id}
          ${req.isUrgent ? '<div class="badge bg-danger text-white small mt-1 d-block"><i class="bi bi-exclamation-octagon-fill"></i> SÜRGŐS</div>' : ''}
        </td>
        <td>
          <div class="fw-bold">${req.clientName}</div>
          <small class="text-muted"><i class="bi bi-telephone"></i> ${req.clientPhone}</small>
        </td>
        <td>
          <div>${req.vehicleType}</div>
          <span class="badge bg-light text-dark border">${req.vehiclePlate}</span>
        </td>
        <td class="small" style="max-width: 220px;">
          <div class="text-truncate" title="${req.pickupAddress}"><i class="bi bi-geo-alt text-danger"></i> ${req.pickupAddress}</div>
          <div class="text-muted text-truncate" title="${req.dropoffAddress || '-'}"><i class="bi bi-flag text-success"></i> ${req.dropoffAddress || '-'}</div>
        </td>
        <td>
          <span class="status-badge ${statusObj.class}">${statusObj.label}</span>
        </td>
        <td class="small">
          ${driver ? `<div><strong>${driver.name}</strong></div><small class="text-muted">${truck ? truck.model : ''}</small>` : '<span class="text-danger fw-bold"><i class="bi bi-exclamation-triangle"></i> Nincs kijelölve</span>'}
        </td>
        <td class="fw-bold text-end">
          ${(req.estimatedCost || 0).toLocaleString('hu-HU')} Ft
        </td>
        <td class="text-end">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary" onclick="openAssignModal('${req.id}')" title="Kezelés / Hozzárendelés">
              <i class="bi bi-pencil-square"></i> Kezelés
            </button>
            <button class="btn btn-outline-dark" onclick="openWorkOrderModal('${req.id}')" title="Munkalap / Számla nyomtatása">
              <i class="bi bi-printer"></i>
            </button>
            <a href="tracking.html?code=${req.id}" target="_blank" class="btn btn-outline-secondary" title="Ügyféli nézet">
              <i class="bi bi-eye"></i>
            </a>
            ${currentUser.role === 'Admin' ? `
              <button class="btn btn-outline-danger" onclick="handleDeleteRequest('${req.id}')" title="Megbízás törlése (Rendszergazda)">
                <i class="bi bi-trash"></i>
              </button>
            ` : `
              <button class="btn btn-outline-secondary opacity-50" onclick="handleDeleteRequest('${req.id}')" title="Törlés zárolva: Csak Admin jogosultsággal">
                <i class="bi bi-lock-fill"></i>
              </button>
            `}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Kezelő Modális ablak megnyitása
function openAssignModal(requestId) {
  currentSelectedRequestId = requestId;
  const req = allRequests.find(r => r.id === requestId);
  if (!req) return;

  document.getElementById('modalRequestIdDisplay').textContent = req.id;
  document.getElementById('modalClientInfo').textContent = `${req.clientName} (${req.clientPhone}) - ${req.vehicleType} [${req.vehiclePlate}]`;
  document.getElementById('modalLocationInfo').textContent = `${req.pickupAddress} -> ${req.dropoffAddress || 'Nincs megadva'}`;
  document.getElementById('modalProblemInfo').textContent = req.problemDescription || req.problemType;

  // Sofőr legördülő feltöltése (csak a Szabad sofőrök választhatók!)
  const statusHu = {
    Available: '🟢 Szabad',
    Busy: '🟡 Mentésen (Foglalt) ⛔',
    OnLeave: '🔵 Szabadságon ⛔',
    Sick: '🔴 Betegállomány ⛔',
    OffDuty: '⚪ Szabadnapos ⛔'
  };

  const driverSelect = document.getElementById('modalDriverSelect');
  driverSelect.innerHTML = '<option value="">-- Válasszon sofőrt --</option>' + 
    allDrivers.map(d => {
      const isUnavailable = d.status !== 'Available';
      const isSelected = req.driverId === d.id;
      return `<option value="${d.id}" ${isSelected ? 'selected' : ''} ${isUnavailable && !isSelected ? 'disabled style="color: #999;"' : ''}>
        ${d.name} (${d.license}) - ${statusHu[d.status] || d.status}
      </option>`;
    }).join('');

  // Jármű legördülő feltöltése (csak a Szabad járművek választhatók!)
  const truckSelect = document.getElementById('modalTruckSelect');
  truckSelect.innerHTML = '<option value="">-- Válasszon mentőautót --</option>' + 
    allTrucks.map(t => {
      const isTruckUnavailable = t.status !== 'Available';
      const isSelected = req.truckId === t.id;
      return `<option value="${t.id}" ${isSelected ? 'selected' : ''} ${isTruckUnavailable && !isSelected ? 'disabled style="color: #999;"' : ''}>
        ${t.model} [${t.plateNumber}] - ${t.status === 'Available' ? '🟢 Szabad' : '🟡 Mentésen (Foglalt) ⛔'}
      </option>`;
    }).join('');

  // Státusz beállítása
  document.getElementById('modalStatusSelect').value = req.status;

  // Sürgősségi kapcsoló állapotának beállítása
  const urgentSwitch = document.getElementById('modalUrgentSwitch');
  if (urgentSwitch) {
    urgentSwitch.checked = req.isUrgent === true;
    urgentSwitch.onchange = async () => {
      await RescueApi.updateUrgent(currentSelectedRequestId, urgentSwitch.checked);
      await loadInitialData();
      renderDashboard();
    };
  }

  const modal = new bootstrap.Modal(document.getElementById('assignModal'));
  modal.show();
}

// Sofőr és teherautó hozzárendelés mentése
async function handleAssignSubmit(e) {
  e.preventDefault();
  const driverId = document.getElementById('modalDriverSelect').value;
  const truckId = document.getElementById('modalTruckSelect').value;

  if (!driverId || !truckId) {
    alert('Kérjük, válasszon ki egy sofőrt és egy hozzá tartozó mentőjárművet is!');
    return;
  }

  // Érvényesítés: szabadságon, betegen, szabadnapon vagy mentésen lévő sofőr ellenőrzése
  const driver = allDrivers.find(d => d.id === parseInt(driverId));
  if (driver && currentSelectedRequestId) {
    const currentReq = allRequests.find(r => r.id === currentSelectedRequestId);
    if (driver.status !== 'Available' && (!currentReq || currentReq.driverId !== driver.id)) {
      const labels = {
        Busy: 'már másik mentésen dolgozik',
        OnLeave: 'szabadságon van',
        Sick: 'betegállományban van',
        OffDuty: 'szabadnapon van'
      };
      alert(`Nem osztható be!\n${driver.name} jelenleg ${labels[driver.status] || driver.status}.\nKérjük válasszon szabad sofőrt, vagy várja meg a jelenlegi mentés befejezését!`);
      return;
    }
  }

  // Érvényesítés mentőjárműre
  const truck = allTrucks.find(t => t.id === parseInt(truckId));
  if (truck && currentSelectedRequestId) {
    const currentReq = allRequests.find(r => r.id === currentSelectedRequestId);
    if (truck.status !== 'Available' && (!currentReq || currentReq.truckId !== truck.id)) {
      alert(`A(z) ${truck.model} mentőautó jelenleg foglalt egy másik megbízásnál!`);
      return;
    }
  }

  await RescueApi.assignDriver(currentSelectedRequestId, driverId, truckId);
  await loadInitialData();
  renderDashboard();

  bootstrap.Modal.getInstance(document.getElementById('assignModal')).hide();
}

// Státusz gyorsmódosítása
async function handleStatusUpdate() {
  const newStatus = document.getElementById('modalStatusSelect').value;
  const note = document.getElementById('modalStatusNote').value.trim();

  await RescueApi.updateStatus(currentSelectedRequestId, newStatus, note);
  await loadInitialData();
  renderDashboard();

  bootstrap.Modal.getInstance(document.getElementById('assignModal')).hide();
}

// Munkalap és Számla modális ablak megjelenítése
function openWorkOrderModal(requestId) {
  const req = allRequests.find(r => r.id === requestId);
  if (!req) return;

  const driver = allDrivers.find(d => d.id === req.driverId);
  const truck = allTrucks.find(t => t.id === req.truckId);

  document.getElementById('woId').textContent = req.id;
  document.getElementById('woDate').textContent = new Date(req.createdAt).toLocaleDateString('hu-HU') + ' ' + new Date(req.createdAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('woClientName').textContent = req.clientName;
  document.getElementById('woClientPhone').textContent = req.clientPhone;
  document.getElementById('woVehicle').textContent = `${req.vehicleType} [${req.vehiclePlate}]`;
  document.getElementById('woPickup').textContent = req.pickupAddress;
  document.getElementById('woDropoff').textContent = req.dropoffAddress || 'Kijelölt műhely / bázis';
  document.getElementById('woProblem').textContent = req.problemDescription || req.problemType;
  
  document.getElementById('woDriver').textContent = driver ? `${driver.name} (Jogosítvány: ${driver.license})` : 'Nincs rögzítve';
  document.getElementById('woTruck').textContent = truck ? `${truck.model} (Rendszám: ${truck.plateNumber})` : 'Nincs rögzítve';

  // Pénzügyi bontás
  const total = req.estimatedCost || 25000;
  const net = Math.round(total / 1.27);
  const vat = total - net;

  document.getElementById('woNetTotal').textContent = `${net.toLocaleString('hu-HU')} Ft`;
  document.getElementById('woVatTotal').textContent = `${vat.toLocaleString('hu-HU')} Ft`;
  document.getElementById('woGrossTotal').textContent = `${total.toLocaleString('hu-HU')} Ft`;

  const modal = new bootstrap.Modal(document.getElementById('workOrderModal'));
  modal.show();
}

function printWorkOrder() {
  window.print();
}

// Mentések exportálása CSV formátumban (Excel-kompatibilis UTF-8 BOM-mal)
function exportToCsv() {
  if (allRequests.length === 0) {
    alert('Nincs exportálható adat!');
    return;
  }

  const headers = ['Azonosító', 'Ügyfél neve', 'Telefonszám', 'Járműtípus', 'Rendszám', 'Helyszín', 'Leadás', 'Státusz', 'Sofőr', 'Költség (Ft)', 'Dátum'];
  
  const rows = allRequests.map(r => {
    const driver = allDrivers.find(d => d.id === r.driverId);
    return [
      `"${r.id}"`,
      `"${r.clientName.replace(/"/g, '""')}"`,
      `"${r.clientPhone}"`,
      `"${r.vehicleType}"`,
      `"${r.vehiclePlate}"`,
      `"${(r.pickupAddress || '').replace(/"/g, '""')}"`,
      `"${(r.dropoffAddress || '').replace(/"/g, '""')}"`,
      `"${STATUS_CONFIG[r.status]?.label || r.status}"`,
      `"${driver ? driver.name : 'Nincs'}"`,
      r.estimatedCost || 0,
      `"${new Date(r.createdAt).toLocaleString('hu-HU')}"`
    ].join(';');
  });

  // UTF-8 BOM a helyes magyar ékezetekhez Excelben
  const csvContent = '\uFEFF' + headers.join(';') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `mentesi_naplo_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
function renderFleetOverview() {
  const driverContainer = document.getElementById('driverFleetList');
  if (driverContainer) {
    driverContainer.innerHTML = allDrivers.map(d => {
      let badgeClass = 'bg-success';
      let statusLabel = 'Szabad';
      if (d.status === 'Busy') { badgeClass = 'bg-warning text-dark'; statusLabel = 'Mentésen'; }
      if (d.status === 'OnLeave') { badgeClass = 'bg-info text-dark'; statusLabel = 'Szabadságon'; }
      if (d.status === 'Sick') { badgeClass = 'bg-danger'; statusLabel = 'Betegállomány'; }
      if (d.status === 'OffDuty') { badgeClass = 'bg-secondary'; statusLabel = 'Szabadnapos'; }

      return `
        <li class="list-group-item d-flex justify-content-between align-items-center py-2">
          <div>
            <strong>${d.name}</strong> <small class="text-muted">(${d.license})</small>
            <div class="small text-muted"><i class="bi bi-telephone"></i> ${d.phone}</div>
          </div>
          <span class="badge ${badgeClass} cursor-pointer" onclick="openDriverManagementModal()" title="Kattintson az állapot módosításához">
            ${statusLabel}
          </span>
        </li>
      `;
    }).join('');
  }

  const truckContainer = document.getElementById('truckFleetList');
  if (truckContainer) {
    truckContainer.innerHTML = allTrucks.map(t => {
      let badgeClass = 'bg-success';
      let statusLabel = 'Szabad';
      if (t.status === 'Busy') { badgeClass = 'bg-warning text-dark'; statusLabel = 'Mentésen'; }
      if (t.status === 'Maintenance') { badgeClass = 'bg-danger'; statusLabel = 'Szervizben'; }

      return `
        <li class="list-group-item py-2">
          <div class="d-flex justify-content-between align-items-center">
            <strong>${t.model}</strong>
            <span class="badge ${badgeClass} cursor-pointer" onclick="openTruckManagementModal()" title="Kattintson az állapot módosításához">
              ${statusLabel}
            </span>
          </div>
          <div class="d-flex justify-content-between align-items-center mt-1">
            <span class="badge bg-dark">${t.plateNumber}</span>
            <small class="text-muted">
              ${t.capacityKg} kg | 
              ${t.hasCrane ? '<span class="text-primary fw-bold">Daru</span> ' : ''}
              ${t.hasWinch ? '<span class="text-success fw-bold">Csörlő</span>' : ''}
            </small>
          </div>
        </li>
      `;
    }).join('');
  }
}

// Sofőrök kezelése modális ablak megnyitása és táblázat renderelése
function openDriverManagementModal() {
  const isAdmin = currentUser.role === 'Admin';
  const addArea = document.getElementById('addDriverCardArea');
  const noticeArea = document.getElementById('driverAdminOnlyNotice');

  if (addArea) {
    if (isAdmin) {
      addArea.classList.remove('d-none');
      if (noticeArea) noticeArea.classList.add('d-none');
    } else {
      addArea.classList.add('d-none');
      if (noticeArea) noticeArea.classList.remove('d-none');
    }
  }

  renderDriverManagementTable();
  const modal = new bootstrap.Modal(document.getElementById('driverManagementModal'));
  modal.show();
}

function renderDriverManagementTable() {
  const tbody = document.getElementById('driverManagementTableBody');
  if (!tbody) return;

  const isAdmin = currentUser.role === 'Admin';

  tbody.innerHTML = allDrivers.map(d => `
    <tr>
      <td class="fw-bold">${d.name}</td>
      <td>${d.phone}</td>
      <td><span class="badge bg-light text-dark border">${d.license}</span></td>
      <td>
        <select class="form-select form-select-sm" onchange="handleDriverStatusChange(${d.id}, this.value)">
          <option value="Available" ${d.status === 'Available' ? 'selected' : ''}>🟢 Szabad</option>
          <option value="Busy" ${d.status === 'Busy' ? 'selected' : ''}>🟡 Mentésen</option>
          <option value="OnLeave" ${d.status === 'OnLeave' ? 'selected' : ''}>🔵 Szabadságon</option>
          <option value="Sick" ${d.status === 'Sick' ? 'selected' : ''}>🔴 Betegállomány</option>
          <option value="OffDuty" ${d.status === 'OffDuty' ? 'selected' : ''}>⚪ Szabadnapos</option>
        </select>
      </td>
      <td class="text-center">
        ${isAdmin ? `
          <button type="button" class="btn btn-outline-danger btn-sm p-1" onclick="handleDeleteDriver(${d.id})" title="Sofőr törlése (Admin)">
            <i class="bi bi-trash"></i>
          </button>
        ` : `
          <span class="text-muted small" title="Törlés csak adminisztrátoroknak"><i class="bi bi-lock-fill"></i></span>
        `}
      </td>
    </tr>
  `).join('');
}

// Új sofőr felvétele
async function handleAddDriverSubmit(e) {
  e.preventDefault();

  if (currentUser.role !== 'Admin') {
    alert('Hozzáférés megtagadva! Új sofőrt felvenni kizárólag Rendszergazda (Admin) jogosultsággal lehet.');
    return;
  }

  const name = document.getElementById('newDriverName').value.trim();
  const phone = document.getElementById('newDriverPhone').value.trim();
  const license = document.getElementById('newDriverLicense').value;

  if (!name || !phone) {
    alert('Kérjük, adja meg a sofőr nevét és telefonszámát!');
    return;
  }

  await RescueApi.addDriver({ name, phone, license, status: 'Available' });
  await loadInitialData();
  renderDashboard();
  renderDriverManagementTable();

  document.getElementById('addDriverForm').reset();
}

// Sofőr státuszának azonnali módosítása
async function handleDriverStatusChange(driverId, newStatus) {
  await RescueApi.updateDriverStatus(driverId, newStatus);
  await loadInitialData();
  renderDashboard();
}

// Sofőr törlése (Csak Admin jogosultsággal)
async function handleDeleteDriver(driverId) {
  if (currentUser.role !== 'Admin') {
    alert('Hozzáférés megtagadva! Sofőrt a nyilvántartásból csak Rendszergazda (Admin) törölhet.');
    return;
  }

  const driver = allDrivers.find(d => d.id === driverId);
  if (!driver) return;

  // Ellenőrizzük, van-e éppen aktív mentésre kiosztva
  const activeRescue = allRequests.find(r => r.driverId === driverId && !['Completed', 'Cancelled'].includes(r.status));
  if (activeRescue) {
    alert(`Nem törölhető! ${driver.name} jelenleg hozzá van rendelve a(z) ${activeRescue.id} azonosítójú aktív mentéshez.`);
    return;
  }

  if (!confirm(`Biztosan törölni szeretné ${driver.name} sofőrt a nyilvántartásból?`)) {
    return;
  }

  await RescueApi.deleteDriver(driverId);
  await loadInitialData();
  renderDashboard();
  renderDriverManagementTable();
}

// Mentőjármű flotta kezelése modális ablak
function openTruckManagementModal() {
  const isAdmin = currentUser.role === 'Admin';
  const addArea = document.getElementById('addTruckCardArea');
  const noticeArea = document.getElementById('truckAdminOnlyNotice');

  if (addArea) {
    if (isAdmin) {
      addArea.classList.remove('d-none');
      if (noticeArea) noticeArea.classList.add('d-none');
    } else {
      addArea.classList.add('d-none');
      if (noticeArea) noticeArea.classList.remove('d-none');
    }
  }

  renderTruckManagementTable();
  const modal = new bootstrap.Modal(document.getElementById('truckManagementModal'));
  modal.show();
}

function renderTruckManagementTable() {
  const tbody = document.getElementById('truckManagementTableBody');
  if (!tbody) return;

  const isAdmin = currentUser.role === 'Admin';

  tbody.innerHTML = allTrucks.map(t => `
    <tr>
      <td class="fw-bold">${t.model}</td>
      <td><span class="badge bg-dark">${t.plateNumber}</span></td>
      <td>${t.capacityKg} kg</td>
      <td class="small">
        ${t.hasWinch ? '<span class="badge bg-success me-1">Csörlő</span>' : ''}
        ${t.hasCrane ? '<span class="badge bg-primary">Daru</span>' : ''}
        ${!t.hasWinch && !t.hasCrane ? '<span class="text-muted">Normál</span>' : ''}
      </td>
      <td>
        <select class="form-select form-select-sm" onchange="handleTruckStatusChange(${t.id}, this.value)">
          <option value="Available" ${t.status === 'Available' ? 'selected' : ''}>🟢 Szabad</option>
          <option value="Busy" ${t.status === 'Busy' ? 'selected' : ''}>🟡 Mentésen</option>
          <option value="Maintenance" ${t.status === 'Maintenance' ? 'selected' : ''}>🔧 Szervizben / Tétlen</option>
        </select>
      </td>
      <td class="text-center">
        ${isAdmin ? `
          <button type="button" class="btn btn-outline-danger btn-sm p-1" onclick="handleDeleteTruck(${t.id})" title="Jármű törlése (Admin)">
            <i class="bi bi-trash"></i>
          </button>
        ` : `
          <span class="text-muted small" title="Törlés csak adminisztrátoroknak"><i class="bi bi-lock-fill"></i></span>
        `}
      </td>
    </tr>
  `).join('');
}

// Új mentőautó felvétele a flottába
async function handleAddTruckSubmit(e) {
  e.preventDefault();

  if (currentUser.role !== 'Admin') {
    alert('Hozzáférés megtagadva! Új mentőautót regisztrálni a flottába kizárólag Rendszergazda (Admin) jogosultsággal lehet.');
    return;
  }

  const model = document.getElementById('newTruckModel').value.trim();
  const plateNumber = document.getElementById('newTruckPlate').value.trim().toUpperCase();
  const capacityKg = parseInt(document.getElementById('newTruckCapacity').value) || 3500;
  const hasWinch = document.getElementById('newTruckWinch').checked;
  const hasCrane = document.getElementById('newTruckCrane').checked;

  if (!model || !plateNumber) {
    alert('Kérjük, adja meg a jármű típusát és forgalmi rendszámát!');
    return;
  }

  await RescueApi.addTruck({ model, plateNumber, capacityKg, hasWinch, hasCrane, status: 'Available' });
  await loadInitialData();
  renderDashboard();
  renderTruckManagementTable();

  document.getElementById('addTruckForm').reset();
  alert(`A(z) ${model} mentőautó (${plateNumber}) sikeresen rögzítve a flottába!`);
}

// Mentőautó elérhetőségi státuszának azonnali módosítása
async function handleTruckStatusChange(truckId, newStatus) {
  await RescueApi.updateTruckStatus(truckId, newStatus);
  await loadInitialData();
  renderDashboard();
}

// Mentőautó törlése (Csak Admin jogosultsággal)
async function handleDeleteTruck(truckId) {
  if (currentUser.role !== 'Admin') {
    alert('Hozzáférés megtagadva! Mentőjárművet a flottából csak Rendszergazda (Admin) törölhet.');
    return;
  }

  const truck = allTrucks.find(t => t.id === truckId);
  if (!truck) return;

  // Ellenőrizzük, van-e éppen aktív mentésre kiosztva
  const activeRescue = allRequests.find(r => r.truckId === truckId && !['Completed', 'Cancelled'].includes(r.status));
  if (activeRescue) {
    alert(`Nem törölhető! A(z) ${truck.model} jelenleg hozzá van rendelve a(z) ${activeRescue.id} azonosítójú aktív mentéshez.`);
    return;
  }

  if (!confirm(`Biztosan törölni szeretné a(z) ${truck.model} [${truck.plateNumber}] mentőautót a flottából?`)) {
    return;
  }

  await RescueApi.deleteTruck(truckId);
  await loadInitialData();
  renderDashboard();
  renderTruckManagementTable();
}
