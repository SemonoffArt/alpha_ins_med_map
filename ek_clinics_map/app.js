/* Клиники по программе — карта России с выбором населённого пункта */
(function () {
  'use strict';

  var DATA = window.CLINICS || { cities: [], points: [], meta: {} };
  var RU_CENTER = [61.5, 95];
  var RU_ZOOM = 3.4;

  var state = {
    cityId: null,
    q: '',
    access: 'all',
    selectedClinic: null,
    selectedPoint: null
  };

  // ---------- helpers ----------
  function norm(s) {
    return (s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }
  function fmt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  // ---------- indexes ----------
  var cities = DATA.cities.map(function (c) {
    return {
      id: c.i,
      name: c.n,
      lat: c.la,
      lon: c.lo,
      count: c.c,
      hay: norm(c.n),
      points: []
    };
  });
  var cityById = new Map(cities.map(function (c) { return [c.id, c]; }));

  var points = [];
  DATA.points.forEach(function (p) {
    var city = cityById.get(p.ci);
    if (!city) return;
    var point = {
      id: p.i,
      cityId: p.ci,
      lat: p.la,
      lon: p.lo,
      address: p.a,
      short: p.s,
      precision: p.p,
      clinics: []
    };
    p.cl.forEach(function (cl) {
      var codes = (cl.k || '').split(',').filter(Boolean);
      var clinic = {
        id: p.i + ':' + point.clinics.length,
        pointId: p.i,
        cityId: p.ci,
        cityName: city.name,
        brand: cl.b || cl.l || 'Клиника',
        legal: cl.l || '',
        access: cl.ac === 'g' ? 'по гп' : 'прямой',
        codes: codes,
        address: cl.a || point.address,
        short: cl.a || point.short,
        lat: p.la,
        lon: p.lo
      };
      clinic.hay = norm([clinic.brand, clinic.legal, clinic.address, clinic.short].join(' '));
      point.clinics.push(clinic);
    });
    point.hay = norm([point.address, point.short].join(' '));
    city.points.push(point);
    points.push(point);
  });

  var pointById = new Map(points.map(function (p) { return [p.id, p]; }));

  // per-city clinic lists
  var clinicsByCity = new Map();
  points.forEach(function (p) {
    var arr = clinicsByCity.get(p.cityId);
    if (!arr) { arr = []; clinicsByCity.set(p.cityId, arr); }
    p.clinics.forEach(function (c) { arr.push(c); });
  });

  // ---------- filters ----------
  function clinicMatches(c) {
    if (state.access !== 'all' && c.access !== state.access) return false;
    if (state.q) {
      var terms = state.q.split(' ').filter(Boolean);
      for (var t = 0; t < terms.length; t++) if (c.hay.indexOf(terms[t]) < 0) return false;
    }
    return true;
  }

  var visibleClinics = [];
  var visiblePoints = [];
  var visibleCities = [];

  function computeVisible() {
    visibleClinics = [];
    visiblePoints = [];
    visibleCities = [];

    if (state.cityId === null) {
      // city mode list: aggregate counts over all clinics
      var counts = new Map();
      var strict = state.access !== 'all';
      points.forEach(function (p) {
        var city = cityById.get(p.cityId);
        var nameHit = !state.q || city.hay.indexOf(state.q) >= 0;
        var n = 0;
        for (var i = 0; i < p.clinics.length; i++) {
          var c = p.clinics[i];
          if (strict && !clinicMatches(c)) continue;
          if (state.q && !nameHit) {
            var terms = state.q.split(' ').filter(Boolean), ok = true;
            for (var t = 0; t < terms.length; t++) if (c.hay.indexOf(terms[t]) < 0) { ok = false; break; }
            if (!ok) continue;
          }
          n++;
        }
        if (n) counts.set(p.cityId, (counts.get(p.cityId) || 0) + n);
      });
      cities.forEach(function (city) {
        var n = counts.get(city.id) || 0;
        if (n) visibleCities.push({ city: city, count: n });
      });
      var home = DATA.meta && DATA.meta.homeCity;
      visibleCities.sort(function (a, b) {
        if (a.city.name === home) return -1;
        if (b.city.name === home) return 1;
        return b.count - a.count;
      });
      return;
    }

    var list = clinicsByCity.get(state.cityId) || [];
    for (var i = 0; i < list.length; i++) if (clinicMatches(list[i])) visibleClinics.push(list[i]);
    visibleClinics.sort(function (a, b) { return a.brand.localeCompare(b.brand, 'ru'); });

    var seen = new Set();
    visibleClinics.forEach(function (c) {
      if (seen.has(c.pointId)) return;
      seen.add(c.pointId);
      visiblePoints.push(pointById.get(c.pointId));
    });
  }

  // ---------- map ----------
  var map = L.map('map', { center: RU_CENTER, zoom: RU_ZOOM, zoomControl: false, minZoom: 2 });

  var baseLayers = {
    'Улицы OSM': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
    }),
    'Детальная (HOT)': L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
      maxZoom: 20, subdomains: 'abc', attribution: '&copy; OpenStreetMap contributors, Tiles: HOT'
    }),
    'Спутник': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: '&copy; Esri, Maxar, Earthstar Geographics'
    })
  };
  baseLayers['Улицы OSM'].addTo(map);
  L.control.layers(baseLayers, null, { position: 'topright' }).addTo(map);
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  var cluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    removeOutsideVisibleBounds: true,
    maxClusterRadius: 52,
    disableClusteringAtZoom: 15,
    iconCreateFunction: function (c) {
      var kids = c.getAllChildMarkers();
      var citiesMode = state.cityId === null;
      var count = citiesMode
        ? kids.reduce(function (s, m) { return s + (m.options.clinicCount || 0); }, 0)
        : kids.length;
      var gp = kids.filter(function (m) { return m.options.accessKey === 'по гп'; }).length;
      var cls = (gp === kids.length && kids.length) ? 'gp' : 'mixed';
      var size = count < 10 ? 36 : count < 100 ? 44 : count < 500 ? 52 : 60;
      return L.divIcon({
        html: '<div class="cluster-icon ' + cls + '" style="width:' + size + 'px;height:' + size + 'px">' + count + '</div>',
        className: '', iconSize: [size, size]
      });
    }
  });
  map.addLayer(cluster);
  var cityLayer = L.layerGroup().addTo(map);

  var markersByKey = new Map();

  function pinIcon(point, active, visibleCount) {
    var direct = false, gp = false;
    point.clinics.forEach(function (c) {
      if (c.access === 'прямой') direct = true; else gp = true;
    });
    var cls = direct && gp ? 'mixed' : gp ? 'gp' : 'direct';
    if (point.precision === 'city') cls += ' city';
    else if (point.precision !== 'house') cls += ' approx';
    if (active) cls += ' active';
    var city = point.precision === 'city';
    var label = String(visibleCount || point.clinics.length);
    var size = city ? (label.length <= 2 ? 30 : label.length === 3 ? 38 : 46) : 16;
    return L.divIcon({
      html: city
        ? '<div class="pin ' + cls + '"><span>' + label + '</span></div>'
        : '<div class="pin ' + cls + '"></div>',
      className: 'pin-wrap',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, city ? -size / 2 : -10]
    });
  }

  function cityIcon(item, active) {
    var n = item.count;
    var size = n < 5 ? 8 : n < 20 ? 10 : n < 60 ? 13 : n < 150 ? 16 : 19;
    var cls = 'city-pin' + (active ? ' active' : '');
    return L.divIcon({
      html: '<div class="' + cls + '" style="width:' + size + 'px;height:' + size + 'px"></div>',
      className: 'pin-wrap', iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2 + 4]
    });
  }

  function clinicRow(c, showAddr) {
    var isDirect = c.access === 'прямой';
    var badges = '<span class="badge ' + (isDirect ? 'direct' : 'gp') + '">' + (isDirect ? 'Прямой доступ' : 'По ГП') + '</span>';
    c.codes.forEach(function (k) { badges += '<span class="badge" title="Код из колонки «Риски»">метка ' + esc(k) + '</span>'; });
    return '<div class="clinic">' +
      '<div class="name">' + esc(c.brand) + '</div>' +
      (showAddr ? '<div class="legal">' + esc(c.short) + '</div>' : (c.legal && norm(c.legal) !== norm(c.brand) ? '<div class="legal">' + esc(c.legal) + '</div>' : '')) +
      '<div class="badges">' + badges + '</div></div>';
  }

  function popupForPoint(point) {
    var city = cityById.get(point.cityId);
    var cityLevel = point.precision === 'city';
    var many = point.clinics.length > 10;
    var shown = many ? point.clinics.slice(0, 10) : point.clinics;
    var rows = shown.map(function (c) { return clinicRow(c, cityLevel); }).join('');
    if (many) rows += '<div class="pop-more">и ещё ' + (point.clinics.length - 10) + ' — в списке слева</div>';
    var q = encodeURIComponent((cityLevel ? city.name : point.address) + ', ' + city.name);
    var osmUrl = 'https://www.openstreetmap.org/#map=17/' + point.lat.toFixed(5) + '/' + point.lon.toFixed(5);
    return '<div class="pop">' +
      '<div class="pop-addr">' +
      '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M12 2c-3.9 0-7 3.1-7 7 0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7Zm0 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>' +
      '<span>' + esc(cityLevel ? city.name + ' — точные адреса показаны в списке' : point.address) + '</span></div>' +
      '<h4>' + point.clinics.length + ' ' + plural(point.clinics.length, 'клиника', 'клиники', 'клиник') + '</h4>' +
      rows +
      '<div class="pop-links">' +
      '<a href="https://yandex.ru/maps/?text=' + q + '" target="_blank" rel="noopener">Яндекс</a>' +
      '<a href="https://www.google.com/maps/search/?api=1&query=' + q + '" target="_blank" rel="noopener">Google</a>' +
      '<a href="' + osmUrl + '" target="_blank" rel="noopener">OSM</a>' +
      '</div></div>';
  }

  function popupForCity(city, count) {
    var clinics = (clinicsByCity.get(city.id) || []).slice(0, 6);
    var rows = clinics.map(function (c) {
      return '<div class="clinic"><div class="name">' + esc(c.brand) + '</div></div>';
    }).join('');
    return '<div class="pop"><div class="pop-addr">' +
      '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M12 2c-3.9 0-7 3.1-7 7 0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7Zm0 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>' +
      '<span>' + esc(city.name) + '</span></div>' +
      '<h4>' + count + ' ' + plural(count, 'клиника', 'клиники', 'клиник') + '</h4>' + rows +
      '<div class="pop-links"><a href="#" data-open-city="' + city.id + '">Показать город на карте</a></div></div>';
  }

  function buildMarkers() {
    cluster.clearLayers();
    cityLayer.clearLayers();
    markersByKey.clear();

    if (state.cityId === null) {
      // country view: one dot per city, no clustering so the density stays readable
      map.removeLayer(cluster);
      if (!map.hasLayer(cityLayer)) map.addLayer(cityLayer);
      visibleCities.forEach(function (item) {
        var m = L.marker([item.city.lat, item.city.lon], {
          icon: cityIcon(item, false),
          title: item.city.name,
          clinicCount: item.count
        });
        m.bindTooltip(item.city.name + ' — ' + item.count + ' ' + plural(item.count, 'клиника', 'клиники', 'клиник'),
          { direction: 'top', offset: [0, -8], opacity: 0.95 });
        m.on('click', function () { selectCity(item.city.id); });
        markersByKey.set('c' + item.city.id, m);
        cityLayer.addLayer(m);
      });
      return;
    }

    if (map.hasLayer(cityLayer)) map.removeLayer(cityLayer);
    if (!map.hasLayer(cluster)) map.addLayer(cluster);

    var perPoint = new Map();
    visibleClinics.forEach(function (c) { perPoint.set(c.pointId, (perPoint.get(c.pointId) || 0) + 1); });

    visiblePoints.forEach(function (p) {
      var m = L.marker([p.lat, p.lon], {
        icon: pinIcon(p, state.selectedPoint === p.id, perPoint.get(p.id)),
        title: p.short,
        accessKey: p.clinics.every(function (c) { return c.access === 'по гп'; }) ? 'по гп' : 'прямой'
      });
      m.bindPopup(function () { return popupForPoint(p); }, { maxWidth: 330, minWidth: 300, autoPanPadding: [30, 80] });
      m.on('click', function () { state.selectedPoint = p.id; });
      markersByKey.set('p' + p.id, m);
      cluster.addLayer(m);
    });
  }

  // ---------- render ----------
  var listEl = document.getElementById('list');
  var resultText = document.getElementById('resultText');
  var resetBtn = document.getElementById('resetBtn');
  var statClinics = document.getElementById('statClinics');
  var statPoints = document.getElementById('statPoints');
  var statCities = document.getElementById('statCities');
  var subtitle = document.getElementById('subtitle');
  var clearBtn = document.getElementById('clearSearch');
  var searchEl = document.getElementById('search');
  var panel = document.getElementById('panel');
  var cityNameEl = document.getElementById('cityName');
  var cityCountEl = document.getElementById('cityCount');

  function renderCityMode() {
    cityNameEl.textContent = state.cityId === null ? 'Все города' : cityById.get(state.cityId).name;
    cityCountEl.textContent = '';
  }

  function renderList() {
    if (state.cityId === null) {
      if (!visibleCities.length) {
        listEl.innerHTML = '<div class="empty"><b>Ничего не найдено</b>Измените запрос или сбросьте фильтры.</div>';
        return;
      }
      var html = '';
      visibleCities.forEach(function (item) {
        var detailed = !(item.city.points.length === 1 && item.city.points[0].precision === 'city');
        html += '<article class="card city-card" data-city="' + item.city.id + '" role="listitem" tabindex="0">' +
          '<div class="city-card-top"><h3>' + esc(item.city.name) + '</h3>' +
          '<span class="city-badge">' + item.count + '</span></div>' +
          '<div class="addr"><svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M12 2c-3.9 0-7 3.1-7 7 0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7Zm0 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>' +
          '<span>' + item.count + ' ' + plural(item.count, 'клиника', 'клиники', 'клиник') +
          (detailed ? ' · ' + item.city.points.length + ' ' + plural(item.city.points.length, 'адрес', 'адреса', 'адресов') : '') +
          '</span></div>' +
          '</article>';
      });
      listEl.innerHTML = html;
      return;
    }

    if (!visibleClinics.length) {
      listEl.innerHTML = '<div class="empty"><b>Ничего не найдено</b>Измените запрос или сбросьте фильтры.</div>';
      return;
    }
    var out = '';
    for (var i = 0; i < visibleClinics.length; i++) {
      var c = visibleClinics[i];
      var p = pointById.get(c.pointId);
      var approx = p.precision !== 'house';
      out += '<article class="card' + (state.selectedClinic === c.id ? ' active' : '') + '" data-clinic="' + c.id + '" data-point="' + c.pointId + '" role="listitem" tabindex="0">' +
        '<h3>' + esc(c.brand) + '</h3>' +
        (c.legal && norm(c.legal) !== norm(c.brand) ? '<div class="legal">' + esc(c.legal) + '</div>' : '') +
        '<div class="addr"><svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M12 2c-3.9 0-7 3.1-7 7 0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7Zm0 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>' +
        '<span>' + esc(c.short || c.address) + '</span></div>' +
        '<div class="badges">' +
        '<span class="badge ' + (c.access === 'прямой' ? 'direct' : 'gp') + '">' + (c.access === 'прямой' ? 'Прямой доступ' : 'По ГП') + '</span>' +
        c.codes.map(function (k) { return '<span class="badge" title="Код из колонки «Риски»">метка ' + esc(k) + '</span>'; }).join('') +
        (approx ? '<span class="badge approx">' + (p.precision === 'city' ? 'город' : 'адрес приблизительно') + '</span>' : '') +
        '</div>' +
        (p.precision === 'city'
          ? '<a class="card-link" href="https://yandex.ru/maps/?text=' + encodeURIComponent(c.address + ', ' + c.cityName) + '" target="_blank" rel="noopener">найти адрес на карте ↗</a>'
          : '') +
        '</article>';
    }
    listEl.innerHTML = out;
  }

  function renderResultsText() {
    if (state.cityId === null) {
      var n = visibleCities.length;
      resultText.textContent = n
        ? fmt(n) + ' ' + plural(n, 'город', 'города', 'городов') + ' · ' +
          fmt(visibleCities.reduce(function (s, x) { return s + x.count; }, 0)) + ' клиник'
        : 'Ничего не найдено';
    } else {
      var k = visibleClinics.length;
      resultText.textContent = k
        ? 'Найдено ' + fmt(k) + ' ' + plural(k, 'клиника', 'клиники', 'клиник') + ' · ' + visiblePoints.length + ' ' + plural(visiblePoints.length, 'адрес', 'адреса', 'адресов')
        : 'Ничего не найдено';
    }
    statClinics.textContent = fmt(DATA.meta.totalClinics);
    statPoints.textContent = fmt(DATA.meta.totalPoints);
    statCities.textContent = fmt(DATA.meta.totalCities);
    var filtered = state.q || state.access !== 'all';
    resetBtn.hidden = !filtered;
    clearBtn.hidden = !state.q;
  }

  function update() {
    computeVisible();
    renderCityMode();
    renderList();
    renderResultsText();
    buildMarkers();
  }

  // ---------- navigation ----------
  function mapPadding() {
    // the panel is a flex sibling on desktop, so the map already excludes it
    return { topLeft: [20, 20], bottomRight: [20, 20] };
  }

  function fitAllCities() {
    if (!cities.length) { map.flyTo(RU_CENTER, RU_ZOOM); return; }
    var pad = mapPadding();
    map.flyToBounds(L.latLngBounds(cities.map(function (c) { return [c.lat, c.lon]; })),
      { paddingTopLeft: pad.topLeft, paddingBottomRight: pad.bottomRight, maxZoom: 5, duration: 0.7 });
  }

  function selectCity(id, opts) {
    state.cityId = id;
    state.selectedClinic = null;
    state.selectedPoint = null;
    state.q = '';
    searchEl.value = '';
    clearBtn.hidden = true;
    update();
    history.replaceState(null, '', id === null ? '#all' : '#city' + id);
    if (id === null) {
      fitAllCities();
    } else {
      var city = cityById.get(id);
      var pts = city.points;
      if (pts.length > 1) {
        var b = L.latLngBounds(pts.map(function (p) { return [p.lat, p.lon]; }));
        map.flyToBounds(b, { padding: [60, 60], maxZoom: 15, duration: 0.8 });
      } else {
        map.flyTo([city.lat, city.lon], pts.length && pts[0].precision === 'city' ? 12 : 15, { duration: 0.8 });
      }
    }
    if (window.matchMedia('(max-width: 900px)').matches) panel.classList.remove('open');
  }

  function selectClinic(id) {
    var c = null;
    var list = clinicsByCity.get(state.cityId) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { c = list[i]; break; }
    if (!c) return;
    state.selectedClinic = id;
    highlightCard(id);
    var m = markersByKey.get('p' + c.pointId);
    if (m) {
      cluster.zoomToShowLayer(m, function () {
        map.flyTo([c.lat, c.lon], Math.max(map.getZoom(), 15), { duration: 0.6 });
        m.openPopup();
      });
    } else {
      map.flyTo([c.lat, c.lon], 14, { duration: 0.6 });
    }
  }

  function highlightCard(id) {
    listEl.querySelectorAll('.card.active').forEach(function (el) { el.classList.remove('active'); });
    var el = listEl.querySelector('.card[data-clinic="' + id + '"]');
    if (el) {
      el.classList.add('active');
      var top = el.offsetTop - listEl.clientHeight / 2 + el.clientHeight / 2;
      listEl.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }

  // ---------- events ----------
  listEl.addEventListener('click', function (e) {
    if (e.target.closest('.card-link')) return;
    var cityCard = e.target.closest('.city-card');
    if (cityCard) { selectCity(Number(cityCard.dataset.city)); return; }
    var card = e.target.closest('.card');
    if (!card) return;
    selectClinic(card.dataset.clinic);
  });
  listEl.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target.closest('.card');
    if (!el) return;
    e.preventDefault();
    if (el.classList.contains('city-card')) selectCity(Number(el.dataset.city));
    else selectClinic(el.dataset.clinic);
  });

  var searchTimer;
  searchEl.addEventListener('input', function () {
    var v = searchEl.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { state.q = norm(v); update(); }, 140);
  });
  searchEl.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { searchEl.value = ''; state.q = ''; update(); }
    if (e.key === 'Enter') {
      if (state.cityId === null && visibleCities.length) selectCity(visibleCities[0].city.id);
      else if (visibleClinics.length) selectClinic(visibleClinics[0].id);
    }
  });
  clearBtn.addEventListener('click', function () { searchEl.value = ''; state.q = ''; update(); searchEl.focus(); });
  resetBtn.addEventListener('click', function () {
    state.q = ''; state.access = 'all';
    searchEl.value = '';
    document.querySelectorAll('.segmented button').forEach(function (b) { b.classList.toggle('active', b.dataset.access === 'all'); });
    update();
  });
  document.querySelectorAll('.segmented button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.segmented button').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      state.access = b.dataset.access;
      update();
    });
  });

  // ---------- счётчик посещений ----------
  // Внешний сервис visitorbadge.io: отдаёт SVG со счётчиком и разрешает CORS.
  // Счётчик не использует cookie и не собирает персональные данные; при недоступности скрывается.
  (function initVisitCounter() {
    var wrap = document.getElementById('visitCounter');
    var text = document.getElementById('visitCountText');
    if (!wrap || !text) return;

    var url = 'https://api.visitorbadge.io/api/visitors?path=semonoffart.github.io%2Falpha_ins_med_map&label=visits&countColor=%230f766e';
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, 7000);

    fetch(url, { signal: controller ? controller.signal : undefined, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function (svg) {
        clearTimeout(timer);
        var m = svg.match(/VISITS:\s*([\d\s.,]+)/i) || svg.match(/>([\d\s.,]+)<\/text>/);
        var n = m ? parseInt(m[1].replace(/[^\d]/g, ''), 10) : NaN;
        if (!n || isNaN(n)) return;
        text.textContent = fmt(n) + ' ' + plural(n, 'просмотр', 'просмотра', 'просмотров');
        wrap.hidden = false;
        wrap.title = 'Всего просмотров страницы (visitorbadge.io)';
      })
      .catch(function () { clearTimeout(timer); });
  })();
  // ---------- подсказка о типах доступа ----------
  var accessBtn = document.getElementById('accessHelp');
  var accessPop = document.getElementById('accessPop');

  function setAccessPop(open) {
    accessPop.hidden = !open;
    accessBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  accessBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    setAccessPop(accessPop.hidden);
  });
  accessPop.addEventListener('click', function (e) { e.stopPropagation(); });
  document.addEventListener('click', function () {
    if (!accessPop.hidden) setAccessPop(false);
  });

  document.getElementById('fitBtn').addEventListener('click', function () {
    if (state.cityId === null) { map.flyTo(RU_CENTER, RU_ZOOM, { duration: 0.6 }); return; }
    if (!visiblePoints.length) return;
    if (visiblePoints.length === 1) { map.flyTo([visiblePoints[0].lat, visiblePoints[0].lon], 14, { duration: 0.6 }); return; }
    map.flyToBounds(L.latLngBounds(visiblePoints.map(function (p) { return [p.lat, p.lon]; })), { padding: [50, 50], maxZoom: 15, duration: 0.6 });
  });

  var statusEl = document.getElementById('mapStatus');
  function status(msg, ms) {
    statusEl.textContent = msg;
    statusEl.hidden = false;
    clearTimeout(status.timer);
    status.timer = setTimeout(function () { statusEl.hidden = true; }, ms || 3200);
  }

  document.getElementById('locateBtn').addEventListener('click', function () {
    if (!navigator.geolocation) { status('Геолокация недоступна в этом браузере'); return; }
    status('Определяем ваше местоположение…', 8000);
    navigator.geolocation.getCurrentPosition(function (pos) {
      var ll = [pos.coords.latitude, pos.coords.longitude];
      // find the closest city
      var best = null, bestD = Infinity;
      cities.forEach(function (c) {
        var d = Math.pow(c.lat - ll[0], 2) + Math.pow(c.lon - ll[1], 2);
        if (d < bestD) { bestD = d; best = c; }
      });
      if (best && bestD < 0.05) {
        status('Вы рядом с: ' + best.name, 5000);
        selectCity(best.id);
      } else {
        L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
          .addTo(map).bindPopup('Вы здесь').openPopup();
        map.flyTo(ll, 11, { duration: 0.8 });
        statusEl.hidden = true;
      }
    }, function () { status('Не удалось определить местоположение'); }, { timeout: 9000 });
  });

  document.getElementById('togglePanel').addEventListener('click', function () {
    panel.classList.toggle('open');
  });

  // ---------- city picker ----------
  var cityModal = document.getElementById('cityModal');
  var cityListEl = document.getElementById('cityList');
  var citySearchEl = document.getElementById('citySearch');

  function renderCityList() {
    var q = norm(citySearchEl.value);
    // city array already comes ordered with the home city first
    var items = cities.slice();
    if (q) items = items.filter(function (c) { return c.hay.indexOf(q) >= 0; });
    var head = '<button class="city-item all" data-city="all"><span class="ci-name">Все города</span>' +
      '<span class="ci-count">' + fmt(DATA.meta.totalClinics) + '</span></button>';
    var rows = items.slice(0, 400).map(function (c) {
      return '<button class="city-item' + (state.cityId === c.id ? ' active' : '') + '" data-city="' + c.id + '">' +
        '<span class="ci-name">' + esc(c.name) + '</span>' +
        '<span class="ci-count">' + c.count + '</span></button>';
    }).join('');
    cityListEl.innerHTML = head + rows;
  }

  document.getElementById('cityBtn').addEventListener('click', function () {
    citySearchEl.value = '';
    renderCityList();
    cityModal.hidden = false;
    setTimeout(function () { citySearchEl.focus(); }, 40);
  });
  document.getElementById('cityClose').addEventListener('click', function () { cityModal.hidden = true; });
  cityModal.addEventListener('click', function (e) { if (e.target === cityModal) cityModal.hidden = true; });
  citySearchEl.addEventListener('input', renderCityList);
  cityListEl.addEventListener('click', function (e) {
    var item = e.target.closest('.city-item');
    if (!item) return;
    cityModal.hidden = true;
    selectCity(item.dataset.city === 'all' ? null : Number(item.dataset.city));
  });

  // ---------- памятка (PDF) ----------
  var memoModal = document.getElementById('memoModal');
  var memoFrame = document.getElementById('memoFrame');
  document.getElementById('memoBtn').addEventListener('click', function () {
    memoModal.hidden = false;
    // встроенный просмотрщик PDF считает масштаб по размеру iframe,
    // поэтому адрес ставим уже после показа окна
    if (!memoFrame.getAttribute('src')) {
      setTimeout(function () { memoFrame.setAttribute('src', 'pamyatka.html'); }, 40);
    }
  });
  document.getElementById('memoClose').addEventListener('click', function () { memoModal.hidden = true; });
  memoModal.addEventListener('click', function (e) { if (e.target === memoModal) memoModal.hidden = true; });

  // ---------- info ----------
  var infoModal = document.getElementById('infoModal');
  document.getElementById('infoBtn').addEventListener('click', function () { infoModal.hidden = false; });
  document.getElementById('infoClose').addEventListener('click', function () { infoModal.hidden = true; });
  infoModal.addEventListener('click', function (e) { if (e.target === infoModal) infoModal.hidden = true; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!memoModal.hidden) memoModal.hidden = true;
      else if (!infoModal.hidden) infoModal.hidden = true;
      else if (!cityModal.hidden) cityModal.hidden = true;
      else if (!accessPop.hidden) setAccessPop(false);
    }
  });

  map.on('click', function () {
    if (window.matchMedia('(max-width: 900px)').matches) panel.classList.remove('open');
  });

  // ---------- boot ----------
  document.getElementById('infoTotals').textContent =
    fmt(DATA.meta.totalClinics) + ' клиник в ' + fmt(DATA.meta.totalCities) + ' населённых пунктах';
  subtitle.textContent = fmt(DATA.meta.totalCities) + ' ' + plural(DATA.meta.totalCities, 'город', 'города', 'городов') +
    ' · ' + fmt(DATA.meta.totalClinics) + ' ' + plural(DATA.meta.totalClinics, 'клиника', 'клиники', 'клиник') +
    ' программы ДМС';

  var bootCity = /^#city(\d+)$/.test(location.hash) ? Number(location.hash.replace('#city', '')) : null;
  update();
  if (bootCity !== null && cityById.has(bootCity)) {
    state.cityId = bootCity;
    update();
    var city = cityById.get(bootCity);
    if (city.points.length > 1) {
      map.fitBounds(L.latLngBounds(city.points.map(function (p) { return [p.lat, p.lon]; })), { padding: [60, 60], maxZoom: 15 });
    } else {
      map.setView([city.lat, city.lon], 12);
    }
  } else {
    var pad0 = mapPadding();
    map.fitBounds(L.latLngBounds(cities.map(function (c) { return [c.lat, c.lon]; })),
      { paddingTopLeft: pad0.topLeft, paddingBottomRight: pad0.bottomRight, maxZoom: 5 });
  }
  window.__APP__ = { state: state, cities: cities, clinicsByCity: clinicsByCity, selectCity: selectCity, map: map };
})();


