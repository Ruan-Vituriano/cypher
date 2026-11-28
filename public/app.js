const state = {
  activeTab: "collaborators",
  bridgesRows: [],
};

const STAT_LABELS = {
  Artist: "Artistas",
  Track: "Músicas",
  Genre: "Estilos musicais",
  PERFORMED: "Participações em faixas",
};

const el = {
  status: document.getElementById("service-status"),
  refreshBtn: document.getElementById("refresh-btn"),
  statsBar: document.getElementById("stats-bar"),
  alert: document.getElementById("global-alert"),
  tabs: [...document.querySelectorAll(".tab")],
  panels: {
    collaborators: document.getElementById("panel-collaborators"),
    bridges: document.getElementById("panel-bridges"),
    discovery: document.getElementById("panel-discovery"),
    playlist: document.getElementById("panel-playlist"),
  },
  collaboratorsResults: document.getElementById("collaborators-results"),
  bridgesFilter: document.getElementById("bridges-filter"),
  bridgesResults: document.getElementById("bridges-results"),
  discoveryForm: document.getElementById("discovery-form"),
  discoveryInput: document.getElementById("discovery-input"),
  suggestions: document.getElementById("artist-suggestions"),
  discoveryGraph: document.getElementById("discovery-graph"),
  discoveryResults: document.getElementById("discovery-results"),
  playlistMode: document.getElementById("playlist-mode"),
  playlistGenre: document.getElementById("playlist-genre"),
  playlistResults: document.getElementById("playlist-results"),
};

/**
 * Busca dados da API e trata mensagens de erro de forma amigável.
 * @param {string} url
 */
async function apiGet(url) {
  const response = await fetch(url);
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Não foi possível carregar as informações.");
  }
  return payload;
}

