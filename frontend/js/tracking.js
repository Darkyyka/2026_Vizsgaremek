/**
 * Ügyféli nyomkövető oldal logikája (tracking.js)
 * Megjeleníti a mentés aktuális fázisát, az idővonalat, a sofőr adatait és a helyszínt.
 */

const STATUS_PROGRESSION = ['Pending', 'Assigned', 'OnWay', 'OnSite', 'Towing', 'Completed'];

const STATUS_TEXTS = {
  Pending: { label: 'Bejelentve', class: 'status-pending', icon: 'bi-hourglass-split' },
  Assigned: { label: 'Sofőr kijelölve', class: 'status-assigned', icon: 'bi-person-check' },
  OnWay: { label: 'Mentőautó úton', class: 'status-on-way', icon: 'bi-truck' },
  OnSite: { label: 'Helyszínen', class: 'status-on-site', icon: 'bi-geo-alt-fill' },
  Towing: { label: 'Szállítás alatt', class: 'status-towing', icon: 'bi-arrow-repeat' },
  Completed: { label: 'Sikeresen befejezve', class: 'status-completed', icon: 'bi-check-circle-fill' },
  Cancelled: { label: 'Lemondva', class: 'status-cancelled', icon: 'bi-x-circle' }
};

let trackingMap = null;
let trackingMarker = null;
let driverTruckMarker = null;
let currentTrackedCode = null;
let lastStateHash = '';
let etaMinutes = 18;

document.addEventListener('DOMContentLoaded', () => {
  // Lekérjük a query paramétert (pl. ?code=REC-8241)
  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get('code');

  const searchForm = document.getElementById('trackingSearchForm');
  if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const inputCode = document.getElementById('rescueCodeInput').value.trim();
      if (inputCode) {
        window.location.search = `?code=${encodeURIComponent(inputCode)}`;
      }
    });
  }

  if (code) {
    currentTrackedCode = code;
    document.getElementById('rescueCodeInput').value = code;
    loadTrackingDetails(code, false);

    // Valós idejű szinkronizáció fülek között (Azonnali eseményvezérlés)
    window.addEventListener('storage', (e) => {
      if (e.key === 'rescue_system_requests' || !e.key) {
        loadTrackingDetails(currentTrackedCode, true);
      }
    });

    // 2.5 másodpercenkénti automatikus lekérdezés (Auto-polling)
    setInterval(() => {
      loadTrackingDetails(currentTrackedCode, true);
    }, 2500);
  } else {
    document.getElementById('emptyState').classList.remove('d-none');
    document.getElementById('trackingContent').classList.add('d-none');
    
    // Ha van a böngészőben tárolt aktív kód, automatikusan kitöltjük és felajánljuk
    const savedCode = localStorage.getItem('flashrescue_active_code');
    if (savedCode) {
      const input = document.getElementById('rescueCodeInput');
      if (input && !input.value) {
        input.value = savedCode;
      }
      const emptyAlert = document.getElementById('emptyState');
      if (emptyAlert && !document.getElementById('quickResumeBtn')) {
        const resumeDiv = document.createElement('div');
        resumeDiv.id = 'quickResumeBtn';
        resumeDiv.className = 'mt-3';
        resumeDiv.innerHTML = `
          <a href="tracking.html?code=${savedCode}" class="btn btn-warning fw-bold px-4 py-2 shadow-sm text-dark">
            <i class="bi bi-arrow-clockwise me-1"></i> Folyamatban lévő mentése: <strong>${savedCode}</strong> megnyitása &rarr;
          </a>
        `;
        emptyAlert.appendChild(resumeDiv);
      }
    }
  }
});

