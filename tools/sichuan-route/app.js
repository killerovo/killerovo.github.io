const routePoints = (window.routePoints || []).map(function (point) {
  return Object.assign({}, point, { ll: point.cs === 'gcj' ? gcjToWgs(point.raw[0], point.raw[1]) : point.raw.slice() });
});
const routeCoords = (window.routeGeometry || []).map(function (pair) { return [pair[1], pair[0]]; });

const state = {
  view: 'list',
  stage: '全部',
  query: '',
  selectedId: '',
  routeVisible: true,
  adding: false,
  pendingLatLng: null,
  favorites: (function () {
    var stored = loadJson('lixiaolu-favorites', []);
    return Array.isArray(stored) ? stored : [];
  })()
};

const byId = function (id) { return document.getElementById(id); };

function gcjToWgs(lat, lon) {
  var a = 6378245.0;
  var ee = 0.00669342162296594323;
  var x = lon - 105;
  var y = lat - 35;
  var dLat = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x));
  dLat += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
  dLat += (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3;
  dLat += (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3;
  var dLon = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x));
  dLon += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
  dLon += (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3;
  dLon += (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3;
  var rad = lat / 180 * Math.PI;
  var magic = Math.sin(rad);
  var m = 1 - ee * magic * magic;
  var s = Math.sqrt(m);
  dLat = dLat * 180 / ((a * (1 - ee)) / (m * s) * Math.PI);
  dLon = dLon * 180 / (a / s * Math.cos(rad) * Math.PI);
  return [lat - dLat, lon - dLon];
}

function loadJson(key, fallback) {
  try {
    var value = JSON.parse(localStorage.getItem(key) || 'null');
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* local storage is optional */ }
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, function (char) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
  });
}

function customPoints() {
  var current = loadJson('lixiaolu-custom-points', []);
  if (!Array.isArray(current)) return [];
  return current.filter(function (point) { return point && point.id && Array.isArray(point.ll); });
}

function allItems() { return routePoints.concat(customPoints()); }
function isFavorite(id) { return state.favorites.indexOf(id) !== -1; }
function typeLabel(point) { return point.custom ? '自定义点' : (point.type || '路线点'); }

function filteredItems() {
  var query = state.query.toLowerCase();
  return allItems().filter(function (point) {
    var stagePass = state.stage === '全部' ||
      (state.stage === '收藏' ? isFavorite(point.id) : point.group === state.stage);
    var haystack = [point.name, point.group, point.type, point.summary, point.intro].join(' ').toLowerCase();
    return stagePass && (!query || haystack.indexOf(query) !== -1);
  });
}

const map = L.map('map', {
  zoomControl: false,
  preferCanvas: true,
  zoomSnap: .5,
  zoomDelta: .5
});
L.control.zoom({ position: 'bottomright' }).addTo(map);

if (location.protocol === 'file:') {
  byId('mapStatusTitle').textContent = '请通过网站地址打开';
  byId('mapStatusText').textContent = '直接打开文件时，在线底图不会加载';
} else {
  var tileSources = [
    {
      url: 'https://webrd0{s}.is.autonavi.com/appmaptile?style=7&x={x}&y={y}&z={z}&lang=zh_cn&size=1&scale=1',
      subdomains: '1234',
      attribution: '&copy; 高德地图'
    },
    {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
    },
    {
      url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
    },
    {
      url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
      subdomains: 'abc',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
    }
  ];
  var baseTileLayer;
  var mobileFirst = window.matchMedia && window.matchMedia('(max-width: 980px)').matches;

  function useTileSource(index) {
    var source = tileSources[index];
    var errors = 0;
    var switched = false;
    var tileOptions = {
      maxZoom: 19,
      attribution: source.attribution,
      updateWhenIdle: true,
      keepBuffer: 2
    };
    if (source.subdomains) tileOptions.subdomains = source.subdomains;

    var layer = L.tileLayer(source.url, tileOptions);
    baseTileLayer = layer;
    layer.on('tileerror', function () {
      errors += 1;
      if (errors < 3) return;
      if (!switched && index + 1 < tileSources.length) {
        switched = true;
        map.removeLayer(layer);
        byId('mapStatusTitle').textContent = '正在切换底图';
        byId('mapStatusText').textContent = '当前地图服务不可用，正在尝试备用服务';
        useTileSource(index + 1);
        return;
      }
      byId('mapStatusTitle').textContent = '底图加载失败';
      byId('mapStatusText').textContent = '路线仍可用，请检查手机网络或稍后重试';
    });
    layer.addTo(map);
  }

  useTileSource(mobileFirst ? 0 : 1);
}