function showAlert(message) {
  if (!message) {
    el.alert.classList.add("hidden");
    el.alert.textContent = "";
    return;
  }
  el.alert.textContent = message;
  el.alert.classList.remove("hidden");
}

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function formatGenreLabel(slug) {
  return String(slug || "")
    .split("-")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

function createTable(headers, rows, renderCell) {
  if (rows.length === 0) {
    return createEl("div", "empty-state", "Nenhum resultado encontrado para essa busca.");
  }

  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const h of headers) {
    headRow.appendChild(createEl("th", "", h));
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    headers.forEach((_, colIdx) => {
      const td = document.createElement("td");
      const content = renderCell(row, colIdx, index);
      if (content instanceof Node) {
        td.appendChild(content);
      } else {
        td.textContent = String(content ?? "");
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  return table;
}

function createArtistLink(artistName) {
  const btn = createEl("button", "link-btn", artistName);
  btn.type = "button";
  btn.title = `Descobrir artistas parecidos com ${artistName}`;
  btn.addEventListener("click", () => {
    el.discoveryInput.value = artistName;
    switchTab("discovery");
    loadDiscovery(artistName);
  });
  return btn;
}

function createMeter(value, max = 1, suffix = "") {
  const numeric = Number(value) || 0;
  const pct = Math.max(0, Math.min(100, (numeric / max) * 100));
  const wrap = createEl("div", "meter");
  const track = createEl("div", "meter-track");
  const fill = createEl("div", "meter-fill");
  fill.style.width = `${pct.toFixed(1)}%`;
  track.appendChild(fill);
  wrap.appendChild(track);
  const label = max === 1 ? `${Math.round(pct)}%` : `${Math.round(numeric)}${suffix}`;
  wrap.appendChild(createEl("span", "", label));
  return wrap;
}

function createBadges(items, formatter = (v) => v) {
  const wrap = createEl("div", "badges");
  for (const item of items || []) {
    wrap.appendChild(createEl("span", "badge", formatter(item)));
  }
  return wrap;
}

async function loadStatusAndStats() {
  try {
    const [, { stats }, { genres }] = await Promise.all([
      apiGet("/api/health"),
      apiGet("/api/stats"),
      apiGet("/api/genres"),
    ]);

    el.status.className = "status-pill status-ok";
    el.status.textContent = "Catálogo pronto";
    showAlert("");

    const visibleStats = stats.filter((item) => Boolean(STAT_LABELS[item.entity]));
    el.statsBar.replaceChildren(
      ...visibleStats.map((item) => {
        const card = createEl("div", "stat-card");
        card.appendChild(createEl("div", "stat-label", STAT_LABELS[item.entity]));
        card.appendChild(
          createEl("div", "stat-value", Number(item.total).toLocaleString("pt-BR"))
        );
        return card;
      })
    );

    const hasData = stats.some((item) => item.entity === "Track" && Number(item.total) > 0);
    if (!hasData) {
      showAlert("O catálogo ainda está vazio. Aguarde a carga inicial das músicas.");
    }

    if (genres.length > 0) {
      const current = el.playlistGenre.value || "pop";
      el.playlistGenre.replaceChildren(
        ...genres.map((g) => {
          const opt = createEl("option", "", formatGenreLabel(g));
          opt.value = g;
          return opt;
        })
      );
      el.playlistGenre.value = genres.includes(current) ? current : genres[0];
    }
    return true;
  } catch (error) {
    el.status.className = "status-pill status-error";
    el.status.textContent = "Catálogo indisponível";
    el.statsBar.replaceChildren();
    showAlert(error.message);
    return false;
  }
}

async function loadCollaborators() {
  const { rows } = await apiGet("/api/queries/collaborators");
  const maxFeats = rows.reduce((acc, r) => Math.max(acc, Number(r.feat_tracks) || 0), 1);

  const table = createTable(
    ["#", "Artista", "Músicas em parceria", "Parceiros diferentes"],
    rows,
    (row, col, index) => {
      if (col === 0) return index + 1;
      if (col === 1) return createArtistLink(row.artist);
      if (col === 2) return createMeter(row.feat_tracks, maxFeats);
      return row.distinct_partners;
    }
  );
  el.collaboratorsResults.replaceChildren(table);
}

function renderBridges() {
  const filter = el.bridgesFilter.value.trim().toLowerCase();
  const filtered = filter
    ? state.bridgesRows.filter(
        (r) =>
          r.artist.toLowerCase().includes(filter) ||
          (r.genres || []).some(
            (g) =>
              g.toLowerCase().includes(filter) ||
              formatGenreLabel(g).toLowerCase().includes(filter)
          )
      )
    : state.bridgesRows;

  const table = createTable(
    ["#", "Artista", "Qtd. de estilos", "Estilos musicais"],
    filtered,
    (row, col, index) => {
      if (col === 0) return index + 1;
      if (col === 1) return createArtistLink(row.artist);
      if (col === 2) return row.genre_count;
      return createBadges(row.genres, formatGenreLabel);
    }
  );
  el.bridgesResults.replaceChildren(table);
}

async function loadBridges() {
  const { rows } = await apiGet("/api/queries/genre-bridges");
  state.bridgesRows = rows;
  renderBridges();
}

/**
 * Desenha o mapa visual de conexões musicais entre o artista escolhido,
 * seus parceiros diretos e os artistas sugeridos.
 */
function renderDiscoverySvg(graph) {
  const svg = el.discoveryGraph;
  const ns = "http://www.w3.org/2000/svg";
  svg.replaceChildren();

  if (!graph || graph.nodes.length === 0) {
    const txt = document.createElementNS(ns, "text");
    txt.setAttribute("x", "340");
    txt.setAttribute("y", "210");
    txt.setAttribute("text-anchor", "middle");
    txt.setAttribute("fill", "#93a4b8");
    txt.setAttribute("font-size", "14");
    txt.textContent = "Nenhuma sugestão encontrada para este artista.";
    svg.appendChild(txt);
    return;
  }

  const cx = 340;
  const cy = 210;
  const positions = new Map();

  const targets = graph.nodes.filter((n) => n.role === "target");
  const partners = graph.nodes.filter((n) => n.role === "partner");
  const recommended = graph.nodes.filter((n) => n.role === "recommended");

  targets.forEach((n) => positions.set(n.id, { x: cx, y: cy }));

  const placeRing = (items, radius, offsetAngle = 0) => {
    items.forEach((item, i) => {
      const angle = offsetAngle + (2 * Math.PI * i) / Math.max(items.length, 1);
      positions.set(item.id, {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      });
    });
  };

  placeRing(partners, 95, -Math.PI / 2);
  placeRing(recommended, 175, -Math.PI / 3);

  for (const edge of graph.edges) {
    const p1 = positions.get(edge.source);
    const p2 = positions.get(edge.target);
    if (!p1 || !p2) continue;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", p1.x);
    line.setAttribute("y1", p1.y);
    line.setAttribute("x2", p2.x);
    line.setAttribute("y2", p2.y);
    line.setAttribute("stroke", "#2e4159");
    line.setAttribute("stroke-width", "1.4");
    svg.appendChild(line);
  }

  const colors = {
    target: "#1db954",
    partner: "#38bdf8",
    recommended: "#f59e0b",
  };

  const roleLabels = {
    target: "Artista escolhido",
    partner: "Parceiro direto",
    recommended: "Sugestão para você",
  };

  for (const node of graph.nodes) {
    const pos = positions.get(node.id);
    if (!pos) continue;

    const g = document.createElementNS(ns, "g");
    g.style.cursor = "pointer";
    g.addEventListener("click", () => {
      el.discoveryInput.value = node.id;
      loadDiscovery(node.id);
    });

    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", pos.x);
    circle.setAttribute("cy", pos.y);
    circle.setAttribute("r", node.role === "target" ? "14" : node.role === "partner" ? "9" : "7");
    circle.setAttribute("fill", colors[node.role] || "#93a4b8");
    circle.setAttribute("stroke", "#0b0f14");
    circle.setAttribute("stroke-width", "2");

    const title = document.createElementNS(ns, "title");
    title.textContent = `${node.label} — ${roleLabels[node.role] || "Artista"}`;
    g.appendChild(title);
    g.appendChild(circle);

    const label = document.createElementNS(ns, "text");
    label.setAttribute("x", pos.x);
    label.setAttribute("y", pos.y + (node.role === "target" ? 26 : 19));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("fill", "#e8eef5");
    label.setAttribute("font-size", node.role === "target" ? "12" : "10");
    label.textContent = node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label;
    g.appendChild(label);

    svg.appendChild(g);
  }
}

async function loadDiscovery(artistName = el.discoveryInput.value.trim() || "Coldplay") {
  const { rows, graph } = await apiGet(
    `/api/queries/discovery?artist=${encodeURIComponent(artistName)}`
  );
  renderDiscoverySvg(graph);

  const table = createTable(
    ["#", "Artista sugerido", "Parceiros em comum", "Por meio de"],
    rows,
    (row, col, index) => {
      if (col === 0) return index + 1;
      if (col === 1) return createArtistLink(row.recommended_artist);
      if (col === 2) return row.shared_partners_count;
      return createBadges(row.via_partners);
    }
  );
  el.discoveryResults.replaceChildren(table);
}

async function loadPlaylist() {
  const mode = el.playlistMode.value;
  const genre = el.playlistGenre.value || "pop";
  el.playlistGenre.classList.toggle("hidden", mode === "grouped");

  const { rows } = await apiGet(
    `/api/queries/playlist?mode=${encodeURIComponent(mode)}&genre=${encodeURIComponent(genre)}`
  );

  if (mode === "grouped") {
    const table = createTable(
      ["Estilo", "Músicas encontradas", "Mais dançantes"],
      rows,
      (row, col) => {
        if (col === 0) return createEl("span", "badge", formatGenreLabel(row.genre));
        if (col === 1) return row.matching_tracks_count;
        const list = createEl("div", "badges");
        for (const t of (row.top_danceable_tracks || []).slice(0, 5)) {
          const dancePct = Math.round((Number(t.danceability) || 0) * 100);
          list.appendChild(createEl("span", "badge", `${t.track_name} (${dancePct}% dançante)`));
        }
        return list;
      }
    );
    el.playlistResults.replaceChildren(table);
    return;
  }

  const table = createTable(
    ["#", "Música", "Artistas", "Popularidade", "Energia", "Ritmo dançante"],
    rows,
    (row, col, index) => {
      if (col === 0) return index + 1;
      if (col === 1) return row.track_name;
      if (col === 2) return (row.artists || []).join(", ");
      if (col === 3) return createMeter(row.popularity, 100, "/100");
      if (col === 4) return createMeter(row.energy, 1);
      return createMeter(row.danceability, 1);
    }
  );
  el.playlistResults.replaceChildren(table);
}

async function loadActiveTab() {
  try {
    if (state.activeTab === "collaborators") await loadCollaborators();
    else if (state.activeTab === "bridges") await loadBridges();
    else if (state.activeTab === "discovery") await loadDiscovery();
    else if (state.activeTab === "playlist") await loadPlaylist();
  } catch (error) {
    showAlert(error.message);
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  el.tabs.forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === tabName));
  Object.entries(el.panels).forEach(([key, panel]) =>
    panel.classList.toggle("active", key === tabName)
  );
  loadActiveTab();
}

function setupAutocomplete() {
  let timer = null;

  el.discoveryInput.addEventListener("input", () => {
    clearTimeout(timer);
    const q = el.discoveryInput.value.trim();
    if (q.length < 2) {
      el.suggestions.classList.add("hidden");
      return;
    }
    timer = setTimeout(async () => {
      try {
        const { artists } = await apiGet(`/api/artists/search?q=${encodeURIComponent(q)}`);
        if (artists.length === 0) {
          el.suggestions.classList.add("hidden");
          return;
        }
        el.suggestions.replaceChildren(
          ...artists.map((name) => {
            const li = createEl("li", "", name);
            li.addEventListener("click", () => {
              el.discoveryInput.value = name;
              el.suggestions.classList.add("hidden");
              loadDiscovery(name);
            });
            return li;
          })
        );
        el.suggestions.classList.remove("hidden");
      } catch {
        el.suggestions.classList.add("hidden");
      }
    }, 200);
  });

  document.addEventListener("click", (event) => {
    if (!el.discoveryForm.contains(event.target)) {
      el.suggestions.classList.add("hidden");
    }
  });
}

function bindEvents() {
  el.tabs.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.refreshBtn.addEventListener("click", async () => {
    const ok = await loadStatusAndStats();
    if (ok) await loadActiveTab();
  });

  el.bridgesFilter.addEventListener("input", renderBridges);

  el.discoveryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    el.suggestions.classList.add("hidden");
    loadDiscovery();
  });

  document.querySelectorAll(".preset-artist").forEach((btn) => {
    btn.addEventListener("click", () => {
      el.discoveryInput.value = btn.dataset.artist;
      loadDiscovery(btn.dataset.artist);
    });
  });

  el.playlistMode.addEventListener("change", loadPlaylist);
  el.playlistGenre.addEventListener("change", loadPlaylist);

  setupAutocomplete();
}

async function init() {
  bindEvents();
  const ok = await loadStatusAndStats();
  if (ok) {
    await loadActiveTab();
  }
}

init();
