/**
 * Ügyféloldali mentéskérő és hibafa varázsló (wizard.js)
 * Pontos címfeloldás (Geocoding / Reverse Geocoding),
 * térképes útvonal és valós közúti távolság alapján kalkulált díj.
 */

let currentStep = 1;
let mapInstance = null;
let pickupMarker = null;
let dropoffMarker = null;
let routeLine = null;

// Az űrlap aktuális adatai
const formData = {
  vehicleType: 'Személyautó',
  vehiclePlate: '',
  problemType: 'FLATBED_TOW',
  problemDesc: '',
  pickupAddress: '1051 Budapest, Deák Ferenc tér',
  pickupLat: 47.4979,
  pickupLng: 19.0543,
  dropoffAddress: '',
  dropoffLat: null,
  dropoffLng: null,
  estimatedKm: 15,
  clientName: '',
  clientPhone: '',
  clientEmail: ''
};

// Árlista konstansok a dinamikus kalkulációhoz
const PRICING = {
  FLATBED_TOW: { base: 22000, perKm: 450, label: "Normál szállítás (Platós tréler)" },
  WINCH_RESCUE: { base: 32000, perKm: 480, label: "Csörlős mentés / Árokból mentés" },
  CRANE_RESCUE: { base: 45000, perKm: 550, label: "Darus mentés (Súlyos futóműkár)" },
  ON_SITE_BATTERY: { base: 15000, perKm: 350, label: "Helyszíni indítás / Bikázás" },
  ON_SITE_TIRE: { base: 16000, perKm: 350, label: "Helyszíni kerékcsere" }
};

document.addEventListener('DOMContentLoaded', () => {
  initEventListeners();
  initMap();
  updateCalculationSummary();
  checkActiveRescuePersistence();
});

function initEventListeners() {
  // Járműtípus választás
  document.querySelectorAll('.vehicle-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.vehicle-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      formData.vehicleType = card.dataset.value;
      updateCalculationSummary();
    });
  });

  // Hiba jellege / hibafa opciók
  document.querySelectorAll('.problem-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.problem-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      formData.problemType = card.dataset.value;
      updateCalculationSummary();
    });
  });

  // GPS pozíció bemérése gomb
  const locateBtn = document.getElementById('locateMeBtn');
  if (locateBtn) {
    locateBtn.addEventListener('click', locateUser);
  }

  // Felvételi cím kézi keresése a térképen
  const searchPickupBtn = document.getElementById('searchPickupBtn');
  const pickupInput = document.getElementById('pickupAddress');
  if (searchPickupBtn && pickupInput) {
    searchPickupBtn.addEventListener('click', () => handlePickupAddressSearch(pickupInput.value));
    pickupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePickupAddressSearch(pickupInput.value);
      }
    });
  }

  // Célállomás címének megadása és távolság kalkulálása
  const calcDistanceBtn = document.getElementById('calcDistanceBtn');
  const dropoffInput = document.getElementById('dropoffAddress');
  if (calcDistanceBtn && dropoffInput) {
    calcDistanceBtn.addEventListener('click', () => handleDropoffAddressSearch(dropoffInput.value));
    dropoffInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleDropoffAddressSearch(dropoffInput.value);
      }
    });
    dropoffInput.addEventListener('change', () => {
      if (dropoffInput.value.trim()) {
        handleDropoffAddressSearch(dropoffInput.value);
      }
    });
  }

  // Űrlap beküldése
  const submitBtn = document.getElementById('submitRescueBtn');
  if (submitBtn) {
    submitBtn.addEventListener('click', handleFormSubmit);
  }
}