async function loadTrackingDetails(code, isAutoUpdate = false) {
  const req = await RescueApi.getRequestById(code);
  
  if (!req) {
    if (!isAutoUpdate) {
      document.getElementById('emptyState').classList.add('d-none');
      document.getElementById('notFoundState').classList.remove('d-none');
      document.getElementById('trackingContent').classList.add('d-none');
      document.getElementById('searchedCodeDisplay').textContent = code;
    }
    return;
  }

  // Észleljük a változást (státusz, sofőr, naplóváltozás)
  const stateHash = `${req.status}_${req.driverId}_${req.truckId}_${req.statusLogs ? req.statusLogs.length : 0}`;
  if (isAutoUpdate && lastStateHash && lastStateHash !== stateHash) {
    showLiveUpdateToast(req);
  }
  lastStateHash = stateHash;

  document.getElementById('emptyState').classList.add('d-none');
  document.getElementById('notFoundState').classList.add('d-none');
  document.getElementById('trackingContent').classList.remove('d-none');

  // Adatok kitöltése
  document.getElementById('displayCode').textContent = req.id;
  document.getElementById('displayCreatedAt').textContent = new Date(req.createdAt).toLocaleString('hu-HU');
  document.getElementById('displayVehicle').textContent = `${req.vehicleType} (${req.vehiclePlate})`;
  document.getElementById('displayPickup').textContent = req.pickupAddress;
  document.getElementById('displayDropoff').textContent = req.dropoffAddress || 'Legközelebbi kijelölt szerviz';
  document.getElementById('displayCost').textContent = `${(req.estimatedCost || 0).toLocaleString('hu-HU')} Ft`;
  document.getElementById('displayProblem').textContent = req.problemDescription || 'Autómentés';

  // Státusz jelvény
  const statusInfo = STATUS_TEXTS[req.status] || { label: req.status, class: 'bg-secondary text-white', icon: 'bi-info-circle' };
  const badgeContainer = document.getElementById('displayStatusBadge');
  badgeContainer.className = `status-badge ${statusInfo.class} fs-6`;
  badgeContainer.innerHTML = `<i class="bi ${statusInfo.icon}"></i> ${statusInfo.label}`;

  // Sofőr és jármű adatok betöltése
  renderAssignedDriver(req);

  // Sofőr lokátor és várható érkezés (ETA)
  renderDriverLocator(req);

  // Ügyfél értékelés kezelése
  handleReviewModule(req);

  // Idővonal generálása
  renderTimeline(req);

  // Térkép betöltése
  initTrackingMap(req.pickupLat, req.pickupLng, req.pickupAddress);
}

// Sofőr élő lokátor és ETA sáv megjelenítése
function renderDriverLocator(req) {
  const etaBanner = document.getElementById('driverEtaBanner');
  if (!etaBanner) return;

  if (req.status === 'OnWay') {
    etaBanner.className = 'alert alert-warning border border-warning shadow-sm d-block mb-3 p-3';
    etaBanner.innerHTML = `
      <div class="d-flex align-items-center justify-content-between mb-1">
        <strong class="text-dark"><i class="bi bi-truck text-dark fs-5"></i> Mentőautó úton van Ön felé!</strong>
        <span class="badge bg-dark fs-6" id="etaCountdownBadge">~${etaMinutes} perc</span>
      </div>
      <small class="text-muted d-block">A mentőegység elindult a bázisról, a térképen követheti a közeledését.</small>
    `;

    // Sofőr pozíciójának megjelenítése a térképen a felvételi ponttól kissé távolabb
    if (trackingMap && req.pickupLat && req.pickupLng) {
      const driverLat = req.pickupLat - 0.015;
      const driverLng = req.pickupLng - 0.018;

      const truckIcon = L.divIcon({
        className: 'custom-truck-icon',
        html: '<div style="background-color: #f59e0b; color: #000; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 2px solid #000; box-shadow: 0 4px 6px rgba(0,0,0,0.3); font-size: 1.1rem;"><i class="bi bi-truck"></i></div>',
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });

      if (!driverTruckMarker) {
        driverTruckMarker = L.marker([driverLat, driverLng], { icon: truckIcon }).addTo(trackingMap);
        driverTruckMarker.bindPopup('<b>Mentőautó helyzete</b><br>Úton a helyszínre').openPopup();
      } else {
        driverTruckMarker.setLatLng([driverLat, driverLng]);
      }
    }
  } else if (req.status === 'OnSite') {
    etaBanner.className = 'alert alert-info border border-info shadow-sm d-block mb-3 p-3';
    etaBanner.innerHTML = `
      <div class="d-flex align-items-center justify-content-between">
        <strong class="text-primary"><i class="bi bi-geo-alt-fill fs-5"></i> A mentőautó megérkezett a helyszínre!</strong>
        <span class="badge bg-primary text-white">Helyszínen</span>
      </div>
      <small class="text-muted d-block">A sofőr megkezdte a műszaki mentést és a jármű felvételét.</small>
    `;
    if (driverTruckMarker && req.pickupLat && req.pickupLng) {
      driverTruckMarker.setLatLng([req.pickupLat, req.pickupLng]);
      driverTruckMarker.bindPopup('<b>Mentőautó</b><br>Megérkezett a helyszínre');
    }
  } else if (req.status === 'Towing') {
    etaBanner.className = 'alert alert-secondary border shadow-sm d-block mb-3 p-3';
    etaBanner.innerHTML = `
      <div class="d-flex align-items-center justify-content-between">
        <strong><i class="bi bi-arrow-repeat fs-5 text-warning"></i> Szállítás folyamatban</strong>
        <span class="badge bg-secondary">Úton a leadási címre</span>
      </div>
      <small class="text-muted d-block">A jármű rögzítve, a mentőautó a célállomás felé tart.</small>
    `;
  } else {
    etaBanner.className = 'd-none';
    if (driverTruckMarker && trackingMap) {
      trackingMap.removeLayer(driverTruckMarker);
      driverTruckMarker = null;
    }
  }
}

