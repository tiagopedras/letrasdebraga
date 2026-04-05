/* ===================================================
   Letras de Braga — Main Application Script
   =================================================== */

const CELL = 24;       // grid cell size in px
const MIN_MARGIN = 40; // minimum side margin in px

/* ---- State ---- */
let activeFilters = {};
let currentLogos = [];
let resizeTimer = null;

/* ---- DOM refs ---- */
const grid = document.getElementById('logo-grid');
const filtersContainer = document.getElementById('filters-container');
const modal = document.getElementById('modal');
const modalOverlay = document.getElementById('modal-overlay');
const modalClose = document.getElementById('modal-close');
const modalName = document.getElementById('modal-name');
const modalDescription = document.getElementById('modal-description');
const modalParams = document.getElementById('modal-params');
const modalLogoImg = document.getElementById('modal-logo-img');

/* ===================================================
   GRID PACKING
   =================================================== */

class GridPacker {
  constructor(cols) {
    this.cols = cols;
    this.rows = []; // sparse 2D: rows[r][c] = true
  }

  _occupied(c, r) {
    return !!(this.rows[r] && this.rows[r][c]);
  }

  canFit(c, r, w, h) {
    if (c < 0 || c + w > this.cols) return false;
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        if (this._occupied(c + dc, r + dr)) return false;
      }
    }
    return true;
  }

  place(c, r, w, h) {
    for (let dr = 0; dr < h; dr++) {
      if (!this.rows[r + dr]) this.rows[r + dr] = {};
      for (let dc = 0; dc < w; dc++) {
        this.rows[r + dr][c + dc] = true;
      }
    }
  }

  findPosition(w, h) {
    // Search row by row, left to right
    for (let r = 0; ; r++) {
      for (let c = 0; c <= this.cols - w; c++) {
        if (this.canFit(c, r, w, h)) return { c, r };
      }
    }
  }

  get maxRow() {
    return this.rows.length;
  }
}

function packLogos(logos, availableWidth) {
  const cols = Math.floor(availableWidth / CELL);
  if (cols <= 0) return { positions: [], cols: 1, totalRows: 0 };

  const packer = new GridPacker(cols);
  const positions = [];

  for (const logo of logos) {
    // Clamp logo width to available columns
    const w = Math.min(logo.gridWidth, cols);
    const h = logo.gridHeight;
    const { c, r } = packer.findPosition(w, h);
    packer.place(c, r, w, h);
    positions.push({ logo, c, r, w, h });
  }

  return { positions, cols, totalRows: packer.maxRow };
}

/* ===================================================
   FILTERS
   =================================================== */

function buildFilterOptions() {
  const { filters, logos } = LOGOS_DATA;

  // Reset active filters
  activeFilters = {};
  filters.forEach(f => { activeFilters[f.key] = ''; });

  filtersContainer.innerHTML = '';

  filters.forEach(filterDef => {
    // Collect unique non-empty values
    const values = [...new Set(
      logos.map(l => l[filterDef.key]).filter(v => v && v.trim())
    )].sort();

    const group = document.createElement('div');
    group.className = 'filter-group';

    const label = document.createElement('label');
    label.textContent = filterDef.label;
    label.setAttribute('for', `filter-${filterDef.key}`);

    const select = document.createElement('select');
    select.className = 'filter-select';
    select.id = `filter-${filterDef.key}`;
    select.setAttribute('data-key', filterDef.key);

    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = `Todos`;
    select.appendChild(allOption);

    values.forEach(val => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = val;
      select.appendChild(opt);
    });

    select.addEventListener('change', () => {
      activeFilters[filterDef.key] = select.value;
      applyFilters();
    });

    group.appendChild(label);
    group.appendChild(select);
    filtersContainer.appendChild(group);
  });
}

function getFilteredLogos() {
  return LOGOS_DATA.logos.filter(logo => {
    return Object.entries(activeFilters).every(([key, val]) => {
      if (!val) return true;
      return logo[key] === val;
    });
  });
}

function applyFilters() {
  currentLogos = getFilteredLogos();
  renderGrid(true);
}

/* ===================================================
   RENDERING
   =================================================== */

function computeLayout() {
  const viewportWidth = window.innerWidth;
  const availableWidth = viewportWidth - 2 * MIN_MARGIN;
  const cols = Math.max(1, Math.floor(availableWidth / CELL));
  const gridWidth = cols * CELL;
  const margin = Math.max(MIN_MARGIN, (viewportWidth - gridWidth) / 2);
  return { availableWidth: gridWidth, margin, cols };
}