// Lépések közötti navigáció
function goToStep(step) {
  if (step < 1 || step > 4) return;

  // Validáció a 2. lépés elhagyásakor (Helyszínek)
  if (currentStep === 2 && step > 2) {
    const pickupVal = document.getElementById('pickupAddress').value.trim();
    const dropoffVal = document.getElementById('dropoffAddress').value.trim();
    if (!pickupVal) {
      alert('Kérjük, adja meg a lerobbanás pontos helyszínét a térképen vagy a mezőben!');
      return;
    }
    if (!dropoffVal) {
      alert('Kérjük, adja meg a szállítási célállomást (hova vigyük az autót)!');
      document.getElementById('dropoffAddress').focus();
      return;
    }
    formData.pickupAddress = pickupVal;
    formData.dropoffAddress = dropoffVal;
  }

  // Validáció a 3. lépés elhagyásakor (Kapcsolattartási adatok)
  if (currentStep === 3 && step > 3) {
    const name = document.getElementById('clientName').value.trim();
    const phone = document.getElementById('clientPhone').value.trim();
    const plate = document.getElementById('vehiclePlate').value.trim();
    if (!name || !phone || !plate) {
      alert('Kérjük, töltse ki a nevet, telefonszámot és a jármű rendszámát!');
      return;
    }
    formData.clientName = name;
    formData.clientPhone = phone;
    formData.vehiclePlate = plate;
  }

  document.querySelectorAll('.wizard-step-content').forEach(el => el.classList.add('d-none'));
  document.getElementById(`step-content-${step}`).classList.remove('d-none');

  // Indikátor pöttyök frissítése
  for (let i = 1; i <= 4; i++) {
    const indicator = document.getElementById(`step-ind-${i}`);
    if (i < step) {
      indicator.className = 'wizard-step completed';
      indicator.innerHTML = '<i class="bi bi-check-lg"></i>';
    } else if (i === step) {
      indicator.className = 'wizard-step active';
      indicator.textContent = i;
    } else {
      indicator.className = 'wizard-step';
      indicator.textContent = i;
    }
  }

  currentStep = step;

  // Ha a 2. lépésre lépünk (térkép), újraigazítjuk
  if (step === 2 && mapInstance) {
    setTimeout(() => {
      mapInstance.invalidateSize();
    }, 200);
  }

  if (step === 4) {
    renderFinalConfirmation();
  }
}

// Leaflet térkép inicializálása
function initMap() {
  const mapElement = document.getElementById('map');
  if (!mapElement) return;

  mapInstance = L.map('map').setView([formData.pickupLat, formData.pickupLng], 13);

  // Esri World Street Map (ingyenes, megbízható)
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18
  }).addTo(mapInstance);

  // Felvételi pont jelölője
  pickupMarker = L.marker([formData.pickupLat, formData.pickupLng], { draggable: true }).addTo(mapInstance);
  pickupMarker.bindPopup('<b>A lerobbant jármű helye</b><br>Húzza a jelölőt a pontos helyre!').openPopup();

  // Jelölő húzása után azonnali címlekérés (Reverse Geocoding)
  pickupMarker.on('dragend', function (e) {
    const coord = e.target.getLatLng();
    updatePickupCoordinates(coord.lat, coord.lng, true);
  });

  // Térképre kattintáskor a jelölő odaugrik és lekéri a címet
  mapInstance.on('click', function (e) {
    pickupMarker.setLatLng(e.latlng);
    updatePickupCoordinates(e.latlng.lat, e.latlng.lng, true);
  });
}

