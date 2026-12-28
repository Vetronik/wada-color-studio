/* ==========================================================================
   Wada Color Studio — Interactive Application Logic
   Uses all 171 named colors & 233 combinations from
   Sanzo Wada's "A Dictionary of Color Combinations Vol. 2"
   ========================================================================== */

(function () {
  'use strict';

  const COLORS = window.WADA_COLORS || [];
  const COMBINATIONS = window.WADA_VOL2_COMBINATIONS || [];

  const COLOR_BY_INDEX = new Map();
  COLORS.forEach((c) => COLOR_BY_INDEX.set(c.index, c));

  const FAMILIES = [
    { id: 'all', label: 'Alle', dot: '#e5e7eb' },
    { id: 'red', label: 'Red', dot: '#cc1236' },
    { id: 'pink', label: 'Pink', dot: '#f9c1ce' },
    { id: 'orange', label: 'Orange', dot: '#f15a30' },
    { id: 'yellow', label: 'Yellow', dot: '#f5c63c' },
    { id: 'green', label: 'Green', dot: '#7db59a' },
    { id: 'blue', label: 'Blue', dot: '#bce4e5' },
    { id: 'violet', label: 'Violet', dot: '#713b4c' },
    { id: 'brown', label: 'Brown', dot: '#ae5224' },
    { id: 'neutral', label: 'Neutral', dot: '#c5b7ad' },
    { id: 'vol2only', label: '★ Neu in Vol. 2', dot: '#fde1e2' }
  ];

  // Find specific book colors by name helper
  function findIndexByName(name, fallbackIdx) {
    const found = COLORS.find((c) => c.name.toLowerCase() === name.toLowerCase());
    return found ? found.index : fallbackIdx;
  }

  // Initial palette featuring Nile Blue, Carmine / Pompeian Red & Vol. 2 tones
  const STORAGE_KEY_STATE = 'wada_vol2_studio_state_v1';
  const STORAGE_KEY_SAVED = 'wada_vol2_studio_favorites_v1';

  const DEFAULT_SLOTS = [
    { id: 'bg', role: 'Hintergrund', shortRole: 'BG', colorIndex: findIndexByName('Pale Cinnamon-Pink', 160), enabled: true, required: true },
    { id: 'text', role: 'Schriftfarbe', shortRole: 'Text', colorIndex: findIndexByName('Slate Color', 157), enabled: true, required: true },
    { id: 'accent1', role: 'Akzent 1', shortRole: 'A1', colorIndex: findIndexByName('Pompeian Red', 29), enabled: true, required: true },
    { id: 'accent2', role: 'Akzent 2', shortRole: 'A2', colorIndex: findIndexByName('Nile Blue', 110), enabled: true, required: false },
    { id: 'accent3', role: 'Akzent 3', shortRole: 'A3', colorIndex: findIndexByName('Grape Green', 165), enabled: true, required: false },
    { id: 'accent4', role: 'Akzent 4', shortRole: 'A4', colorIndex: findIndexByName('Carmine', 22), enabled: false, required: false },
    { id: 'accent5', role: 'Akzent 5', shortRole: 'A5', colorIndex: findIndexByName('Sea-foam Yellow', 162), enabled: false, required: false }
  ];

  let state = {
    slots: JSON.parse(JSON.stringify(DEFAULT_SLOTS)),
    selectedSlotId: 'accent1',
    quickFamily: 'all',
    quickSearch: '',
    catalogFamily: 'all',
    catalogSearch: '',
    comboSearch: '',
    comboSection: 'all',
    activeComboLabel: 'Eigene Wada-Komposition',
    favorites: []
  };

  // Load persisted state if present
  try {
    const savedState = localStorage.getItem(STORAGE_KEY_STATE);
    if (savedState) {
      const parsed = JSON.parse(savedState);
      if (Array.isArray(parsed.slots) && parsed.slots.length === 7) {
        state.slots = parsed.slots;
      }
      if (parsed.activeComboLabel) {
        state.activeComboLabel = parsed.activeComboLabel;
      }
    }
    const savedFavs = localStorage.getItem(STORAGE_KEY_SAVED);
    if (savedFavs) {
      state.favorites = JSON.parse(savedFavs) || [];
    }
  } catch (e) {
    // Ignore localStorage restrictions
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify({
        slots: state.slots,
        activeComboLabel: state.activeComboLabel
      }));
      localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.favorites));
    } catch (e) {
      // Ignore
    }
  }

  // ==========================================================================
  // COLOR & CONTRAST UTILITIES
  // ==========================================================================
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function relativeLuminance(rgb) {
    const srgb = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }

  function contrastRatio(hex1, hex2) {
    const l1 = relativeLuminance(hexToRgb(hex1));
    const l2 = relativeLuminance(hexToRgb(hex2));
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function bestReadableForeground(bgHex, paletteBgHex, paletteTextHex) {
    // Prefer palette's own text or bg color if contrast >= 4.2, otherwise crisp white or ink black
    if (contrastRatio(bgHex, paletteBgHex) >= 4.5) return paletteBgHex;
    if (contrastRatio(bgHex, paletteTextHex) >= 4.5) return paletteTextHex;
    const lum = relativeLuminance(hexToRgb(bgHex));
    return lum > 0.36 ? '#111314' : '#FFFFFF';
  }

  function getSlot(id) {
    return state.slots.find((s) => s.id === id);
  }

  function getColorForSlot(slot) {
    return COLOR_BY_INDEX.get(slot.colorIndex) || COLORS[0];
  }

  function getActiveAccentSlots() {
    const acc = state.slots.filter((s) => s.id.startsWith('accent') && s.enabled);
    return acc.length > 0 ? acc : [getSlot('accent1')];
  }

  // ==========================================================================
  // APPLY LIVE CSS VARIABLES & DYNAMIC VISUALIZATIONS
  // ==========================================================================
  function applyLiveTheme() {
    const root = document.documentElement;
    const bgColor = getColorForSlot(getSlot('bg'));
    const textColor = getColorForSlot(getSlot('text'));

    const activeAccents = getActiveAccentSlots();
    const activeAccentColors = activeAccents.map(getColorForSlot);

    // Resolve Accent 1..5: if an accent slot is disabled, cycle harmoniously through active accents!
    const resolvedAccents = [];
    for (let i = 1; i <= 5; i++) {
      const slot = getSlot('accent' + i);
      if (slot.enabled) {
        resolvedAccents.push(getColorForSlot(slot));
      } else {
        resolvedAccents.push(activeAccentColors[(i - 1) % activeAccentColors.length]);
      }
    }

    const bgLum = relativeLuminance(bgColor.rgb);
    const [tr, tg, tb] = textColor.rgb;
    const surfaceRgba = bgLum > 0.45
      ? 'rgba(255, 255, 255, 0.48)'
      : 'rgba(255, 255, 255, 0.07)';

    root.style.setProperty('--p-bg', bgColor.hex);
    root.style.setProperty('--p-text', textColor.hex);
    root.style.setProperty('--p-text-muted', `rgba(${tr}, ${tg}, ${tb}, 0.74)`);
    root.style.setProperty('--p-border', `rgba(${tr}, ${tg}, ${tb}, 0.18)`);
    root.style.setProperty('--p-surface', surfaceRgba);

    resolvedAccents.forEach((col, idx) => {
      const n = idx + 1;
      root.style.setProperty(`--p-a${n}`, col.hex);
      root.style.setProperty(
        `--p-a${n}-fg`,
        bestReadableForeground(col.hex, bgColor.hex, textColor.hex)
      );
    });

    // Update Contrast Readability Badge
    const ratio = contrastRatio(bgColor.hex, textColor.hex);
    const ratioStr = ratio.toFixed(2) + ':1';
    const badge = document.getElementById('contrastBadge');
    const dashKpi = document.getElementById('dashContrastKpi');
    badge.className = 'contrast-pill';
    if (ratio >= 7) {
      badge.textContent = `${ratioStr} · AAA Perfekt`;
      badge.classList.add('good');
      if (dashKpi) dashKpi.textContent = `AAA (${ratio.toFixed(1)})`;
    } else if (ratio >= 4.5) {
      badge.textContent = `${ratioStr} · AA Gut`;
      badge.classList.add('good');
      if (dashKpi) dashKpi.textContent = `AA (${ratio.toFixed(1)})`;
    } else if (ratio >= 3.0) {
      badge.textContent = `${ratioStr} · Großtext OK`;
      badge.classList.add('warn');
      if (dashKpi) dashKpi.textContent = `AA+ (${ratio.toFixed(1)})`;
    } else {
      badge.textContent = `${ratioStr} · Niedrig`;
      badge.classList.add('low');
      if (dashKpi) dashKpi.textContent = `${ratio.toFixed(1)}:1`;
    }

    // Update Hero Caption
    document.getElementById('previewPaletteTitle').textContent = state.activeComboLabel;
    document.getElementById('previewAccentSummary').textContent =
      `${activeAccents.length} ${activeAccents.length === 1 ? 'Akzentfarbe' : 'Akzentfarben'} aktiv`;

    renderToolbarStrip();
    renderFooterSwatches();
    renderDashboardCharts(activeAccents, activeAccentColors);
    renderPosterView(bgColor, textColor, activeAccents);
  }

  function renderToolbarStrip() {
    const strip = document.getElementById('toolbarPaletteStrip');
    const activeSlots = state.slots.filter((s) => s.enabled);
    strip.innerHTML = activeSlots.map((slot) => {
      const c = getColorForSlot(slot);
      return `
        <button class="strip-pill" data-slot-jump="${slot.id}" title="${slot.role}: ${c.name} (${c.hex})">
          <span class="strip-dot" style="background:${c.hex}"></span>
          <span>${slot.shortRole}: ${c.name}</span>
        </button>
      `;
    }).join('');

    strip.querySelectorAll('[data-slot-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectSlot(btn.getAttribute('data-slot-jump'));
        switchSidebarTab('builder');
      });
    });
  }

  function renderFooterSwatches() {
    const container = document.getElementById('previewFooterSwatches');
    const activeSlots = state.slots.filter((s) => s.enabled);
    container.innerHTML = activeSlots.map((slot) => {
      const c = getColorForSlot(slot);
      return `
        <div class="footer-swatch-card">
          <div class="footer-swatch-color" style="background:${c.hex}"></div>
          <div class="footer-swatch-text">
            <div class="footer-swatch-role">${slot.role}</div>
            <div class="footer-swatch-name" title="${c.name}">${c.name}</div>
            <div class="footer-swatch-hex">${c.hex} · #${c.chipNo}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderDashboardCharts(activeAccents, activeColors) {
    const chartEl = document.getElementById('dynamicBarChart');
    const legendEl = document.getElementById('dynamicChartLegend');
    const donutEl = document.getElementById('dynamicDonutChart');
    const badgeEl = document.getElementById('chartSeriesBadge');

    badgeEl.textContent = `${activeColors.length} aktive ${activeColors.length === 1 ? 'Serie' : 'Serien'}`;

    const months = ['Jan', 'Mär', 'Mai', 'Jul', 'Sep', 'Nov'];
    const sampleMatrix = [
      [82, 58, 44, 70, 35],
      [64, 88, 52, 46, 62],
      [92, 70, 78, 55, 48],
      [54, 74, 86, 68, 72],
      [88, 62, 69, 84, 58],
      [76, 94, 60, 73, 80]
    ];

    chartEl.innerHTML = months.map((m, mIdx) => {
      const cols = activeColors.map((col, cIdx) => {
        const h = sampleMatrix[mIdx][cIdx % 5];
        return `<div class="bar-col" style="height:${h}%; background:${col.hex}" title="${col.name}: ${h}%"></div>`;
      }).join('');
      return `
        <div class="bar-group">
          <div class="bar-columns">${cols}</div>
          <span class="bar-month">${m}</span>
        </div>
      `;
    }).join('');

    legendEl.innerHTML = activeAccents.map((slot) => {
      const c = getColorForSlot(slot);
      return `
        <span class="legend-item">
          <span class="legend-swatch" style="background:${c.hex}"></span>
          <span>${slot.role}: <strong>${c.name}</strong></span>
        </span>
      `;
    }).join('');

    // Build dynamic conic-gradient for Donut chart using active accents
    const shares = [42, 26, 16, 10, 6];
    const usedShares = shares.slice(0, activeColors.length);
    const sum = usedShares.reduce((a, b) => a + b, 0);
    let accDeg = 0;
    const stops = activeColors.map((col, idx) => {
      const start = accDeg;
      const deg = (usedShares[idx] / sum) * 360;
      accDeg += deg;
      return `${col.hex} ${start.toFixed(1)}deg ${accDeg.toFixed(1)}deg`;
    });
    donutEl.style.background = `conic-gradient(${stops.join(', ')})`;
  }

  function renderPosterView(bgColor, textColor, activeAccents) {
    const grid = document.getElementById('posterGeometricArt');
    const showcase = document.getElementById('posterChipsShowcase');
    const activeSlots = state.slots.filter((s) => s.enabled);

    // Responsive geometric block layout adapting cleanly to 1..5 accents
    const spans = [
      ['grid-column: span 12; grid-row: span 3;'],
      ['grid-column: span 7; grid-row: span 3;', 'grid-column: span 5; grid-row: span 3;'],
      ['grid-column: span 6; grid-row: span 3;', 'grid-column: span 3; grid-row: span 3;', 'grid-column: span 3; grid-row: span 3;'],
      ['grid-column: span 5; grid-row: span 2;', 'grid-column: span 7; grid-row: span 2;', 'grid-column: span 7; grid-row: span 2;', 'grid-column: span 5; grid-row: span 2;'],
      ['grid-column: span 5; grid-row: span 2;', 'grid-column: span 4; grid-row: span 2;', 'grid-column: span 3; grid-row: span 2;', 'grid-column: span 6; grid-row: span 2;', 'grid-column: span 6; grid-row: span 2;']
    ];
    const layout = spans[Math.min(activeAccents.length, 5) - 1];

    grid.innerHTML = activeAccents.map((slot, idx) => {
      const c = getColorForSlot(slot);
      const fg = bestReadableForeground(c.hex, bgColor.hex, textColor.hex);
      return `
        <div class="poster-block" style="${layout[idx]} background:${c.hex}; color:${fg}">
          <span>${c.kanji} · ${c.name}</span>
        </div>
      `;
    }).join('');

    showcase.innerHTML = activeSlots.map((slot) => {
      const c = getColorForSlot(slot);
      return `
        <div class="poster-chip-card">
          <div class="poster-chip-top" style="background:${c.hex}"></div>
          <div class="poster-chip-body">
            <div class="footer-swatch-role">${slot.role} · Chip #${c.chipNo}</div>
            <h5>${c.name}</h5>
            <div class="poster-chip-jp">${c.kanji} (${c.romaji}) — ${c.meaning}</div>
            <div class="poster-chip-codes">HEX ${c.hex} · CMYK ${c.cmyk.join('/')}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ==========================================================================
  // RENDER LEFT SIDEBAR: PALETTE SLOTS & SWATCH PICKERS
  // ==========================================================================
  function renderSlots() {
    const baseContainer = document.getElementById('baseSlotsContainer');
    const accentContainer = document.getElementById('accentSlotsContainer');

    const baseSlots = state.slots.filter((s) => !s.id.startsWith('accent'));
    const accentSlots = state.slots.filter((s) => s.id.startsWith('accent'));

    baseContainer.innerHTML = baseSlots.map(buildSlotRowHtml).join('');
    accentContainer.innerHTML = accentSlots.map(buildSlotRowHtml).join('');

    const activeAccentCount = accentSlots.filter((s) => s.enabled).length;
    document.getElementById('activeAccentCountLabel').textContent = activeAccentCount;

    document.querySelectorAll('.num-pill').forEach((btn) => {
      const n = parseInt(btn.getAttribute('data-accents'), 10);
      btn.classList.toggle('active', n === activeAccentCount);
    });

    // Update target dropdown in catalog tab
    const targetSelect = document.getElementById('catalogTargetSelect');
    targetSelect.innerHTML = state.slots.map((s) => {
      const c = getColorForSlot(s);
      return `<option value="${s.id}" ${s.id === state.selectedSlotId ? 'selected' : ''}>${s.role} (${c.name})</option>`;
    }).join('');

    // Update quick picker title
    const selSlot = getSlot(state.selectedSlotId);
    document.getElementById('qpActiveSlotName').textContent = selSlot ? selSlot.role : 'Hintergrund';

    // Attach slot click & toggle handlers
    document.querySelectorAll('.slot-row').forEach((row) => {
      const slotId = row.getAttribute('data-slot-id');
      row.addEventListener('click', (e) => {
        if (e.target.closest('.slot-toggle-btn')) return;
        selectSlot(slotId);
      });
    });

    document.querySelectorAll('.slot-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slotId = btn.getAttribute('data-toggle-slot');
        const slot = getSlot(slotId);
        if (!slot || slot.required) return;
        slot.enabled = !slot.enabled;
        persistState();
        renderSlots();
        applyLiveTheme();
      });
    });
  }

  function buildSlotRowHtml(slot) {
    const c = getColorForSlot(slot);
    const isSelected = slot.id === state.selectedSlotId;
    const disabledClass = !slot.enabled ? 'disabled-slot' : '';
    return `
      <div class="slot-row ${isSelected ? 'selected' : ''} ${disabledClass}" data-slot-id="${slot.id}">
        <div class="slot-swatch-preview" style="background:${c.hex}"></div>
        <div class="slot-info">
          <div class="slot-role-line">
            <span class="slot-role-title">${slot.role}</span>
            <span class="slot-chip-num">#${c.chipNo}</span>
          </div>
          <div class="slot-color-name" title="${c.name}">${c.name}</div>
          <div class="slot-color-sub">
            <span>${c.hex}</span>
            <span>· ${c.kanji} (${c.romaji})</span>
          </div>
        </div>
        <div class="slot-controls">
          ${!slot.required ? `
            <button class="slot-toggle-btn ${slot.enabled ? 'is-on' : ''}" data-toggle-slot="${slot.id}" title="Akzentfarbe ein- oder ausschalten">
              ${slot.enabled ? 'Aktiv' : 'Aus'}
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function selectSlot(slotId) {
    state.selectedSlotId = slotId;
    renderSlots();
    renderQuickSwatches();
  }

  function setColorForSelectedSlot(colorIndex) {
    const slot = getSlot(state.selectedSlotId);
    if (!slot) return;
    slot.colorIndex = colorIndex;
    if (!slot.enabled) {
      slot.enabled = true; // Auto-enable if user explicitly assigns a color to an inactive accent
    }
    state.activeComboLabel = 'Eigene Wada-Komposition';
    persistState();
    renderSlots();
    renderQuickSwatches();
    applyLiveTheme();
  }

  function filterColors(searchQuery, familyId) {
    const q = searchQuery.trim().toLowerCase();
    return COLORS.filter((c) => {
      if (familyId === 'vol2only' && !c.vol2Only) return false;
      if (familyId !== 'all' && familyId !== 'vol2only' && c.family !== familyId) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.hex.toLowerCase().includes(q) ||
        c.romaji.toLowerCase().includes(q) ||
        c.kanji.includes(q) ||
        c.meaning.toLowerCase().includes(q) ||
        String(c.chipNo) === q
      );
    });
  }

  function renderFamilyBar(containerId, activeFamily, onSelect) {
    const bar = document.getElementById(containerId);
    bar.innerHTML = FAMILIES.map((f) => `
      <button class="fam-chip ${f.id === activeFamily ? 'active' : ''}" data-fam="${f.id}">
        <span class="fam-dot" style="background:${f.dot}"></span>
        <span>${f.label}</span>
      </button>
    `).join('');

    bar.querySelectorAll('.fam-chip').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.getAttribute('data-fam')));
    });
  }

  function renderQuickSwatches() {
    const grid = document.getElementById('quickSwatchGrid');
    const currentSlot = getSlot(state.selectedSlotId);
    const activeColorIdx = currentSlot ? currentSlot.colorIndex : -1;
    const list = filterColors(state.quickSearch, state.quickFamily);

    if (list.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;font-size:12px;color:#9ca3af;padding:10px;">Keine Farbe gefunden.</div>`;
      return;
    }

    grid.innerHTML = list.map((c) => `
      <button class="mini-swatch-btn ${c.index === activeColorIdx ? 'active-color' : ''}" data-pick-color="${c.index}" title="#${c.chipNo} ${c.name} (${c.hex}) — ${c.kanji} ${c.romaji}">
        <span class="mini-color-box" style="background:${c.hex}"></span>
        <span class="mini-color-label">${c.name}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-pick-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setColorForSelectedSlot(parseInt(btn.getAttribute('data-pick-color'), 10));
      });
    });
  }

  function renderBookCatalog() {
    const container = document.getElementById('bookChipsList');
    const list = filterColors(state.catalogSearch, state.catalogFamily);

    if (list.length === 0) {
      container.innerHTML = `<div style="grid-column:1/-1;font-size:12px;color:#9ca3af;padding:12px;">Keine Farbe für diese Suche gefunden.</div>`;
      return;
    }

    container.innerHTML = list.map((c) => `
      <div class="book-chip-card" data-catalog-color="${c.index}">
        <div class="book-chip-swatch" style="background:${c.hex}">
          <span class="chip-badge-no">#${c.chipNo}</span>
          ${c.vol2Only ? '<span class="chip-vol2-star">Vol. 2</span>' : ''}
        </div>
        <div class="book-chip-meta">
          <div class="book-chip-name">${c.name}</div>
          <div class="book-chip-jp">${c.kanji} · ${c.romaji}</div>
          <div class="book-chip-hex">${c.hex} · ${c.family}</div>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-catalog-color]').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.getAttribute('data-catalog-color'), 10);
        setColorForSelectedSlot(idx);
        const col = COLOR_BY_INDEX.get(idx);
        const slot = getSlot(state.selectedSlotId);
        showToast(`${col.name} → ${slot.role}`);
      });
    });
  }

  // ==========================================================================
  // VOL. 2 COMBINATIONS (233 PALETTES) & SMART MAPPING
  // ==========================================================================
  const MONTHS = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
  ];

  function getComboCategoryLabel(num) {
    if (num <= 72) {
      const mIdx = Math.floor((num - 1) / 6);
      return `Jahreszeiten · ${MONTHS[mIdx]}`;
    }
    return 'Design & Kimono';
  }

  function applyCombinationIndices(indices, label) {
    if (!indices || indices.length < 2) return;
    const cols = indices.map((i) => COLOR_BY_INDEX.get(i)).filter(Boolean);

    // Sort copy by luminance to pick natural readable background & text defaults
    const byLum = [...cols].sort((a, b) => relativeLuminance(b.rgb) - relativeLuminance(a.rgb));
    const lightest = byLum[0];
    const darkest = byLum[byLum.length - 1];

    let bgIdx = lightest.index;
    let textIdx = darkest.index;

    // Ensure decent readability; if all combination colors have similar brightness, pair with clean book dark/light
    if (contrastRatio(lightest.hex, darkest.hex) < 3.2) {
      if (relativeLuminance(lightest.rgb) > 0.4) {
        textIdx = findIndexByName('Slate Color', 157);
      } else {
        bgIdx = findIndexByName('White', 153);
      }
    }

    const remaining = cols.filter((c) => c.index !== bgIdx && c.index !== textIdx);
    const accentPool = remaining.length > 0 ? remaining : cols;

    getSlot('bg').colorIndex = bgIdx;
    getSlot('text').colorIndex = textIdx;

    for (let i = 1; i <= 5; i++) {
      const slot = getSlot('accent' + i);
      if (i <= accentPool.length) {
        slot.colorIndex = accentPool[i - 1].index;
        slot.enabled = true;
      } else {
        slot.enabled = false;
      }
    }

    // Guarantee at least Accent 1 is active
    if (!getSlot('accent1').enabled) {
      getSlot('accent1').colorIndex = cols[0].index;
      getSlot('accent1').enabled = true;
    }

    state.activeComboLabel = label;
    persistState();
    renderSlots();
    renderQuickSwatches();
    applyLiveTheme();
  }

  function rotateActiveColors() {
    const activeSlots = state.slots.filter((s) => s.enabled);
    if (activeSlots.length < 2) return;
    const indices = activeSlots.map((s) => s.colorIndex);
    indices.push(indices.shift());
    activeSlots.forEach((s, idx) => {
      s.colorIndex = indices[idx];
    });
    persistState();
    renderSlots();
    renderQuickSwatches();
    applyLiveTheme();
  }

  function renderCombinationsList() {
    const container = document.getElementById('combosList');
    const q = state.comboSearch.trim().toLowerCase();

    const filtered = COMBINATIONS.filter((cb) => {
      if (state.comboSection === 'seasons' && cb.number > 72) return false;
      if (state.comboSection === 'applied' && cb.number <= 72) return false;
      if (!q) return true;
      if (String(cb.number) === q || (`#${cb.number}`).includes(q)) return true;
      const cat = getComboCategoryLabel(cb.number).toLowerCase();
      if (cat.includes(q)) return true;
      return cb.colors.some((idx) => {
        const c = COLOR_BY_INDEX.get(idx);
        return c && (c.name.toLowerCase().includes(q) || c.romaji.toLowerCase().includes(q));
      });
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div style="font-size:12px;color:#9ca3af;padding:12px;">Keine Kombination gefunden.</div>`;
      return;
    }

    container.innerHTML = filtered.map((cb) => {
      const cols = cb.colors.map((i) => COLOR_BY_INDEX.get(i)).filter(Boolean);
      const segs = cols.map((c) => `<div class="combo-bar-seg" style="background:${c.hex}" title="${c.name} (${c.hex})"></div>`).join('');
      const names = cols.map((c) => c.name).join(' · ');
      const cat = getComboCategoryLabel(cb.number);
      return `
        <div class="combo-card" data-combo-num="${cb.number}">
          <div class="combo-card-header">
            <span class="combo-title">Vol. 2 · Nr. ${cb.number}</span>
            <span class="combo-tag">${cat} (${cols.length})</span>
          </div>
          <div class="combo-bar">${segs}</div>
          <div class="combo-names">${names}</div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-combo-num]').forEach((card) => {
      card.addEventListener('click', () => {
        const num = parseInt(card.getAttribute('data-combo-num'), 10);
        const cb = COMBINATIONS.find((x) => x.number === num);
        if (cb) {
          applyCombinationIndices(cb.colors, `Vol. 2 · Kombination Nr. ${cb.number}`);
          showToast(`Vol. 2 Kombination Nr. ${cb.number} geladen`);
        }
      });
    });
  }

  // ==========================================================================
  // FAVORITES (SAVE / LOAD / DELETE)
  // ==========================================================================
  function saveCurrentToFavorites() {
    const activeSlots = state.slots.filter((s) => s.enabled);
    const title = `Palette #${state.favorites.length + 1} (${activeSlots.length - 2} Akz.)`;
    state.favorites.unshift({
      id: Date.now(),
      title: state.activeComboLabel !== 'Eigene Wada-Komposition' ? state.activeComboLabel : title,
      slots: JSON.parse(JSON.stringify(state.slots))
    });
    persistState();
    renderFavorites();
    showToast('In Favoriten gespeichert ♥');
  }

  function renderFavorites() {
    document.getElementById('savedCountBadge').textContent = state.favorites.length;
    const container = document.getElementById('savedPalettesList');

    if (state.favorites.length === 0) {
      container.innerHTML = `<div style="font-size:12px;color:#9ca3af;padding:14px;text-align:center;border:1px dashed #323640;border-radius:10px;">Noch keine Favoriten gespeichert.<br/>Klicke auf „♥ Merken“, wenn dir eine Farbkombination gefällt!</div>`;
      return;
    }

    container.innerHTML = state.favorites.map((fav) => {
      const enabledSlots = fav.slots.filter((s) => s.enabled);
      const cols = enabledSlots.map((s) => COLOR_BY_INDEX.get(s.colorIndex)).filter(Boolean);
      const segs = cols.map((c) => `<div class="combo-bar-seg" style="background:${c.hex}" title="${c.name}"></div>`).join('');
      const names = enabledSlots.map((s) => {
        const c = COLOR_BY_INDEX.get(s.colorIndex);
        return `${s.shortRole}: ${c ? c.name : ''}`;
      }).join(' · ');

      return `
        <div class="combo-card" data-fav-id="${fav.id}">
          <div class="combo-card-header">
            <span class="combo-title">${fav.title}</span>
            <span class="combo-tag">${enabledSlots.length - 2} Akzente</span>
          </div>
          <div class="combo-bar">${segs}</div>
          <div class="combo-names">${names}</div>
          <div class="saved-card-actions">
            <button class="secondary-btn" data-load-fav="${fav.id}" style="flex:1">Laden</button>
            <button class="secondary-btn" data-del-fav="${fav.id}">Löschen</button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-load-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute('data-load-fav'));
        const fav = state.favorites.find((f) => f.id === id);
        if (fav) {
          state.slots = JSON.parse(JSON.stringify(fav.slots));
          state.activeComboLabel = fav.title;
          persistState();
          renderSlots();
          renderQuickSwatches();
          applyLiveTheme();
          showToast('Favorit geladen');
        }
      });
    });

    container.querySelectorAll('[data-del-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute('data-del-fav'));
        state.favorites = state.favorites.filter((f) => f.id !== id);
        persistState();
        renderFavorites();
      });
    });
  }

  // ==========================================================================
  // UI EVENTS & CONTROLS
  // ==========================================================================
  function switchSidebarTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toastNotification');
    el.textContent = msg;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2200);
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(successMsg);
    }
  }

  function initEvents() {
    // Sidebar Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchSidebarTab(btn.getAttribute('data-tab')));
    });

    // Preview Mode Switcher
    document.querySelectorAll('.view-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-view');
        document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.preview-view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
      });
    });

    // Sidebar collapse toggle
    document.getElementById('btnToggleSidebar').addEventListener('click', () => {
      document.getElementById('studioSidebar').classList.toggle('collapsed');
    });

    // Quick accent count buttons (1..5)
    document.querySelectorAll('.num-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = parseInt(btn.getAttribute('data-accents'), 10);
        for (let i = 1; i <= 5; i++) {
          getSlot('accent' + i).enabled = i <= count;
        }
        persistState();
        renderSlots();
        applyLiveTheme();
      });
    });

    // Random Harmony from Vol. 2 Book
    document.getElementById('btnRandomHarmony').addEventListener('click', () => {
      const randomCombo = COMBINATIONS[Math.floor(Math.random() * COMBINATIONS.length)];
      applyCombinationIndices(randomCombo.colors, `Vol. 2 · Kombination Nr. ${randomCombo.number}`);
      showToast(`Zufalls-Palette: Vol. 2 Nr. ${randomCombo.number}`);
    });

    // Swap BG & Text
    document.getElementById('btnSwapBgText').addEventListener('click', () => {
      const bg = getSlot('bg');
      const txt = getSlot('text');
      const tmp = bg.colorIndex;
      bg.colorIndex = txt.colorIndex;
      txt.colorIndex = tmp;
      persistState();
      renderSlots();
      renderQuickSwatches();
      applyLiveTheme();
    });

    // Save Favorite
    document.getElementById('btnSaveFavorite').addEventListener('click', saveCurrentToFavorites);
    document.getElementById('btnSaveFavoriteFromTab').addEventListener('click', saveCurrentToFavorites);

    // Open Full Catalog shortcut
    document.getElementById('btnOpenFullCatalog').addEventListener('click', () => {
      switchSidebarTab('catalog');
    });

    // Quick Search
    const quickInput = document.getElementById('quickSearchInput');
    quickInput.addEventListener('input', () => {
      state.quickSearch = quickInput.value;
      renderQuickSwatches();
    });
    document.getElementById('btnClearQuickSearch').addEventListener('click', () => {
      quickInput.value = '';
      state.quickSearch = '';
      renderQuickSwatches();
    });

    // Full Catalog Search & Target Slot Select
    document.getElementById('catalogSearchInput').addEventListener('input', (e) => {
      state.catalogSearch = e.target.value;
      renderBookCatalog();
    });
    document.getElementById('catalogTargetSelect').addEventListener('change', (e) => {
      state.selectedSlotId = e.target.value;
      renderSlots();
      renderQuickSwatches();
    });

    // Combinations Search, Filter & Rotate
    document.getElementById('comboSearchInput').addEventListener('input', (e) => {
      state.comboSearch = e.target.value;
      renderCombinationsList();
    });
    document.getElementById('comboSectionFilter').addEventListener('change', (e) => {
      state.comboSection = e.target.value;
      renderCombinationsList();
    });
    document.getElementById('btnRotateComboMapping').addEventListener('click', () => {
      rotateActiveColors();
      showToast('Farbrollen rotiert ↻');
    });

    // Copy CSS Variables
    document.getElementById('btnCopyCss').addEventListener('click', () => {
      const lines = [':root {'];
      state.slots.filter((s) => s.enabled).forEach((s) => {
        const c = getColorForSlot(s);
        lines.push(`  --color-${s.id}: ${c.hex}; /* ${c.name} (${c.kanji} / ${c.romaji}) */`);
      });
      lines.push('}');
      copyToClipboard(lines.join('\n'), 'CSS Variablen kopiert!');
    });

    // Copy Hex & Book Names Summary
    document.getElementById('btnCopyJson').addEventListener('click', () => {
      const lines = [`Sanzo Wada Vol. 2 Palette — ${state.activeComboLabel}`];
      state.slots.filter((s) => s.enabled).forEach((s) => {
        const c = getColorForSlot(s);
        lines.push(`${s.role}: ${c.name} (${c.hex}) [Chip #${c.chipNo}, ${c.kanji}]`);
      });
      copyToClipboard(lines.join('\n'), 'Farbnamen & Hex-Codes kopiert!');
    });
  }

  // ==========================================================================
  // INITIALIZE STUDIO
  // ==========================================================================
  function init() {
    function updateQuickFam(fam) {
      state.quickFamily = fam;
      renderFamilyBar('quickFamilyBar', fam, updateQuickFam);
      renderQuickSwatches();
    }
    renderFamilyBar('quickFamilyBar', state.quickFamily, updateQuickFam);

    function updateCatalogFam(fam) {
      state.catalogFamily = fam;
      renderFamilyBar('catalogFamilyBar', fam, updateCatalogFam);
      renderBookCatalog();
    }
    renderFamilyBar('catalogFamilyBar', state.catalogFamily, updateCatalogFam);

    renderSlots();
    renderQuickSwatches();
    renderBookCatalog();
    renderCombinationsList();
    renderFavorites();
    initEvents();
    applyLiveTheme();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