var routeHalo = L.polyline(routeCoords, {
  color: '#fbfaf5', weight: 9, opacity: .95, lineCap: 'round', lineJoin: 'round'
}).addTo(map);
var routeLine = L.polyline(routeCoords, {
  color: '#3d6a59', weight: 4, opacity: .95, lineCap: 'round', lineJoin: 'round'
}).addTo(map);
var markerLayer = L.layerGroup().addTo(map);
var markerRefs = new Map();

function markerIcon(point) {
  return L.divIcon({
    className: '',
    html: '<div class="map-pin ' + (point.focus ? 'focus ' : '') +
      (point.custom ? 'custom ' : '') + (point.id === state.selectedId ? 'active' : '') + '">' +
      (point.custom ? '+' : point.n) + '</div>',
    iconSize: [25, 25],
    iconAnchor: [12.5, 12.5],
    popupAnchor: [0, -13]
  });
}

function popupHtml(point) {
  return '<div class="popup-title">' + escapeHtml(point.name) + '</div>' +
    '<div class="popup-meta">' + (point.custom ? '自定义站点' : '第 ' + point.n + ' 站 · ' + escapeHtml(point.group)) + '</div>' +
    '<a class="popup-link" href="#" data-open-detail="' + escapeHtml(point.id) + '">查看站点介绍</a>';
}

function renderMarkers() {
  markerLayer.clearLayers();
  markerRefs.clear();
  allItems().forEach(function (point) {
    var marker = L.marker(point.ll, {
      icon: markerIcon(point),
      title: point.name,
      zIndexOffset: point.focus ? 300 : 0
    });
    marker.bindPopup(popupHtml(point));
    marker.on('click', function () {
      state.selectedId = point.id;
      updateMapStatus(point);
      renderMarkers();
      renderList();
    });
    marker.addTo(markerLayer);
    markerRefs.set(point.id, marker);
  });
}

function updateMapStatus(point) {
  byId('mapStatusTitle').textContent = point ? point.name : '路线总览';
  byId('mapStatusText').textContent = point ?
    (point.group || '自定义点') + ' · ' + (point.summary || '已标记') :
    '点击站点或列表查看介绍';
}

function renderList() {
  var items = filteredItems();
  byId('listCount').textContent = items.length + ' / ' + allItems().length;
  var list = byId('pointList');
  if (!items.length) {
    list.innerHTML = '<div class="empty">没有匹配的站点。<br>换个关键词，或切换路线区段。</div>';
    return;
  }
  list.innerHTML = items.map(function (point) {
    return '<div class="point-card ' + (state.selectedId === point.id ? 'active' : '') + '" data-id="' + escapeHtml(point.id) + '">' +
      '<span class="stop-no ' + (point.focus ? 'focus' : '') + '">' + (point.custom ? '+' : String(point.n).padStart(2, '0')) + '</span>' +
      '<div><div class="point-name">' + escapeHtml(point.name) + '</div>' +
      '<div class="point-meta">' + escapeHtml(point.group || '自定义点') + ' · ' + escapeHtml(typeLabel(point)) +
      (point.approx ? ' · 位置近似' : '') + '</div></div>' +
      '<button class="star ' + (isFavorite(point.id) ? 'saved' : '') + '" data-favorite="' + escapeHtml(point.id) + '" aria-label="' +
      (isFavorite(point.id) ? '取消收藏' : '收藏') + '" title="' + (isFavorite(point.id) ? '取消收藏' : '收藏') + '">' +
      (isFavorite(point.id) ? '★' : '☆') + '</button></div>';
  }).join('');
}

function setView(view) {
  state.view = view;
  byId('listView').hidden = view !== 'list';
  byId('detailView').hidden = view !== 'detail';
  if (view === 'list') renderList();
  if (view === 'detail') renderDetail();
}