// Pozíció frissítése és inverz címfeloldás (Reverse Geocoding)
async function updatePickupCoordinates(lat, lng, doReverseGeocode = true) {
  formData.pickupLat = parseFloat(lat.toFixed(6));
  formData.pickupLng = parseFloat(lng.toFixed(6));
  
  const coordDisplay = document.getElementById('coordDisplay');
  if (coordDisplay) {
    coordDisplay.textContent = `${formData.pickupLat}, ${formData.pickupLng}`;
  }

  if (doReverseGeocode) {
    const statusText = document.getElementById('pickupStatusText');
    if (statusText) statusText.innerHTML = '<span class="spinner-border spinner-border-sm text-primary"></span> Pontos cím beolvasása a térképről...';

    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=hu`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.display_name) {
          // Tisztított, szép cím formázása
          const addr = data.address || {};
          const city = addr.city || addr.town || addr.village || addr.municipality || 'Budapest';
          const road = addr.road || addr.pedestrian || addr.street || '';
          const houseNo = addr.house_number ? ` ${addr.house_number}.` : '';
          const postcode = addr.postcode ? `${addr.postcode} ` : '';
          
          let cleanAddress = `${postcode}${city}, ${road}${houseNo}`.trim();
          if (!road) {
            cleanAddress = data.display_name.split(',').slice(0, 3).join(', ');
          }

          document.getElementById('pickupAddress').value = cleanAddress;
          formData.pickupAddress = cleanAddress;
          pickupMarker.bindPopup(`<b>Lerobbanás helyszíne:</b><br>${cleanAddress}`).openPopup();
          
          if (statusText) statusText.innerHTML = '<i class="bi bi-check-circle-fill text-success"></i> Cím sikeresen azonosítva!';

          // Automatikus autópálya / veszélyes szakasz észlelés a címből
          if (checkLocationUrgency(cleanAddress)) {
            updateUrgencyUI(true);
          }
        }
      }
    } catch (e) {
      console.warn('Geocoding hiba:', e);
      if (statusText) statusText.textContent = 'Kattintson a térképre vagy írja be a címet!';
    }
  }

  // Ha a célállomás már be van állítva, újraszámoljuk a távolságot
  if (formData.dropoffLat && formData.dropoffLng) {
    recalculateDistanceAndRoute();
  }
}

// Kézzel beírt felvételi cím kikeresése a térképen
async function handlePickupAddressSearch(addressText) {
  if (!addressText.trim()) return;
  const statusText = document.getElementById('pickupStatusText');
  statusText.innerHTML = '<span class="spinner-border spinner-border-sm text-primary"></span> Cím keresése...';

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(addressText)}&format=json&limit=1&accept-language=hu`);
    const results = await res.json();
    if (results && results.length > 0) {
      const lat = parseFloat(results[0].lat);
      const lng = parseFloat(results[0].lon);
      mapInstance.setView([lat, lng], 15);
      pickupMarker.setLatLng([lat, lng]);
      updatePickupCoordinates(lat, lng, false);
      formData.pickupAddress = addressText;
      statusText.innerHTML = '<i class="bi bi-check-circle-fill text-success"></i> Cím megtalálva a térképen!';

      // Automatikus autópálya / veszélyes szakasz észlelés kézi beírásnál is
      if (checkLocationUrgency(addressText)) {
        updateUrgencyUI(true);
      }
    } else {
      statusText.innerHTML = '<i class="bi bi-exclamation-circle text-warning"></i> Nem található pontos koordináta ehhez a címhez.';
    }
  } catch (err) {
    statusText.textContent = 'Keresési hiba, kérjük kattintson a térképre!';
  }
}