async function renderAssignedDriver(req) {
  const driverCard = document.getElementById('driverCardContainer');
  if (req.driverId) {
    const drivers = await RescueApi.getDrivers();
    const trucks = await RescueApi.getTrucks();
    const driver = drivers.find(d => d.id === req.driverId);
    const truck = trucks.find(t => t.id === req.truckId);

    driverCard.innerHTML = `
      <div class="d-flex align-items-center gap-3">
        <div class="bg-primary text-white p-3 rounded-circle fs-3">
          <i class="bi bi-person-badge"></i>
        </div>
        <div>
          <h5 class="fw-bold mb-1">${driver ? driver.name : 'Kijelölt sofőr'}</h5>
          <p class="text-muted small mb-1"><i class="bi bi-telephone"></i> ${driver ? driver.phone : '-'}</p>
          <span class="badge bg-dark">${truck ? truck.model : 'Autómentő'} (${truck ? truck.plateNumber : '-'})</span>
        </div>
      </div>
    `;
  } else {
    driverCard.innerHTML = `
      <div class="text-center py-3 text-muted">
        <i class="bi bi-hourglass fs-2 text-warning d-block mb-2"></i>
        <h6 class="fw-bold">A diszpécser hamarosan kijelöli a legközelebbi sofőrt</h6>
        <small>Amint elindul a mentőautó, itt látni fogja a sofőr nevét és elérhetőségét.</small>
      </div>
    `;
  }
}

// Felugró értesítés és hangjelzés lejátszása élő frissítéskor
function showLiveUpdateToast(req) {
  const toastEl = document.getElementById('liveUpdateToast');
  if (!toastEl) return;

  const statusLabel = STATUS_TEXTS[req.status]?.label || req.status;
  document.getElementById('toastTitle').textContent = `Státusz frissült: ${statusLabel}`;
  document.getElementById('toastMessage').textContent = 'A diszpécser frissítette a mentési adatokat.';

  const toast = new bootstrap.Toast(toastEl, { delay: 4500 });
  toast.show();

  // Kellemes értesítési hang megszólaltatása Web Audio API-val
  playNotificationSound('chime');

  // Böngészős push értesítés ha engedélyezve van
  if (window.Notification && Notification.permission === 'granted') {
    try {
      new Notification(`FlashRescue Mentés: ${statusLabel}`, {
        body: `A mentőautó állapota megváltozott: ${statusLabel}`
      });
    } catch (e) {}
  }
}

// Beépített szintetizált értesítési hangok (külön fájlok és 404 veszélye nélkül)
function playNotificationSound(type = 'chime') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    if (type === 'alert') {
      // Figyelemfelkeltő diszpécseri dupla sípolás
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
    } else {
      // Tiszta, barátságos ügyféli csengettyű (F5 -> C6)
      const now = ctx.currentTime;
      [698.46, 1046.50].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.3, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.38);
      });
    }
  } catch (err) {
    console.warn('Nem sikerült lejátszani az értesítési hangot:', err);
  }
}