function renderDetail() {
  var point = allItems().find(function (item) { return item.id === state.selectedId; });
  if (!point) { setView('list'); return; }
  var index = allItems().findIndex(function (item) { return item.id === point.id; });
  var previous = allItems()[index - 1];
  var next = allItems()[index + 1];
  byId('detailNumber').textContent = point.custom ? '+' : String(point.n).padStart(2, '0');
  byId('detailMeta').textContent = (point.group || '自定义点') + ' · ' + typeLabel(point) + (point.approx ? ' · 位置近似' : '');
  byId('detailTitle').textContent = point.name;
  byId('detailSummary').textContent = point.summary || '个人行程标记';
  byId('detailIntro').textContent = point.intro || point.note || '这是行程中的自定义站点。';
  byId('detailStay').textContent = point.stay || '按现场安排';
  byId('detailCoords').textContent = point.ll[0].toFixed(4) + '°N · ' + point.ll[1].toFixed(4) + '°E';
  byId('detailHighlights').innerHTML = (point.highlights || ['行程标记']).map(function (item) {
    return '<span class="tag">' + escapeHtml(item) + '</span>';
  }).join('');
  byId('detailTip').textContent = point.tip || '结合现场开放情况和当天路况安排停留。';
  byId('detailStar').textContent = isFavorite(point.id) ? '★' : '☆';
  byId('detailStar').classList.toggle('saved', isFavorite(point.id));
  byId('detailStar').setAttribute('aria-label', isFavorite(point.id) ? '取消收藏' : '收藏站点');
  byId('sourceBlock').hidden = !point.sourceUrl;
  if (point.sourceUrl) {
    byId('detailSource').href = point.sourceUrl;
    byId('detailSource').textContent = (point.source || '查看参考资料') + ' ↗';
  }
  byId('previousBtn').disabled = !previous;
  byId('nextBtn').disabled = !next;
  byId('previousName').textContent = previous ? previous.name : '已经是第一站';
  byId('nextName').textContent = next ? next.name : '已经是最后一站';
  updateMapStatus(point);
}

function selectPoint(id, zoom) {
  var point = allItems().find(function (item) { return item.id === id; });
  if (!point) return;
  state.selectedId = id;
  setView('detail');
  renderMarkers();
  if (zoom !== false) {
    map.flyTo(point.ll, Math.max(map.getZoom(), 12), { duration: .45 });
    window.setTimeout(function () {
      var marker = markerRefs.get(id);
      if (marker) marker.openPopup();
    }, 480);
  }
}

function fitAll() {
  var bounds = L.latLngBounds(allItems().map(function (point) { return point.ll; }));
  routeCoords.forEach(function (coords) { bounds.extend(coords); });
  if (bounds.isValid()) map.fitBounds(bounds.pad(.045), { padding: [18, 18] });
}

function focusPoints() {
  var focus = allItems().filter(function (point) { return point.focus; });
  if (!focus.length) return;
  map.fitBounds(L.latLngBounds(focus.map(function (point) { return point.ll; })).pad(.3), { maxZoom: 11 });
  focus.forEach(function (point) { markerRefs.get(point.id).openPopup(); });
}

function toggleFavorite(id) {
  state.favorites = isFavorite(id) ? state.favorites.filter(function (item) { return item !== id; }) : state.favorites.concat(id);
  saveJson('lixiaolu-favorites', state.favorites);
  renderList();
  if (state.view === 'detail') renderDetail();
}

function setAdding(enabled) {
  state.adding = enabled;
  byId('mapTip').hidden = !enabled;
  byId('addBtn').textContent = enabled ? '取消添加' : '添加站点';
  byId('addBtn').classList.toggle('btn-primary', enabled);
  byId('map').style.cursor = enabled ? 'crosshair' : '';
}