// Célállomás (leadási cím) feloldása és közúti távolság számítása
async function handleDropoffAddressSearch(addressText) {
  if (!addressText.trim()) return;
  const statusText = document.getElementById('dropoffStatusText');
  statusText.innerHTML = '<span class="spinner-border spinner-border-sm text-primary"></span> Cím azonosítása és útvonal számítása...';

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(addressText)}&format=json&limit=1&accept-language=hu`);
    const results = await res.json();
    
    if (results && results.length > 0) {
      formData.dropoffLat = parseFloat(results[0].lat);
      formData.dropoffLng = parseFloat(results[0].lon);
      formData.dropoffAddress = addressText;

      // Zöld célpont jelölő elhelyezése a térképen
      if (!dropoffMarker) {
        dropoffMarker = L.marker([formData.dropoffLat, formData.dropoffLng]).addTo(mapInstance);
      } else {
        dropoffMarker.setLatLng([formData.dropoffLat, formData.dropoffLng]);
      }
      dropoffMarker.bindPopup(`<b>Célállomás:</b><br>${addressText}`).openPopup();

      // Távolság és útvonalvonal újraszámítása
      recalculateDistanceAndRoute();

      statusText.innerHTML = `<i class="bi bi-check-circle-fill text-success"></i> Távolság sikeresen kiszámítva: <strong>${formData.estimatedKm} km</strong>`;
    } else {
      statusText.innerHTML = '<i class="bi bi-exclamation-circle text-warning"></i> A megadott célcímet nem sikerült beazonosítani, kérjük adja meg részletesebben (város, utca)!';
    }
  } catch (err) {
    statusText.textContent = 'Hiba a cím keresése közben.';
  }
}

// Automatikus autópálya és veszélyes útszakasz észlelés (kiemelten Zala megye és országos utak)
function checkLocationUrgency(address) {
  if (!address) return false;
  const text = address.toLowerCase();
  const highwayPatterns = [
    /\bm0\b/, /\bm1\b/, /\bm2\b/, /\bm3\b/, /\bm4\b/, /\bm5\b/, /\bm6\b/, /\bm7\b/,
    /\bm8\b/, /\bm15\b/, /\bm19\b/, /\bm25\b/, /\bm30\b/, /\bm31\b/, /\bm35\b/,
    /\bm43\b/, /\bm44\b/, /\bm60\b/, /\bm70\b/, /\bm76\b/, /\bm85\b/, /\bm86\b/,
    /76-os/, /74-es/, /75-ös/, /71-es/, /84-es/,
    /autópálya/, /autóút/, /gyorsforgalmi/, /alagút/, /felüljáró/, /híd/, /belső sáv/
  ];
  return highwayPatterns.some(pattern => pattern.test(text));
}

function updateUrgencyUI(isUrgent) {
  formData.isUrgent = isUrgent;
  const banner = document.getElementById('clientUrgentBanner');
  if (!banner) return;

  if (isUrgent) {
    banner.classList.remove('d-none');
  } else {
    banner.classList.add('d-none');
  }
}

// Haversine képlet + valós közúti korrekciós szorzó (1.28)
function calculateRoadDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Föld sugara km-ben
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;

  // A közúti távolság átlagosan 28%-kal hosszabb a légvonalnál Magyarországon
  const roadKm = Math.round(straightKm * 1.28);
  return Math.max(3, roadKm); // Minimum 3 km alapértelmezett táv
}

// Valós közúti útvonaltervezés és távolságszámítás (OSRM Driving Router)
async function recalculateDistanceAndRoute() {
  if (!formData.dropoffLat || !formData.dropoffLng || !formData.pickupLat || !formData.pickupLng) return;

  const statusText = document.getElementById('dropoffStatusText');
  if (statusText) {
    statusText.innerHTML = '<span class="spinner-border spinner-border-sm text-primary"></span> Valós közúti útvonal és távolság tervezése...';
  }

  try {
    // OSRM közúti útvonaltervező: a valódi utakon (autópálya, főút) vezet körbe
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${formData.pickupLng},${formData.pickupLat};${formData.dropoffLng},${formData.dropoffLat}?overview=full&geometries=geojson`;
    const res = await fetch(osrmUrl);
    
    if (res.ok) {
      const data = await res.json();
      if (data && data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        // Pontos közúti távolság km-ben kerekítve (nem légvonalban!)
        const roadKm = Math.max(3, Math.round(route.distance / 1000));
        formData.estimatedKm = roadKm;

        // Kijelzők frissítése
        const kmDisplay = document.getElementById('kmValueDisplay');
        if (kmDisplay) kmDisplay.textContent = `${roadKm} km`;
        const kmHidden = document.getElementById('estimatedKm');
        if (kmHidden) kmHidden.value = roadKm;

        // Valós közúti útvonal kirajzolása a térképen (követi az utakat és kikerüli a tavakat/akadályokat)
        const routeCoordinates = route.geometry.coordinates.map(coord => [coord[1], coord[0]]);

        if (routeLine) {
          mapInstance.removeLayer(routeLine);
        }
        routeLine = L.polyline(routeCoordinates, {
          color: '#0f2b48',
          weight: 5,
          opacity: 0.85,
          lineJoin: 'round'
        }).addTo(mapInstance);

        // Térkép igazítása az útvonalhoz
        mapInstance.fitBounds(routeLine.getBounds(), { padding: [40, 40] });

        if (statusText) {
          statusText.innerHTML = `<i class="bi bi-check-circle-fill text-success"></i> Valós közúti távolság kiszámítva: <strong>${roadKm} km</strong>`;
        }

        updateCalculationSummary();
        return;
      }
    }
  } catch (err) {
    console.warn('OSRM router hiba, fallback a becsült távolságra:', err);
  }

  // Fallback ha a routing szerver nem elérhető
  const km = calculateRoadDistance(formData.pickupLat, formData.pickupLng, formData.dropoffLat, formData.dropoffLng);
  formData.estimatedKm = km;

  const kmDisplay = document.getElementById('kmValueDisplay');
  if (kmDisplay) kmDisplay.textContent = `${km} km`;
  const kmHidden = document.getElementById('estimatedKm');
  if (kmHidden) kmHidden.value = km;

  const points = [
    [formData.pickupLat, formData.pickupLng],
    [formData.dropoffLat, formData.dropoffLng]
  ];

  if (routeLine) {
    mapInstance.removeLayer(routeLine);
  }
  routeLine = L.polyline(points, { color: '#0f2b48', weight: 4, dashArray: '8, 8' }).addTo(mapInstance);
  mapInstance.fitBounds(L.latLngBounds(points), { padding: [50, 50] });

  updateCalculationSummary();
}

