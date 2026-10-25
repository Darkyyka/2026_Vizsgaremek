/**
 * FlashRescue Sofőr Mobil Alkalmazás Logikája (driver.js)
 * Kezeli a sofőr hitelesítését, az élő GPS koordináták beküldését a backendnek,
 * a valós idejű szinkronizációt a diszpécserrel, valamint a hangos és vizuális értesítéseket.
 */

// 1. Autentikáció ellenőrzése
const authUserRaw = localStorage.getItem('rescue_auth_user');
if (!authUserRaw) {
  window.location.href = 'login.html';
}
const authUser = JSON.parse(authUserRaw || '{}');

// Ha diszpécser vagy admin téved ide, engedjük, de sofőrként
const currentDriverId = parseInt(authUser.driverId) || 1;

let currentActiveOrder = null;
let lastKnownOrderId = null;
let currentCoords = { lat: 46.8417, lng: 16.8416 }; // Zalaegerszeg alapértelmezés
let isCompletingOrder = false;

document.addEventListener('DOMContentLoaded', async () => {
  setupDriverProfile();
  initGpsTracker();
  await syncDriverData();

  // Értesítési engedély kérése mobilböngészőben
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }

  // 3 másodpercenkénti automatikus szinkronizáció a diszpécserrel
  setInterval(async () => {
    await syncDriverData();
  }, 3000);
});

// Sofőr adatainak megjelenítése a fejlécben
async function setupDriverProfile() {
  const nameEl = document.getElementById('driverDisplayName');
  const truckEl = document.getElementById('driverTruckBadge');

  if (nameEl) nameEl.textContent = authUser.fullName || 'Kovács Péter';

  const drivers = await RescueApi.getDrivers();
  const currentDriver = drivers.find(d => d.id === currentDriverId);
  const trucks = await RescueApi.getTrucks();

  if (currentDriver && currentDriver.truckId) {
    const truck = trucks.find(t => t.id === currentDriver.truckId);
    if (truck && truckEl) {
      truckEl.textContent = `${truck.plateNumber} ${truck.model}`;
    }
  }
}

// 2. Hangos és vizuális értesítő rendszer (Web Audio szintetizátor - 100% offline működés)
function playAudioTone(type) {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    if (type === 'new_order') {
      // Két hangú riasztási sziréna (Új mentés érkezett!)
      const now = ctx.currentTime;
      [880, 1175, 880, 1175, 880, 1175].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + i * 0.18);
        gain.gain.setValueAtTime(0.3, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.01, now + (i + 1) * 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + (i + 1) * 0.18);
      });
    } else if (type === 'completed') {
      // Vidám, sikeres akkord (Mentés befejezve)
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.25, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.01, now + (i + 1) * 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + (i + 1) * 0.25);
      });
    } else if (type === 'cancelled') {
      // Mély figyelmeztető hang (Megbízás törölve/visszavonva)
      const now = ctx.currentTime;
      [440, 330, 220].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now + i * 0.2);
        gain.gain.setValueAtTime(0.3, now + i * 0.2);
        gain.gain.exponentialRampToValueAtTime(0.01, now + (i + 1) * 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.2);
        osc.stop(now + (i + 1) * 0.2);
      });
    }
  } catch (err) {
    console.warn('AudioContext hiba:', err);
  }
}

// Teszt sziréna a sofőrnek
function playTestSiren() {
  playAudioTone('new_order');
  showDriverNotification('🚨 ÉRTESÍTÉSI HANG TESZT', 'A mentési riasztórendszer tökéletesen működik!', 'warning');
}

// Felugró értesítő szalag megjelenítése
function showDriverNotification(title, message, bgClass = 'primary') {
  const banner = document.getElementById('driverNotificationBanner');
  if (!banner) return;

  const bgStyles = {
    danger: 'bg-danger text-white border-danger',
    warning: 'bg-warning text-dark border-warning',
    success: 'bg-success text-white border-success',
    primary: 'bg-primary text-white border-primary'
  };

  banner.className = `alert-banner-custom p-3 border shadow-lg ${bgStyles[bgClass] || bgStyles.primary}`;
  banner.innerHTML = `
    <div class="d-flex justify-content-between align-items-center">
      <div class="d-flex align-items-center gap-2">
        <i class="bi bi-bell-fill fs-4"></i>
        <div>
          <strong class="d-block fs-6">${title}</strong>
          <small>${message}</small>
        </div>
      </div>
      <button type="button" class="btn-close ${bgClass === 'warning' ? '' : 'btn-close-white'}" onclick="document.getElementById('driverNotificationBanner').classList.add('d-none')"></button>
    </div>
  `;
  banner.classList.remove('d-none');

  // Rendszer push értesítés ha engedélyezve van
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body: message, icon: 'img/favicon.svg' });
  }

  // Automatikus eltüntetés 8 másodperc után
  setTimeout(() => {
    banner.classList.add('d-none');
  }, 8000);
}