function renderTimeline(req) {
  const container = document.getElementById('timelineContainer');
  container.innerHTML = '';

  const currentIndex = STATUS_PROGRESSION.indexOf(req.status);

  STATUS_PROGRESSION.forEach((step, idx) => {
    const isCompleted = idx < currentIndex || req.status === 'Completed';
    const isActive = idx === currentIndex && req.status !== 'Completed';
    const textInfo = STATUS_TEXTS[step];

    // Megkeressük a naplóbejegyzést ha van
    const log = req.statusLogs ? req.statusLogs.find(l => l.status === step) : null;
    const timeStr = log ? new Date(log.timestamp).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }) : '';
    const noteStr = log ? log.note : '';

    const item = document.createElement('div');
    item.className = `timeline-item ${isCompleted ? 'completed' : ''} ${isActive ? 'active' : ''}`;
    
    item.innerHTML = `
      <div class="timeline-marker">
        ${isCompleted ? '<i class="bi bi-check-lg"></i>' : (idx + 1)}
      </div>
      <div class="timeline-content">
        <div class="d-flex justify-content-between">
          <h6 class="fw-bold mb-1 ${isActive ? 'text-primary' : ''}">${textInfo.label}</h6>
          ${timeStr ? `<small class="text-muted">${timeStr}</small>` : ''}
        </div>
        <p class="text-muted small mb-0">${noteStr || (isActive ? 'Folyamatban...' : (isCompleted ? 'Kész' : 'Várakozik'))}</p>
      </div>
    `;

    container.appendChild(item);
  });
}

// Értékelési modul kezelése
let selectedStarRating = 5;

function handleReviewModule(req) {
  const container = document.getElementById('reviewCardContainer');
  if (!container) return;

  if (req.status === 'Completed') {
    container.classList.remove('d-none');

    const formArea = document.getElementById('reviewFormArea');
    const doneArea = document.getElementById('reviewDoneArea');
    const displayArea = document.getElementById('submittedReviewDisplay');

    if (req.review) {
      formArea.classList.add('d-none');
      doneArea.classList.remove('d-none');
      displayArea.innerHTML = `
        <div>Értékelés: ${'⭐'.repeat(req.review.rating)} (${req.review.rating}/5)</div>
        <small class="text-muted fst-italic">"${req.review.comment || 'Nincs szöveges megjegyzés'}"</small>
      `;
    } else {
      formArea.classList.remove('d-none');
      doneArea.classList.add('d-none');

      // Csillagok interakciója
      const stars = document.querySelectorAll('.star-item');
      stars.forEach(s => {
        s.style.cursor = 'pointer';
        s.addEventListener('click', () => {
          selectedStarRating = parseInt(s.dataset.val);
          updateStarUI(stars, selectedStarRating);
        });
      });

      const submitBtn = document.getElementById('submitReviewBtn');
      submitBtn.onclick = async () => {
        const comment = document.getElementById('reviewCommentInput').value;
        submitBtn.disabled = true;
        await RescueApi.submitReview(req.id, selectedStarRating, comment);
        
        formArea.classList.add('d-none');
        doneArea.classList.remove('d-none');
        displayArea.innerHTML = `
          <div>Értékelés: ${'⭐'.repeat(selectedStarRating)} (${selectedStarRating}/5)</div>
          <small class="text-muted fst-italic">"${comment || 'Nincs szöveges megjegyzés'}"</small>
        `;
      };
    }
  } else {
    container.classList.add('d-none');
  }
}

function updateStarUI(stars, val) {
  stars.forEach(s => {
    const starVal = parseInt(s.dataset.val);
    if (starVal <= val) {
      s.className = 'bi bi-star-fill star-item text-warning';
    } else {
      s.className = 'bi bi-star star-item text-secondary';
    }
  });
}

function initTrackingMap(lat, lng, address) {
  const targetLat = lat || 47.4979;
  const targetLng = lng || 19.0543;

  if (!trackingMap) {
    trackingMap = L.map('tracking-map').setView([targetLat, targetLng], 14);
    // Esri World Street Map: megbízható, nem kér API kulcsot
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri',
      maxZoom: 18
    }).addTo(trackingMap);

    trackingMarker = L.marker([targetLat, targetLng]).addTo(trackingMap);
    trackingMarker.bindPopup(`<b>Mentés helyszíne</b><br>${address}`).openPopup();
  } else {
    trackingMap.setView([targetLat, targetLng], 14);
    trackingMarker.setLatLng([targetLat, targetLng]);
    trackingMarker.bindPopup(`<b>Mentés helyszíne</b><br>${address}`).openPopup();
  }
}