// Böngészős GPS bemérés
function locateUser() {
  if (!navigator.geolocation) {
    alert('A böngésző nem támogatja a helymeghatározást.');
    return;
  }

  const btn = document.getElementById('locateMeBtn');
  btn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status"></span> Bemérés...';
  btn.disabled = true;

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      mapInstance.setView([lat, lng], 15);
      pickupMarker.setLatLng([lat, lng]);
      updatePickupCoordinates(lat, lng, true);

      btn.innerHTML = '<i class="bi bi-geo-alt-fill text-success"></i> Sikeres bemérés';
      btn.disabled = false;
    },
    (err) => {
      alert('Nem sikerült lekérni a pozíciót. Kérjük válassza ki a helyet a térképen!');
      btn.innerHTML = '<i class="bi bi-crosshair"></i> Jelenlegi helyzetem bemérése';
      btn.disabled = false;
    },
    { timeout: 8000 }
  );
}

// Árkalkuláció kiszámítása
function calculatePrice() {
  const service = PRICING[formData.problemType] || PRICING.FLATBED_TOW;
  let multiplier = 1.0;
  if (formData.vehicleType === 'Furgon / Kisteherautó') multiplier = 1.25;
  if (formData.vehicleType === 'SUV / Terepjáró') multiplier = 1.15;
  if (formData.vehicleType === 'Motorkerékpár') multiplier = 0.85;

  const base = Math.round(service.base * multiplier);
  const distanceCost = Math.round(formData.estimatedKm * service.perKm);
  const total = base + distanceCost;

  return { base, distanceCost, total, serviceName: service.label };
}

function updateCalculationSummary() {
  const calc = calculatePrice();
  
  const totalDisplay = document.getElementById('estimatedTotalDisplay');
  if (totalDisplay) {
    totalDisplay.textContent = `${calc.total.toLocaleString('hu-HU')} Ft`;
  }
  
  const baseDisplay = document.getElementById('estimatedBaseDisplay');
  if (baseDisplay) {
    baseDisplay.textContent = `${calc.base.toLocaleString('hu-HU')} Ft`;
  }
  
  const kmCostDisplay = document.getElementById('estimatedKmCostDisplay');
  if (kmCostDisplay) {
    kmCostDisplay.textContent = `${calc.distanceCost.toLocaleString('hu-HU')} Ft (${formData.estimatedKm} km-re)`;
  }
}

