const STORAGE_KEY = "lintendant_data_v1";

const DEFAULT_ZONES = [
  "Salle de bain",
  "Toilettes",
  "Réserve",
  "Buanderie",
  "Frigo",
  "Congélateur"
];

const DEFAULT_CATEGORIES = [
  "Beauté",
  "Entretien",
  "Frais",
  "Surgelé",
  "Conserves",
  "Viande",
  "Poisson"
];

function createDefaultState() {
  return {
    zones: [...DEFAULT_ZONES],
    categories: [...DEFAULT_CATEGORIES],
    produits: [],
    courses: []
  };
}

function normalizeProduct(p) {
  return {
    ...p,
    quantite: Math.max(0, Number(p.quantite) || 0),
    enCours: Math.max(0, Number(p.enCours) || 0),
    seuil: Math.max(0, Number(p.seuil) || 0),
    prix: Math.max(0, Number(p.prix) || 0),
    unite: p.unite || "unité(s)"
  };
}

let state = loadState();
let currentEditingProductId = null;
const expandedTileKeys = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    return {
      zones: Array.isArray(parsed.zones) && parsed.zones.length ? parsed.zones : [...DEFAULT_ZONES],
      categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : [...DEFAULT_CATEGORIES],
      produits: Array.isArray(parsed.produits) ? parsed.produits.map(normalizeProduct) : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : []
    };
  } catch (err) {
    console.error("Erreur lecture stockage local :", err);
    return createDefaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderAll();
}

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatPrice(val) {
  const num = Number(val) || 0;
  return `${num.toLocaleString("fr-FR")} XPF`;
}

/* L'alerte porte uniquement sur le stock en réserve, indépendamment des unités en cours d'utilisation */
function isLowStock(produit) {
  return Number(produit.quantite) <= Number(produit.seuil);
}

function getZoneName(zone) {
  return state.zones.includes(zone) ? zone : (state.zones[0] || "Non classé");
}

function getCategoryName(categorie) {
  return state.categories.includes(categorie) ? categorie : (state.categories[0] || "Non classé");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text ?? "");
  return div.innerHTML;
}

function toggleProductTile(context, productId) {
  const key = `${context}:${productId}`;
  if (expandedTileKeys.has(key)) {
    expandedTileKeys.delete(key);
  } else {
    expandedTileKeys.add(key);
  }
  renderDashboard();
  renderStock();
}