function renderGrid(animate = false) {
  const { availableWidth, margin } = computeLayout();
  const { positions, totalRows } = packLogos(currentLogos, availableWidth);

  // Size the grid container
  const gridHeight = Math.max(totalRows * CELL, 200);
  grid.style.width = availableWidth + 'px';
  grid.style.marginLeft = margin + 'px';
  grid.style.marginRight = margin + 'px';
  grid.style.height = gridHeight + 'px';

  // Get existing logo elements
  const existingEls = {};
  grid.querySelectorAll('.logo-item').forEach(el => {
    existingEls[el.dataset.id] = el;
  });

  // Determine which IDs should be shown
  const shownIds = new Set(positions.map(p => p.logo.id));

  // Hide logos that are filtered out
  Object.entries(existingEls).forEach(([id, el]) => {
    if (!shownIds.has(id)) {
      el.classList.add('is-hidden');
      // Remove after transition
      el.addEventListener('transitionend', () => el.remove(), { once: true });
      setTimeout(() => { if (el.parentNode) el.remove(); }, 400);
    }
  });

  // Place / update logos
  positions.forEach(({ logo, c, r, w, h }, idx) => {
    const left = c * CELL;
    const top = r * CELL;
    const width = w * CELL;
    const height = h * CELL;

    let el = existingEls[logo.id];

    if (el) {
      // Existing element — move it
      el.classList.remove('is-hidden');
      el.style.left = left + 'px';
      el.style.top = top + 'px';
      el.style.width = width + 'px';
      el.style.height = height + 'px';
    } else {
      // New element
      el = document.createElement('div');
      el.className = 'logo-item';
      el.dataset.id = logo.id;

      const img = document.createElement('img');
      img.src = logo.image;
      img.alt = logo.name;
      img.loading = 'lazy';
      el.appendChild(img);

      el.style.left = left + 'px';
      el.style.top = top + 'px';
      el.style.width = width + 'px';
      el.style.height = height + 'px';

      if (animate) {
        el.style.opacity = '0';
        el.style.transform = 'scale(0.88)';
        el.style.transition = 'none';
        grid.appendChild(el);

        const delay = Math.min(idx * 30, 300);
        requestAnimationFrame(() => {
          setTimeout(() => {
            el.style.transition = '';
            el.classList.add('is-appearing');
          }, delay);
        });
      } else {
        grid.appendChild(el);
      }

      el.addEventListener('click', () => openModal(logo, el));
    }
  });

  // Empty state
  let emptyEl = grid.querySelector('.grid-empty');
  if (positions.length === 0) {
    if (!emptyEl) {
      emptyEl = document.createElement('div');
      emptyEl.className = 'grid-empty';
      emptyEl.textContent = 'Nenhum resultado para os filtros seleccionados.';
      grid.style.height = '200px';
    }
    grid.appendChild(emptyEl);
  } else {
    if (emptyEl) emptyEl.remove();
  }
}

/* ===================================================
   MODAL
   =================================================== */

function openModal(logo, triggerEl) {
  // Zoom animation on the grid item
  if (triggerEl) {
    triggerEl.classList.add('is-zooming');
    setTimeout(() => triggerEl.classList.remove('is-zooming'), 300);
  }

  // Populate modal
  modalName.textContent = logo.name;
  modalDescription.textContent = logo.description || '';
  modalLogoImg.src = logo.image;
  modalLogoImg.alt = logo.name;

  // Params
  modalParams.innerHTML = '';
  LOGOS_DATA.filters.forEach(filterDef => {
    const val = logo[filterDef.key];
    const dt = document.createElement('dt');
    dt.textContent = filterDef.label;
    const dd = document.createElement('dd');
    dd.textContent = val || '';
    modalParams.appendChild(dt);
    modalParams.appendChild(dd);
  });

  // Open
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modalClose.focus();
  });
}

function closeModal() {
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* ===================================================
   EVENT LISTENERS
   =================================================== */

modalOverlay.addEventListener('click', closeModal);
modalClose.addEventListener('click', closeModal);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
});

window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    renderGrid(false);
  }, 120);
});

/* ===================================================
   INIT
   =================================================== */

function init() {
  currentLogos = LOGOS_DATA.logos;
  buildFilterOptions();
  renderGrid(false);
}

document.addEventListener('DOMContentLoaded', init);