// 4. lépés: Összesítés kirajzolása
function renderFinalConfirmation() {
  const calc = calculatePrice();
  document.getElementById('summaryVehicle').textContent = `${formData.vehicleType} (${formData.vehiclePlate})`;
  document.getElementById('summaryProblem').textContent = calc.serviceName;
  document.getElementById('summaryPickup').textContent = formData.pickupAddress;
  document.getElementById('summaryDropoff').textContent = formData.dropoffAddress;
  document.getElementById('summaryClient').textContent = `${formData.clientName} (${formData.clientPhone})`;
  document.getElementById('summaryPrice').textContent = `${calc.total.toLocaleString('hu-HU')} Ft`;
}

// Űrlap végleges elküldése
async function handleFormSubmit() {
  const calc = calculatePrice();
  const submitBtn = document.getElementById('submitRescueBtn');
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Mentés rögzítése...';

  const clientEmailInput = document.getElementById('clientEmail');
  const clientEmail = (clientEmailInput ? clientEmailInput.value.trim() : '') || formData.clientEmail || '';

  const requestPayload = {
    clientName: formData.clientName,
    clientPhone: formData.clientPhone,
    clientEmail: clientEmail,
    vehicleType: formData.vehicleType,
    vehiclePlate: formData.vehiclePlate,
    problemType: formData.problemType,
    problemDescription: document.getElementById('problemNotes').value.trim() || calc.serviceName,
    pickupAddress: formData.pickupAddress,
    pickupLat: formData.pickupLat,
    pickupLng: formData.pickupLng,
    dropoffAddress: formData.dropoffAddress,
    estimatedDistanceKm: formData.estimatedKm,
    estimatedCost: calc.total,
    isUrgent: formData.isUrgent === true
  };

  try {
    const result = await RescueApi.createRequest(requestPayload);
    
    // Helyi mentés a böngészőben (LocalStorage) - ne vesszen el a kód ha kilépne!
    localStorage.setItem('flashrescue_active_code', result.id);
    localStorage.setItem('flashrescue_active_plate', result.vehiclePlate || formData.vehiclePlate);
    localStorage.setItem('flashrescue_active_client', result.clientName || formData.clientName);
    if (clientEmail) {
      localStorage.setItem('flashrescue_active_email', clientEmail);
    }

    // Sikeres mentés: modális ablak kitöltése
    const modalEl = document.getElementById('successModal');
    if (modalEl) {
      document.getElementById('successRescueCode').textContent = result.id;
      document.getElementById('trackLinkBtn').href = `tracking.html?code=${result.id}`;

      // E-mail visszaigazoló üzenet dinamikus szövege
      const emailNotice = document.getElementById('emailRecipientNotice');
      if (emailNotice) {
        if (clientEmail) {
          emailNotice.innerHTML = `A közvetlen nyomkövetési linket elküldtük az Ön címére (<strong>${clientEmail}</strong>), így ha véletlenül kilépne az oldalról, bármikor visszatérhet hozzá.`;
        } else {
          emailNotice.innerHTML = `A mentési kódot elmentettük a böngészőjében, így ha később visszatér az oldalra, a rendszer automatikusan felajánlja az élő nyomkövetést.`;
        }
      }

      // E-mail előnézeti mockup modal kitöltése
      const emailModalRecipient = document.getElementById('emailModalRecipient');
      if (emailModalRecipient) {
        emailModalRecipient.textContent = clientEmail ? `${formData.clientName} <${clientEmail}>` : `${formData.clientName} (SMS: ${formData.clientPhone})`;
      }
      const emailModalClientName = document.getElementById('emailModalClientName');
      if (emailModalClientName) {
        emailModalClientName.textContent = formData.clientName || 'Ügyfelünk';
      }
      const emailModalCode = document.getElementById('emailModalCode');
      if (emailModalCode) {
        emailModalCode.textContent = result.id;
      }
      const emailModalPlate = document.getElementById('emailModalPlate');
      if (emailModalPlate) {
        emailModalPlate.textContent = `${formData.vehicleType} • ${formData.vehiclePlate}`;
      }
      const emailModalTrackBtn = document.getElementById('emailModalTrackBtn');
      if (emailModalTrackBtn) {
        emailModalTrackBtn.href = `tracking.html?code=${result.id}`;
      }

      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    } else {
      window.location.href = `tracking.html?code=${result.id}`;
    }
  } catch (err) {
    alert('Hiba történt a mentés leadása során. Kérjük próbálja újra!');
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i class="bi bi-send-check"></i> Mentés azonnali megerősítése';
  }
}