function addCustomPoint(latlng, name, note) {
  var item = {
    id: 'custom_' + Date.now(),
    name: name,
    group: '自定义点',
    type: '自定义点',
    custom: true,
    ll: [latlng.lat, latlng.lng],
    summary: '个人行程标记',
    intro: note || '这是你添加的自定义站点。',
    highlights: ['自定义位置'],
    stay: '按计划安排',
    tip: '自定义点只保存在当前浏览器中。',
    note: note
  };
  var items = customPoints();
  items.push(item);
  saveJson('lixiaolu-custom-points', items);
  state.selectedId = item.id;
  renderMarkers();
  renderList();
  selectPoint(item.id, true);
}

function exportGeoJson() {
  var features = allItems().map(function (point) {
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [point.ll[1], point.ll[0]] },
      properties: {
        name: point.name,
        group: point.group || '自定义点',
        type: typeLabel(point),
        summary: point.summary || '',
        description: point.intro || point.note || '',
        favorite: isFavorite(point.id),
        focus: !!point.focus,
        approximate: !!point.approx
      }
    };
  });
  if (routeCoords.length) features.unshift({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: routeCoords.map(function (coords) { return [coords[1], coords[0]]; }) },
    properties: { name: '理小路环线参考路线', distanceEstimateKm: 416 }
  });
  var blob = new Blob([JSON.stringify({ type: 'FeatureCollection', features: features }, null, 2)], { type: 'application/geo+json' });
  var link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '理小路环线_路线与站点.geojson';
  link.click();
  window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
}

function copyText(text, onDone) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(onDone).catch(function () { window.prompt('复制以下内容', text); });
  } else {
    window.prompt('复制以下内容', text);
  }
}

function routeSummary() {
  return '理小路环线参考：都江堰—映秀—汶川—桃坪羌寨—甘堡藏寨—朴头—毕棚沟—理小路沿线—四姑娘山—猫鼻梁—卧龙—映秀。约 416 km、7.5 小时纯行驶，景区游览时间与当天路况另计。';
}

map.on('click', function (event) {
  if (!state.adding) return;
  state.pendingLatLng = event.latlng;
  setAdding(false);
  byId('addCoords').textContent = '地图位置：' + event.latlng.lat.toFixed(5) + ', ' + event.latlng.lng.toFixed(5);
  byId('newPointName').value = '';
  byId('newPointNote').value = '';
  byId('addDialog').showModal();
  window.setTimeout(function () { byId('newPointName').focus(); }, 80);
});

byId('pointList').addEventListener('click', function (event) {
  var favoriteButton = event.target.closest('[data-favorite]');
  if (favoriteButton) {
    event.stopPropagation();
    toggleFavorite(favoriteButton.dataset.favorite);
    return;
  }
  var card = event.target.closest('[data-id]');
  if (card) selectPoint(card.dataset.id, true);
});

document.addEventListener('click', function (event) {
  var link = event.target.closest('[data-open-detail]');
  if (link) {
    event.preventDefault();
    selectPoint(link.dataset.openDetail, true);
  }
});

byId('searchInput').addEventListener('input', function (event) {
  state.query = event.target.value.trim();
  renderList();
});

document.querySelectorAll('[data-stage]').forEach(function (button) {
  button.addEventListener('click', function () {
    state.stage = button.dataset.stage;
    document.querySelectorAll('[data-stage]').forEach(function (item) { item.classList.toggle('active', item === button); });
    renderList();
  });
});

byId('fitBtn').addEventListener('click', fitAll);
byId('focusBtn').addEventListener('click', focusPoints);
byId('zoomHome').addEventListener('click', fitAll);
byId('exportBtn').addEventListener('click', exportGeoJson);
byId('addBtn').addEventListener('click', function () { setAdding(!state.adding); });
byId('mapTip').addEventListener('click', function () { setAdding(false); });
byId('routeToggle').addEventListener('click', function () {
  state.routeVisible = !state.routeVisible;
  if (state.routeVisible) {
    routeHalo.addTo(map);
    routeLine.addTo(map);
  } else {
    map.removeLayer(routeHalo);
    map.removeLayer(routeLine);
  }
  byId('routeToggle').textContent = state.routeVisible ? '隐藏路线' : '显示路线';
});
byId('fullscreenBtn').addEventListener('click', async function () {
  var panel = byId('mapPanel');
  try {
    if (!document.fullscreenElement) await panel.requestFullscreen();
    else await document.exitFullscreen();
    window.setTimeout(function () { map.invalidateSize(); }, 180);
  } catch (error) {
    window.alert('当前浏览器不支持地图全屏。');
  }
});
document.addEventListener('fullscreenchange', function () { window.setTimeout(function () { map.invalidateSize(); }, 200); });