// 3. Valós és szimulált GPS helymeghatározás
function initGpsTracker() {
  if ('geolocation' in navigator) {
    navigator.geolocation.watchPosition(
      (pos) => {
        currentCoords.lat = parseFloat(pos.coords.latitude.toFixed(6));
        currentCoords.lng = parseFloat(pos.coords.longitude.toFixed(6));
        updateGpsDisplay();
        // GPS koordináta beküldése a C# backendnek
        RescueApi.updateDriverLocation(currentDriverId, currentCoords.lat, currentCoords.lng);
      },
      (err) => {
        console.warn('GPS nem érhető el, szimulált Zala vármegyei koordináták használatban.', err);
        updateGpsDisplay();
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
    );
  } else {
    updateGpsDisplay();
  }
}

function updateGpsDisplay() {
  const coordsEl = document.getElementById('gpsCoordsText');
  if (coordsEl) {
    coordsEl.textContent = `${currentCoords.lat}, ${currentCoords.lng}`;
  }
}

// Bemutatóhoz: GPS mozgás szimulálása
function simulateGpsMove() {
  currentCoords.lat += (Math.random() - 0.5) * 0.005;
  currentCoords.lng += (Math.random() - 0.5) * 0.005;
  currentCoords.lat = parseFloat(currentCoords.lat.toFixed(6));
  currentCoords.lng = parseFloat(currentCoords.lng.toFixed(6));
  updateGpsDisplay();
  RescueApi.updateDriverLocation(currentDriverId, currentCoords.lat, currentCoords.lng);
  showDriverNotification('GPS Pozíció Frissítve', `Új pozíció: ${currentCoords.lat}, ${currentCoords.lng} (Beküldve a diszpécsernek)`, 'primary');
}

// 4. Szinkronizáció a C# backend és diszpécser pulttal
async function syncDriverData() {
  try {
    const activeOrder = await RescueApi.getActiveRequestForDriver(currentDriverId);

    // ESEMÉNY 1: Új mentés érkezett a sofőrnek!
    if (activeOrder && (!lastKnownOrderId || lastKnownOrderId !== activeOrder.id)) {
      lastKnownOrderId = activeOrder.id;
      currentActiveOrder = activeOrder;
      playAudioTone('new_order');
      showDriverNotification(
        activeOrder.isUrgent ? '🚨 SÜRGŐS MENTÉS ÉRKEZETT!' : '🔔 ÚJ MENTÉSI MEGBÍZÁS!',
        `${activeOrder.clientName} (${activeOrder.vehiclePlate}) - ${activeOrder.pickupAddress}`,
        activeOrder.isUrgent ? 'danger' : 'warning'
      );
    }

    // ESEMÉNY 2: A korábbi megbízást visszavonta vagy törölte a diszpécser!
    if (!activeOrder && lastKnownOrderId && !isCompletingOrder) {
      playAudioTone('cancelled');
      showDriverNotification(
        '⚠️ MEGBÍZÁS TÖRÖLVE / VISSZAVONVA',
        `A(z) ${lastKnownOrderId} azonosítójú mentést a diszpécserközpont visszavonta vagy lemondták. Visszatértél készenlétbe.`,
        'danger'
      );
      lastKnownOrderId = null;
      currentActiveOrder = null;
    }

    currentActiveOrder = activeOrder;
    renderDriverView();
  } catch (err) {
    console.warn('Szinkronizációs hiba a sofőr oldalon:', err);
  }
}

// Nézet kirajzolása az aktuális állapot alapján
function renderDriverView() {
  const idleContainer = document.getElementById('idleStateContainer');
  const activeContainer = document.getElementById('activeOrderContainer');

  if (!currentActiveOrder) {
    // Készenléti állapot
    idleContainer.classList.remove('d-none');
    activeContainer.classList.add('d-none');
    return;
  }

  // Van aktív mentés: részletek kitöltése
  idleContainer.classList.add('d-none');
  activeContainer.classList.remove('d-none');

  const req = currentActiveOrder;
  const cardEl = document.getElementById('activeOrderCard');
  if (cardEl) {
    if (req.isUrgent) {
      cardEl.classList.add('urgent');
      document.getElementById('orderUrgentBadge').classList.remove('d-none');
    } else {
      cardEl.classList.remove('urgent');
      document.getElementById('orderUrgentBadge').classList.add('d-none');
    }
  }

  document.getElementById('orderIdBadge').textContent = req.id;
  document.getElementById('orderProblemTitle').textContent = req.problemDescription || req.problemType;
  document.getElementById('orderClientName').textContent = req.clientName;
  document.getElementById('orderVehiclePlate').textContent = `${req.vehiclePlate} • ${req.vehicleType}`;
  document.getElementById('orderCallBtn').href = `tel:${req.clientPhone}`;
  document.getElementById('orderProblemDesc').textContent = req.problemDescription ? `„${req.problemDescription}”` : 'Nincs egyéb leírás.';
  document.getElementById('orderPickupAddress').textContent = req.pickupAddress;
  document.getElementById('orderDropoffAddress').textContent = req.dropoffAddress || 'Kijelölt műhely / bázis';
  document.getElementById('orderKmText').textContent = `${req.estimatedDistanceKm || 15} km`;
  document.getElementById('orderCostText').textContent = `${(req.estimatedCost || 25000).toLocaleString('hu-HU')} Ft`;
  document.getElementById('orderCreatedTime').textContent = new Date(req.createdAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });

  // Google Maps navigációs gomb
  const navBtn = document.getElementById('orderNavBtn');
  if (navBtn) {
    navBtn.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(req.pickupAddress)}`;
  }

  // Státusz címke
  const statusLabels = {
    Assigned: 'Kijelölve (Várakozik)',
    OnWay: 'Úton a helyszínre',
    OnSite: 'Helyszínen',
    Towing: 'Szállítás alatt',
    Completed: 'Befejezve'
  };
  document.getElementById('orderStatusBadge').textContent = statusLabels[req.status] || req.status;

  // Hatalmas állapotléptető gombok megjelenítése a folyamat szerint
  const btnOnWay = document.getElementById('btnActionOnWay');
  const btnOnSite = document.getElementById('btnActionOnSite');
  const btnTowing = document.getElementById('btnActionTowing');
  const btnCompleted = document.getElementById('btnActionCompleted');

  // Először elrejtjük az összeset
  [btnOnWay, btnOnSite, btnTowing, btnCompleted].forEach(b => b.classList.add('d-none'));

  if (req.status === 'Assigned') {
    btnOnWay.classList.remove('d-none');
  } else if (req.status === 'OnWay') {
    btnOnSite.classList.remove('d-none');
  } else if (req.status === 'OnSite') {
    btnTowing.classList.remove('d-none');
  } else if (req.status === 'Towing') {
    btnCompleted.classList.remove('d-none');
  }
}

// 5. Sofőri állapotléptetés (Egykattintásos szinkronizáció)
async function updateOrderStatus(newStatus, note) {
  if (!currentActiveOrder) return;
  const requestId = currentActiveOrder.id;

  if (newStatus === 'Completed') {
    if (!confirm('Biztosan befejezted a mentést és átadtad a gépjárművet?')) {
      return;
    }
    isCompletingOrder = true;
  }

  // Állapot frissítése a backend API felé
  await RescueApi.updateStatus(requestId, newStatus, note);

  if (newStatus === 'Completed') {
    playAudioTone('completed');
    showDriverNotification('✅ SIKERES MENTÉS!', `A(z) ${requestId} megbízás sikeresen lezárva. Készenléti állapotba léptél.`, 'success');
    lastKnownOrderId = null;
    currentActiveOrder = null;
    setTimeout(() => { isCompletingOrder = false; }, 2000);
  } else {
    showDriverNotification('Állapot frissítve', `Új státusz beküldve a diszpécsernek: ${newStatus}`, 'primary');
  }

  await syncDriverData();
}

// Kijelentkezés
function driverLogout() {
  localStorage.removeItem('rescue_auth_user');
  window.location.href = 'login.html';
}