/**
 * Kód másolása a vágólapra
 */
window.copyRescueCodeToClipboard = function() {
  const codeElem = document.getElementById('successRescueCode');
  if (!codeElem) return;
  const code = codeElem.textContent.trim();
  const trackingUrl = `${window.location.origin}${window.location.pathname.replace('index.html', '')}tracking.html?code=${code}`;
  const textToCopy = `${code} (Nyomkövetés: ${trackingUrl})`;

  function onCopySuccess() {
    const copyBtn = document.getElementById('copyCodeBtn');
    if (copyBtn) {
      const origHtml = copyBtn.innerHTML;
      copyBtn.className = 'btn btn-success btn-sm px-3';
      copyBtn.innerHTML = '<i class="bi bi-check2"></i> Másolva!';
      setTimeout(() => {
        copyBtn.className = 'btn btn-outline-secondary btn-sm px-3';
        copyBtn.innerHTML = origHtml;
      }, 2500);
    }
    const notice = document.getElementById('copyStatusNotice');
    if (notice) {
      notice.innerHTML = '<span class="text-success fw-bold"><i class="bi bi-check-circle-fill"></i> A kód és a link kimásolva a vágólapra!</span>';
    }
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(textToCopy).then(onCopySuccess).catch(() => {
      prompt('Másolja ki a mentési kódját és a linket:', textToCopy);
    });
  } else {
    prompt('Másolja ki a mentési kódját és a linket:', textToCopy);
  }
};

/**
 * E-mail visszaigazolás előnézet modal megnyitása
 */
window.openEmailPreviewModal = function() {
  const emailModal = document.getElementById('emailPreviewModal');
  if (emailModal) {
    const modal = new bootstrap.Modal(emailModal);
    modal.show();
  }
};

/**
 * Ha a felhasználó korábban leadott egy mentést ezen az eszközön,
 * a főoldalon a kereső automatikusan kitölti és felajánlja a folytatást
 */
function checkActiveRescuePersistence() {
  const activeCode = localStorage.getItem('flashrescue_active_code');
  if (!activeCode) return;

  const searchInput = document.querySelector('form[action="tracking.html"] input[name="code"]');
  if (searchInput && !searchInput.value) {
    searchInput.value = activeCode;
    const parentForm = searchInput.closest('form');
    if (parentForm && !document.getElementById('recentRescueHelper')) {
      const helper = document.createElement('div');
      helper.id = 'recentRescueHelper';
      helper.className = 'mt-2 text-start';
      helper.innerHTML = `
        <a href="tracking.html?code=${activeCode}" class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 text-decoration-none py-1 px-2 d-inline-flex align-items-center gap-1">
          <i class="bi bi-clock-history"></i> Folyamatban lévő mentése: <strong>${activeCode}</strong> &rarr;
        </a>
      `;
      parentForm.appendChild(helper);
    }
  }
}

/**
 * Szolgáltatás kiválasztása a bemutató kártyákról és automatikus átirányítás a mentéskérőhöz
 */
window.selectProblemAndScroll = function(problemType) {
  if (typeof goToStep === 'function') {
    goToStep(1);
  }

  const targetCard = document.querySelector(`.problem-card[data-value="${problemType}"]`);
  if (targetCard) {
    document.querySelectorAll('.problem-card').forEach(c => c.classList.remove('selected'));
    targetCard.classList.add('selected');
    formData.problemType = problemType;
    if (typeof updateCalculationSummary === 'function') {
      updateCalculationSummary();
    }

    // Vizuális visszajelzés: finom pulzáló animáció
    targetCard.classList.remove('pulse-highlight');
    void targetCard.offsetWidth; // trigger reflow
    targetCard.classList.add('pulse-highlight');
  }

  const wizardElem = document.getElementById('rescue-wizard');
  if (wizardElem) {
    wizardElem.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};