var mapResizeTimer;
var didInitialMapFit = false;
function refreshMapSize(delay, refit) {
  window.clearTimeout(mapResizeTimer);
  mapResizeTimer = window.setTimeout(function () {
    var container = byId('map');
    if (!container || !container.clientWidth || !container.clientHeight) return;
    map.invalidateSize({ pan: false });
    if (refit || !didInitialMapFit) {
      fitAll();
      didInitialMapFit = true;
    }
  }, delay || 0);
}
window.addEventListener('resize', function () { refreshMapSize(120, false); }, { passive: true });
window.addEventListener('orientationchange', function () { refreshMapSize(300, true); }, { passive: true });
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', function () { refreshMapSize(120, false); }, { passive: true });
}
if (window.ResizeObserver) {
  new ResizeObserver(function () { refreshMapSize(100, false); }).observe(byId('mapPanel'));
}
document.addEventListener('visibilitychange', function () {
  if (!document.hidden) refreshMapSize(120, false);
});

byId('backBtn').addEventListener('click', function () { setView('list'); });
byId('detailStar').addEventListener('click', function () { toggleFavorite(state.selectedId); });
byId('previousBtn').addEventListener('click', function () {
  var index = allItems().findIndex(function (item) { return item.id === state.selectedId; });
  if (index > 0) selectPoint(allItems()[index - 1].id, true);
});
byId('nextBtn').addEventListener('click', function () {
  var index = allItems().findIndex(function (item) { return item.id === state.selectedId; });
  if (index < allItems().length - 1) selectPoint(allItems()[index + 1].id, true);
});
byId('copyCoordBtn').addEventListener('click', function () {
  var point = allItems().find(function (item) { return item.id === state.selectedId; });
  if (!point) return;
  copyText(point.ll[0].toFixed(6) + ', ' + point.ll[1].toFixed(6), function () {
    byId('copyCoordBtn').textContent = '已复制';
    window.setTimeout(function () { byId('copyCoordBtn').textContent = '复制坐标'; }, 1200);
  });
});
byId('amapBtn').addEventListener('click', function () {
  var point = allItems().find(function (item) { return item.id === state.selectedId; });
  if (point) window.open('https://uri.amap.com/search?keyword=' + encodeURIComponent(point.name) + '&city=' + encodeURIComponent('四川') + '&callnative=0', '_blank', 'noopener');
});
byId('copySummaryBtn').addEventListener('click', function () {
  copyText(routeSummary(), function () {
    byId('copySummaryBtn').textContent = '已复制路线摘要';
    window.setTimeout(function () { byId('copySummaryBtn').textContent = '复制路线摘要'; }, 1200);
  });
});
byId('clearCustomBtn').addEventListener('click', function () {
  if (!customPoints().length) return;
  if (!window.confirm('清除所有自定义站点？预置路线点不会受影响。')) return;
  localStorage.removeItem('lixiaolu-custom-points');
  state.favorites = state.favorites.filter(function (id) { return routePoints.some(function (point) { return point.id === id; }); });
  saveJson('lixiaolu-favorites', state.favorites);
  state.selectedId = '';
  setView('list');
  renderMarkers();
  renderList();
});
byId('addForm').addEventListener('submit', function (event) {
  event.preventDefault();
  var name = byId('newPointName').value.trim();
  if (!name || !state.pendingLatLng) return;
  addCustomPoint(state.pendingLatLng, name, byId('newPointNote').value.trim());
  byId('addDialog').close();
});
byId('cancelAdd').addEventListener('click', function () { byId('addDialog').close(); });
byId('addDialog').addEventListener('close', function () { state.pendingLatLng = null; });
document.addEventListener('keydown', function (event) {
  if (event.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
    event.preventDefault();
    byId('searchInput').focus();
  }
  if (event.key === 'Escape' && state.adding) setAdding(false);
});

renderMarkers();
renderList();
refreshMapSize(180, true);