function renderCollapsibleProductTile(p, context) {
  const low = isLowStock(p);
  const inCourses = state.courses.some((c) => c.produitId === p.id);
  const isExpanded = expandedTileKeys.has(`${context}:${p.id}`);
  const stockQty = Number(p.quantite) || 0;
  const inUseQty = Number(p.enCours) || 0;
  const totalFoyer = Number((stockQty + inUseQty).toFixed(2));

  return `
    <article class="item-card product-tile ${low ? "is-low" : ""} ${isExpanded ? "is-expanded" : ""}">
      <button type="button" class="product-tile-header" data-toggle-tile="${context}" data-product-id="${p.id}" aria-expanded="${isExpanded}">
        <span class="product-tile-name">${escapeHtml(p.nom)}</span>
        <span class="product-tile-right">
          ${inUseQty > 0 ? `<span class="tag tag-inuse">${inUseQty} en cours</span>` : ""}
          ${low ? `<span class="tag tag-alert">Stock bas</span>` : ""}
          <span class="product-tile-chevron">&#9662;</span>
        </span>
      </button>

      <div class="product-tile-body">
        <div class="item-meta">
          <span class="tag tag-zone">${escapeHtml(getZoneName(p.zone))}</span>
          <span class="tag">${escapeHtml(getCategoryName(p.categorie))}</span>
          <span class="tag">${formatPrice(p.prix)}</span>
        </div>

        <div class="stock-counters-grid">
          <div class="stock-counter-box">
            <span class="stock-counter-label">En stock (réserve)</span>
            <span class="stock-counter-val">${stockQty} ${escapeHtml(p.unite)}</span>
            <span class="stock-counter-sub">Alerte &le; ${p.seuil}</span>
          </div>
          <div class="stock-counter-box">
            <span class="stock-counter-label">En cours d'utilisation</span>
            <span class="stock-counter-val">${inUseQty} ${escapeHtml(p.unite)}</span>
            <span class="stock-counter-sub">Total foyer : ${totalFoyer}</span>
          </div>
        </div>

        <div class="inuse-controls">
          <button type="button" class="btn btn-secondary btn-sm" data-open-from-stock="${p.id}" ${stockQty < 1 ? "disabled" : ""}>
            Entamer (-1 stock / +1 en cours)
          </button>
          ${inUseQty > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-finish-inuse="${p.id}">Terminé (-1 en cours)</button>` : ""}
        </div>

        <div class="item-actions">
          <div class="qty-stepper" title="Ajuster le stock en réserve">
            <button type="button" class="btn-qty" data-stock-delta="${p.id}" data-delta="-1" aria-label="Retirer 1 du stock">-</button>
            <span class="qty-value">${stockQty}</span>
            <button type="button" class="btn-qty" data-stock-delta="${p.id}" data-delta="1" aria-label="Ajouter 1 au stock">+</button>
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="btn btn-accent btn-sm" data-add-product-course="${p.id}">
              ${inCourses ? "+1 courses" : "+ Courses"}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-open-product="${p.id}">Fiche</button>
          </div>
        </div>
      </div>
    </article>
  `;
}

/* NAVIGATION ENTRE VUES */
function initNavigation() {
  const navButtons = document.querySelectorAll(".nav-btn");
  const views = document.querySelectorAll(".view");

  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.view;
      navButtons.forEach((b) => b.classList.toggle("active", b === btn));
      views.forEach((v) => v.classList.toggle("active", v.id === targetId));
    });
  });
}

/* MODALE FICHE PRODUIT */
const modalProduit = document.getElementById("modal-produit");
const formProduit = document.getElementById("form-produit");

function populateProductSelects(selectedZone, selectedCategory) {
  const zoneSelect = document.getElementById("produit-zone");
  const catSelect = document.getElementById("produit-categorie");

  zoneSelect.innerHTML = state.zones
    .map((z) => `<option value="${escapeHtml(z)}" ${z === selectedZone ? "selected" : ""}>${escapeHtml(z)}</option>`)
    .join("");

  catSelect.innerHTML = state.categories
    .map((c) => `<option value="${escapeHtml(c)}" ${c === selectedCategory ? "selected" : ""}>${escapeHtml(c)}</option>`)
    .join("");
}

function openProductModal(productId = null) {
  currentEditingProductId = productId;
  const btnDelete = document.getElementById("btn-supprimer-produit");
  const titleEl = document.getElementById("modal-produit-titre");

  if (productId) {
    const prod = state.produits.find((p) => p.id === productId);
    if (!prod) return;

    titleEl.textContent = "Fiche produit";
    document.getElementById("produit-id").value = prod.id;
    document.getElementById("produit-nom").value = prod.nom;
    populateProductSelects(getZoneName(prod.zone), getCategoryName(prod.categorie));
    document.getElementById("produit-quantite").value = prod.quantite;
    document.getElementById("produit-encours").value = prod.enCours || 0;
    document.getElementById("produit-unite").value = prod.unite || "unité(s)";
    document.getElementById("produit-seuil").value = prod.seuil;
    document.getElementById("produit-prix").value = prod.prix || 0;
    btnDelete.classList.remove("hidden");
  } else {
    titleEl.textContent = "Nouveau produit";
    formProduit.reset();
    document.getElementById("produit-id").value = "";
    populateProductSelects(state.zones[0] || "", state.categories[0] || "");
    document.getElementById("produit-quantite").value = 1;
    document.getElementById("produit-encours").value = 0;
    document.getElementById("produit-unite").value = "unité(s)";
    document.getElementById("produit-seuil").value = 1;
    document.getElementById("produit-prix").value = 0;
    btnDelete.classList.add("hidden");
  }

  modalProduit.showModal();
}

function saveProductFromForm(event) {
  event.preventDefault();

  const nom = document.getElementById("produit-nom").value.trim();
  if (!nom) return;

  const zone = document.getElementById("produit-zone").value;
  const categorie = document.getElementById("produit-categorie").value;
  const quantite = Math.max(0, Number(document.getElementById("produit-quantite").value) || 0);
  const enCours = Math.max(0, Number(document.getElementById("produit-encours").value) || 0);
  const unite = document.getElementById("produit-unite").value.trim() || "unité(s)";
  const seuil = Math.max(0, Number(document.getElementById("produit-seuil").value) || 0);
  const prix = Math.max(0, Number(document.getElementById("produit-prix").value) || 0);

  if (currentEditingProductId) {
    const idx = state.produits.findIndex((p) => p.id === currentEditingProductId);
    if (idx !== -1) {
      state.produits[idx] = {
        ...state.produits[idx],
        nom,
        zone,
        categorie,
        quantite,
        enCours,
        unite,
        seuil,
        prix,
        misAJourLe: new Date().toISOString()
      };
    }
  } else {
    state.produits.push({
      id: generateId("prod"),
      nom,
      zone,
      categorie,
      quantite,
      enCours,
      unite,
      seuil,
      prix,
      misAJourLe: new Date().toISOString()
    });
  }

  modalProduit.close();
  saveState();
}

function deleteCurrentProduct() {
  if (!currentEditingProductId) return;
  state.produits = state.produits.filter((p) => p.id !== currentEditingProductId);
  state.courses = state.courses.filter((c) => c.produitId !== currentEditingProductId);
  expandedTileKeys.delete(`dashboard:${currentEditingProductId}`);
  expandedTileKeys.delete(`stock:${currentEditingProductId}`);
  modalProduit.close();
  saveState();
}

/* STOCK, EN COURS D'UTILISATION & ALERTES */
function adjustStockQuantity(productId, delta) {
  const prod = state.produits.find((p) => p.id === productId);
  if (!prod) return;
  prod.quantite = Math.max(0, Number((Number(prod.quantite) + delta).toFixed(2)));
  prod.misAJourLe = new Date().toISOString();
  saveState();
}

function moveOneFromStockToInUse(productId) {
  const prod = state.produits.find((p) => p.id === productId);
  if (!prod || Number(prod.quantite) < 1) return;
  prod.quantite = Math.max(0, Number((Number(prod.quantite) - 1).toFixed(2)));
  prod.enCours = Number(((Number(prod.enCours) || 0) + 1).toFixed(2));
  prod.misAJourLe = new Date().toISOString();
  saveState();
}

function finishOneInUse(productId) {
  const prod = state.produits.find((p) => p.id === productId);
  if (!prod || Number(prod.enCours) <= 0) return;
  prod.enCours = Math.max(0, Number((Number(prod.enCours) - 1).toFixed(2)));
  prod.misAJourLe = new Date().toISOString();
  saveState();
}

function renderDashboard() {
  const lowProducts = state.produits.filter(isLowStock);
  const totalStockValue = state.produits.reduce(
    (sum, p) => sum + ((Number(p.quantite) || 0) + (Number(p.enCours) || 0)) * (Number(p.prix) || 0),
    0
  );

  document.getElementById("dashboard-stats").innerHTML = `
    <div class="stat-card">
      <span class="stat-label">Produits référencés</span>
      <span class="stat-value">${state.produits.length}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Alertes stock bas</span>
      <span class="stat-value alert">${lowProducts.length}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Articles en liste de courses</span>
      <span class="stat-value accent">${state.courses.length}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Valeur estimée du foyer</span>
      <span class="stat-value">${formatPrice(totalStockValue)}</span>
    </div>
  `;

  const alertContainer = document.getElementById("liste-alertes");
  if (!lowProducts.length) {
    alertContainer.innerHTML = `<div class="empty-state">Aucun produit en stock bas pour le moment.</div>`;
    return;
  }

  alertContainer.innerHTML = lowProducts
    .map((p) => renderCollapsibleProductTile(p, "dashboard"))
    .join("");
}

function renderStock() {
  const search = document.getElementById("filtre-recherche").value.trim().toLowerCase();
  const zoneFilter = document.getElementById("filtre-zone").value;
  const catFilter = document.getElementById("filtre-categorie").value;
  const etatFilter = document.getElementById("filtre-etat").value;

  const filtered = state.produits.filter((p) => {
    const matchesSearch = !search || p.nom.toLowerCase().includes(search);
    const matchesZone = !zoneFilter || getZoneName(p.zone) === zoneFilter;
    const matchesCat = !catFilter || getCategoryName(p.categorie) === catFilter;
    const low = isLowStock(p);
    const matchesEtat = !etatFilter || (etatFilter === "bas" && low) || (etatFilter === "ok" && !low);
    return matchesSearch && matchesZone && matchesCat && matchesEtat;
  });

  const listEl = document.getElementById("liste-produits");
  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state">Aucun produit ne correspond aux filtres sélectionnés.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((p) => renderCollapsibleProductTile(p, "stock"))
    .join("");
}

/* LISTE DE COURSES */
function addProductToCourses(productId, qtyToAdd = 1) {
  const prod = state.produits.find((p) => p.id === productId);
  if (!prod) return;

  const existing = state.courses.find((c) => c.produitId === productId);
  if (existing) {
    existing.quantite = Math.max(1, Number(existing.quantite) + Number(qtyToAdd || 1));
  } else {
    state.courses.push({
      id: generateId("crs"),
      produitId: prod.id,
      libelle: prod.nom,
      zone: getZoneName(prod.zone),
      categorie: getCategoryName(prod.categorie),
      prixUnitaire: Number(prod.prix) || 0,
      quantite: Math.max(1, Number(qtyToAdd) || 1),
      coche: false
    });
  }
  saveState();
}

function addFreeItemToCourses(libelle) {
  const clean = libelle.trim();
  if (!clean) return;

  const existing = state.courses.find((c) => !c.produitId && c.libelle.toLowerCase() === clean.toLowerCase());
  if (existing) {
    existing.quantite += 1;
  } else {
    state.courses.push({
      id: generateId("crs"),
      produitId: null,
      libelle: clean,
      zone: state.zones[0] || "Divers",
      categorie: "Article libre",
      prixUnitaire: 0,
      quantite: 1,
      coche: false
    });
  }
  saveState();
}

function adjustCourseQty(courseId, delta) {
  const item = state.courses.find((c) => c.id === courseId);
  if (!item) return;
  const nextQty = Number(item.quantite) + delta;
  if (nextQty <= 0) {
    state.courses = state.courses.filter((c) => c.id !== courseId);
  } else {
    item.quantite = nextQty;
  }
  saveState();
}

function toggleCourseChecked(courseId) {
  const item = state.courses.find((c) => c.id === courseId);
  if (!item) return;
  item.coche = !item.coche;
  saveState();
}

function removeCourseItem(courseId) {
  state.courses = state.courses.filter((c) => c.id !== courseId);
  saveState();
}

function validateCheckedCourses() {
  const checkedItems = state.courses.filter((c) => c.coche);
  if (!checkedItems.length) {
    alert("Coche au moins un article acheté avant de valider.");
    return;
  }

  checkedItems.forEach((item) => {
    if (item.produitId) {
      const prod = state.produits.find((p) => p.id === item.produitId);
      if (prod) {
        prod.quantite = Number((Number(prod.quantite) + Number(item.quantite)).toFixed(2));
        prod.misAJourLe = new Date().toISOString();
      }
    }
  });

  state.courses = state.courses.filter((c) => !c.coche);
  saveState();
}

function renderCourses() {
  const selectProd = document.getElementById("select-produit-course");
  const currentVal = selectProd.value;
  selectProd.innerHTML =
    `<option value="">Ajouter depuis la liste globale des produits...</option>` +
    state.produits
      .map((p) => `<option value="${p.id}">${escapeHtml(p.nom)} (${escapeHtml(getZoneName(p.zone))} — stock: ${p.quantite} | en cours: ${p.enCours || 0})</option>`)
      .join("");
  selectProd.value = currentVal;

  const totalEstime = state.courses.reduce(
    (sum, item) => sum + (Number(item.quantite) || 1) * (Number(item.prixUnitaire) || 0),
    0
  );
  document.getElementById("total-estime-courses").textContent =
    totalEstime > 0 ? `(${formatPrice(totalEstime)})` : "";

  const listEl = document.getElementById("liste-courses");
  if (!state.courses.length) {
    listEl.innerHTML = `<div class="empty-state">Ta liste de courses est vide. Ajoute des produits depuis l'inventaire, les alertes ou une fiche produit.</div>`;
    return;
  }

  listEl.innerHTML = state.courses
    .map((item) => {
      const lineTotal = (Number(item.quantite) || 1) * (Number(item.prixUnitaire) || 0);
      return `
        <article class="item-card ${item.coche ? "is-checked" : ""}">
          <div>
            <div class="item-top">
              <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;">
                <input type="checkbox" data-toggle-course="${item.id}" ${item.coche ? "checked" : ""}>
                <span class="item-title" ${item.produitId ? `data-open-product="${item.produitId}"` : ""}>${escapeHtml(item.libelle)}</span>
              </label>
              <button type="button" class="btn-icon" data-remove-course="${item.id}" title="Retirer de la liste">&times;</button>
            </div>
            <div class="item-meta">
              <span class="tag tag-zone">${escapeHtml(item.zone)}</span>
              <span class="tag">${escapeHtml(item.categorie)}</span>
              ${lineTotal > 0 ? `<span class="tag">${formatPrice(lineTotal)}</span>` : ""}
            </div>
          </div>
          <div class="item-actions">
            <span style="font-size:0.85rem;color:var(--text-muted);">Quantité à acheter :</span>
            <div class="qty-stepper">
              <button type="button" class="btn-qty" data-course-delta="${item.id}" data-delta="-1" aria-label="Diminuer quantité">-</button>
              <span class="qty-value">${item.quantite}</span>
              <button type="button" class="btn-qty" data-course-delta="${item.id}" data-delta="1" aria-label="Augmenter quantité">+</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

/* PARAMÈTRES (ZONES & CATÉGORIES ÉVOLUTIVES) */
function renderFiltersAndParams() {
  const zoneFilter = document.getElementById("filtre-zone");
  const catFilter = document.getElementById("filtre-categorie");
  const prevZone = zoneFilter.value;
  const prevCat = catFilter.value;

  zoneFilter.innerHTML =
    `<option value="">Toutes les zones</option>` +
    state.zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z)}</option>`).join("");
  zoneFilter.value = state.zones.includes(prevZone) ? prevZone : "";

  catFilter.innerHTML =
    `<option value="">Toutes les catégories</option>` +
    state.categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  catFilter.value = state.categories.includes(prevCat) ? prevCat : "";

  document.getElementById("liste-zones-param").innerHTML = state.zones
    .map(
      (z, index) => `
      <li class="param-item">
        <span>${escapeHtml(z)}</span>
        ${state.zones.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" data-delete-zone="${index}">Supprimer</button>` : ""}
      </li>
    `
    )
    .join("");

  document.getElementById("liste-categories-param").innerHTML = state.categories
    .map(
      (c, index) => `
      <li class="param-item">
        <span>${escapeHtml(c)}</span>
        ${state.categories.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" data-delete-category="${index}">Supprimer</button>` : ""}
      </li>
    `
    )
    .join("");
}

function renderBadges() {
  const lowCount = state.produits.filter(isLowStock).length;
  const coursesCount = state.courses.reduce((sum, item) => sum + (Number(item.quantite) || 1), 0);

  document.getElementById("badge-alertes").textContent = lowCount;
  document.getElementById("badge-stock").textContent = state.produits.length;
  document.getElementById("badge-courses").textContent = coursesCount;
}

function renderAll() {
  renderBadges();
  renderFiltersAndParams();
  renderDashboard();
  renderStock();
  renderCourses();
}

/* IMPORT / EXPORT JSON */
function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lintendant-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importJsonFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== "object") throw new Error("Format invalide");
      state = {
        zones: Array.isArray(parsed.zones) && parsed.zones.length ? parsed.zones : [...DEFAULT_ZONES],
        categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : [...DEFAULT_CATEGORIES],
        produits: Array.isArray(parsed.produits) ? parsed.produits.map(normalizeProduct) : [],
        courses: Array.isArray(parsed.courses) ? parsed.courses : []
      };
      saveState();
      alert("Sauvegarde importée avec succès.");
    } catch (err) {
      alert("Impossible d'importer ce fichier JSON.");
    }
  };
  reader.readAsText(file);
}

/* ÉVÉNEMENTS GLOBAUX */
function bindEvents() {
  document.getElementById("btn-nouveau-produit").addEventListener("click", () => openProductModal(null));
  document.getElementById("btn-fermer-modal").addEventListener("click", () => modalProduit.close());
  formProduit.addEventListener("submit", saveProductFromForm);
  document.getElementById("btn-supprimer-produit").addEventListener("click", deleteCurrentProduct);

  document.getElementById("btn-fiche-vers-courses").addEventListener("click", () => {
    if (currentEditingProductId) {
      addProductToCourses(currentEditingProductId, 1);
      modalProduit.close();
    } else {
      alert("Enregistre d'abord le produit pour l'ajouter à la liste de courses.");
    }
  });

  document.getElementById("btn-tout-courses").addEventListener("click", () => {
    const lowProducts = state.produits.filter(isLowStock);
    lowProducts.forEach((p) => addProductToCourses(p.id, 1));
  });

  ["filtre-recherche", "filtre-zone", "filtre-categorie", "filtre-etat"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderStock);
    document.getElementById(id).addEventListener("change", renderStock);
  });

  document.getElementById("btn-ajouter-depuis-liste").addEventListener("click", () => {
    const prodId = document.getElementById("select-produit-course").value;
    if (prodId) addProductToCourses(prodId, 1);
  });

  document.getElementById("btn-ajouter-libre").addEventListener("click", () => {
    const input = document.getElementById("input-course-libre");
    if (input.value.trim()) {
      addFreeItemToCourses(input.value);
      input.value = "";
    }
  });

  document.getElementById("btn-valider-courses").addEventListener("click", validateCheckedCourses);

  document.getElementById("form-ajout-zone").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("input-nouvelle-zone");
    const val = input.value.trim();
    if (val && !state.zones.includes(val)) {
      state.zones.push(val);
      input.value = "";
      saveState();
    }
  });

  document.getElementById("form-ajout-categorie").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("input-nouvelle-categorie");
    const val = input.value.trim();
    if (val && !state.categories.includes(val)) {
      state.categories.push(val);
      input.value = "";
      saveState();
    }
  });

  document.getElementById("btn-export-json").addEventListener("click", exportJson);
  document.getElementById("input-import-json").addEventListener("change", (e) => {
    importJsonFile(e.target.files[0]);
    e.target.value = "";
  });

  document.addEventListener("click", (e) => {
    const toggleTileBtn = e.target.closest("[data-toggle-tile]");
    if (toggleTileBtn) {
      toggleProductTile(toggleTileBtn.dataset.toggleTile, toggleTileBtn.dataset.productId);
      return;
    }

    const openFromStockBtn = e.target.closest("[data-open-from-stock]");
    if (openFromStockBtn) {
      moveOneFromStockToInUse(openFromStockBtn.dataset.openFromStock);
      return;
    }

    const finishInUseBtn = e.target.closest("[data-finish-inuse]");
    if (finishInUseBtn) {
      finishOneInUse(finishInUseBtn.dataset.finishInuse);
      return;
    }

    const openProdBtn = e.target.closest("[data-open-product]");
    if (openProdBtn) {
      openProductModal(openProdBtn.dataset.openProduct);
      return;
    }

    const addProdCourseBtn = e.target.closest("[data-add-product-course]");
    if (addProdCourseBtn) {
      addProductToCourses(addProdCourseBtn.dataset.addProductCourse, 1);
      return;
    }

    const stockDeltaBtn = e.target.closest("[data-stock-delta]");
    if (stockDeltaBtn) {
      adjustStockQuantity(stockDeltaBtn.dataset.stockDelta, Number(stockDeltaBtn.dataset.delta));
      return;
    }

    const courseDeltaBtn = e.target.closest("[data-course-delta]");
    if (courseDeltaBtn) {
      adjustCourseQty(courseDeltaBtn.dataset.courseDelta, Number(courseDeltaBtn.dataset.delta));
      return;
    }

    const removeCourseBtn = e.target.closest("[data-remove-course]");
    if (removeCourseBtn) {
      removeCourseItem(removeCourseBtn.dataset.removeCourse);
      return;
    }

    const delZoneBtn = e.target.closest("[data-delete-zone]");
    if (delZoneBtn) {
      const idx = Number(delZoneBtn.dataset.deleteZone);
      if (state.zones.length > 1) {
        state.zones.splice(idx, 1);
        saveState();
      }
      return;
    }

    const delCatBtn = e.target.closest("[data-delete-category]");
    if (delCatBtn) {
      const idx = Number(delCatBtn.dataset.deleteCategory);
      if (state.categories.length > 1) {
        state.categories.splice(idx, 1);
        saveState();
      }
    }
  });

  document.addEventListener("change", (e) => {
    const toggleCourseEl = e.target.closest("[data-toggle-course]");
    if (toggleCourseEl) {
      toggleCourseChecked(toggleCourseEl.dataset.toggleCourse);
    }
  });
}

initNavigation();
bindEvents();
renderAll();
