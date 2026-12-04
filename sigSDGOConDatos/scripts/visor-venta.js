(function (global) {
  "use strict";

  var ctxMatch = (global.location && global.location.pathname ? global.location.pathname : "").match(/^(\/[^/]+)\//);
  var CTX_PATH = ctxMatch ? ctxMatch[1] : "/datosDimar";
  var API_VENTA_URL = CTX_PATH + "/visorConsulta/api/venta";
  var GEONETWORK_META_BASE = "https://cecoldo.dimar.mil.co/geonetwork/srv/spa/catalog.search#/metadata/";
  var PAGE_SIZE = 20;

  var state = {
    allFilteredItems: [],
    currentItems: [],
    page: 1,
    selectedIds: new Set(),
    activeId: null,
    shapefileGeoJson: null,
    shapefileLayer: null,
    bboxLayer: null,
    drawRectMode: false,
    drawStartLatLng: null,
    drawTempRect: null,
    markersById: {}
  };

  // Referencias DOM
  var modalBackdrop = document.getElementById("termsModal");
  var chkTerms = document.getElementById("ckbtnaceptarcondatos");
  var btnContinuar = document.getElementById("btncontinuar");

  var fTipoDatos = document.getElementById("tipodatos");
  var fDisciplina = document.getElementById("tipodisciplina");
  var fVariable = document.getElementById("tipoparametros");
  var fPlataforma = document.getElementById("tipoplataforma");
  var fPropietario = document.getElementById("tipopropietarios");
  var fProyecto = document.getElementById("tipoproyectos");
  var fPais = document.getElementById("tipopais");
  var fEstacion = document.getElementById("tipoestacion");
  var fFechaIni = document.getElementById("tipofechaini");
  var fFechaFin = document.getElementById("tipofechafin");

  var chkShp = document.getElementById("chkAreshp");
  var inShp = document.getElementById("inFile");
  var shpStatus = document.getElementById("shpStatus");

  var chkGeo = document.getElementById("chkAreGeo");
  var inXmin = document.getElementById("CoorXmin");
  var inXmax = document.getElementById("CoorXmax");
  var inYmin = document.getElementById("CoorYmin");
  var inYmax = document.getElementById("CoorYmax");

  var btnBuscar = document.getElementById("applyQuery");
  var btnLimpiar = document.getElementById("clearQuery");
  var btnDibujarRect = document.getElementById("btnDrawRect");
  var btnCentrar = document.getElementById("btnResetZoom");

  var listEl = document.getElementById("articulosRel");
  var pagerInfo = document.getElementById("pagerInfo");
  var btnPrevPage = document.getElementById("btnPrevPage");
  var btnNextPage = document.getElementById("btnNextPage");

  var elCountTotal = document.getElementById("counttotal");
  var elCountDatosTotal = document.getElementById("countdatostotal");
  var elCountFiltro = document.getElementById("count");
  var elCountDatosFiltro = document.getElementById("countdatos");
  var elNumSelected = document.getElementById("numselected");
  var chkSelAll = document.getElementById("chkselall");
  var btnSolicitar = document.getElementById("applySolicitar");
  var btnExport = document.getElementById("btn_export");

  var loadingEl = document.getElementById("loadingBox");
  var statusBanner = document.getElementById("statusBanner");
  var coordsPill = document.getElementById("coordsPill");

  // Inicializar mapa Leaflet con Canvas para alto rendimiento
  var canvasRenderer = L.canvas({ padding: 0.5 });
  var map = L.map("viewDiv", {
    center: [9.0, -76.5],
    zoom: 5,
    preferCanvas: true
  });

  var esriOceans = L.layerGroup([
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
      attribution: "Esri, GEBCO, NOAA, National Geographic"
    }),
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
      attribution: "Esri"
    })
  ]);

  var osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap contributors"
  });

  esriOceans.addTo(map);
  L.control.layers(
    {
      "Océanos y Batimetría (Esri)": esriOceans,
      "OpenStreetMap": osmLayer
    },
    null,
    { position: "topright" }
  ).addTo(map);

  var markersLayer = L.layerGroup().addTo(map);

  map.on("mousemove", function (ev) {
    if (coordsPill && ev && ev.latlng) {
      coordsPill.textContent = "Lat: " + ev.latlng.lat.toFixed(4) + " | Lon: " + ev.latlng.lng.toFixed(4);
    }
  });

  // Dibujo de rectángulo envolvente en el mapa
  map.on("mousedown", function (ev) {
    if (!state.drawRectMode) {
      return;
    }
    state.drawStartLatLng = ev.latlng;
    map.dragging.disable();
    if (state.drawTempRect) {
      map.removeLayer(state.drawTempRect);
      state.drawTempRect = null;
    }
  });

  map.on("mousemove", function (ev) {
    if (!state.drawRectMode || !state.drawStartLatLng) {
      return;
    }
    var bounds = L.latLngBounds(state.drawStartLatLng, ev.latlng);
    if (!state.drawTempRect) {
      state.drawTempRect = L.rectangle(bounds, {
        color: "#0b3c6f",
        weight: 2,
        fillOpacity: 0.12,
        dashArray: "5,4"
      }).addTo(map);
    } else {
      state.drawTempRect.setBounds(bounds);
    }
  });

  map.on("mouseup", function (ev) {
    if (!state.drawRectMode || !state.drawStartLatLng) {
      return;
    }
    var bounds = L.latLngBounds(state.drawStartLatLng, ev.latlng);
    state.drawStartLatLng = null;
    map.dragging.enable();
    toggleDrawRectMode(false);

    if (state.drawTempRect) {
      map.removeLayer(state.drawTempRect);
      state.drawTempRect = null;
    }

    var sw = bounds.getSouthWest();
    var ne = bounds.getNorthEast();
    if (Math.abs(ne.lng - sw.lng) < 0.0005 && Math.abs(ne.lat - sw.lat) < 0.0005) {
      return;
    }

    inXmin.value = sw.lng.toFixed(5);
    inXmax.value = ne.lng.toFixed(5);
    inYmin.value = sw.lat.toFixed(5);
    inYmax.value = ne.lat.toFixed(5);
    chkGeo.checked = true;
    dibujarRectanguloFiltro(bounds);
    ejecutarBusqueda(true);
  });

  function toggleDrawRectMode(forceState) {
    state.drawRectMode = typeof forceState === "boolean" ? forceState : !state.drawRectMode;
    btnDibujarRect.classList.toggle("active", state.drawRectMode);
    map.getContainer().style.cursor = state.drawRectMode ? "crosshair" : "";
    if (state.drawRectMode) {
      mostrarBanner("Arrastra en el mapa para trazar el rectángulo geográfico de búsqueda.");
    } else {
      ocultarBanner();
    }
  }

  function dibujarRectanguloFiltro(bounds) {
    if (state.bboxLayer) {
      map.removeLayer(state.bboxLayer);
      state.bboxLayer = null;
    }
    if (bounds) {
      state.bboxLayer = L.rectangle(bounds, {
        color: "#0b3c6f",
        weight: 2,
        fillColor: "#1a73c9",
        fillOpacity: 0.08
      }).addTo(map);
    }
  }

  // Modal de términos y condiciones
  btnContinuar.addEventListener("click", function () {
    if (!chkTerms.checked) {
      alert("Debe aceptar los términos y condiciones para continuar.");
      return;
    }
    modalBackdrop.classList.add("hidden");
    setTimeout(function () {
      map.invalidateSize();
    }, 100);
  });

  // Eventos de filtros
  [fTipoDatos, fDisciplina, fVariable, fPlataforma, fPropietario, fProyecto, fPais, fEstacion, fFechaIni, fFechaFin]
    .forEach(function (el) {
      el.addEventListener("change", function () {
        ejecutarBusqueda(false);
      });
    });

  btnBuscar.addEventListener("click", function () {
    ejecutarBusqueda(true);
  });

  btnLimpiar.addEventListener("click", limpiarFiltros);
  btnDibujarRect.addEventListener("click", function () {
    toggleDrawRectMode();
  });
  btnCentrar.addEventListener("click", function () {
    map.setView([9.0, -76.5], 5);
  });

  chkGeo.addEventListener("change", function () {
    if (!chkGeo.checked) {
      dibujarRectanguloFiltro(null);
      ejecutarBusqueda(false);
    }
  });

  inShp.addEventListener("change", manejarCargaShapefile);
  chkShp.addEventListener("change", function () {
    if (!chkShp.checked && state.shapefileLayer) {
      map.removeLayer(state.shapefileLayer);
      state.shapefileLayer = null;
      aplicarFiltroEspacialLocal();
    } else if (chkShp.checked && state.shapefileGeoJson) {
      mostrarShapefileEnMapa(state.shapefileGeoJson);
      aplicarFiltroEspacialLocal();
    }
  });

  btnPrevPage.addEventListener("click", function () {
    if (state.page > 1) {
      state.page -= 1;
      renderListaYResaltado();
    }
  });

  btnNextPage.addEventListener("click", function () {
    var totalPages = Math.max(1, Math.ceil(state.currentItems.length / PAGE_SIZE));
    if (state.page < totalPages) {
      state.page += 1;
      renderListaYResaltado();
    }
  });

  chkSelAll.addEventListener("change", function () {
    if (chkSelAll.checked) {
      state.currentItems.forEach(function (it) {
        state.selectedIds.add(Number(it.idConjuntoDatos));
      });
    } else {
      state.selectedIds.clear();
    }
    actualizarContadoresSeleccion();
    renderListaYResaltado();
    actualizarEstiloMarcadores();
  });

  btnSolicitar.addEventListener("click", solicitarDatosSeleccionados);
  btnExport.addEventListener("click", exportarCsv);

  function setLoading(isLoading) {
    loadingEl.style.display = isLoading ? "block" : "none";
  }

  function mostrarBanner(msg) {
    statusBanner.textContent = msg;
    statusBanner.style.display = "block";
  }

  function ocultarBanner() {
    statusBanner.style.display = "none";
  }

  function formatNumber(n) {
    var num = Number(n || 0);
    if (!isFinite(num)) {
      return "0";
    }
    return Math.round(num).toLocaleString("es-CO");
  }

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function poblarSelect(selectEl, valores) {
    var prev = selectEl.value;
    selectEl.innerHTML = '<option value="">Todos</option>';
    (valores || []).forEach(function (v) {
      var opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      selectEl.appendChild(opt);
    });
    if (prev) {
      selectEl.value = prev;
    }
  }

  async function cargarCatalogosIniciales() {
    setLoading(true);
    try {
      var res = await fetch(API_VENTA_URL + "?accion=filtros");
      var data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "HTTP " + res.status);
      }

      poblarSelect(fTipoDatos, data.tiposDatos);
      poblarSelect(fDisciplina, data.disciplinas);
      poblarSelect(fVariable, data.variables);
      poblarSelect(fPlataforma, data.plataformas);
      poblarSelect(fPropietario, data.propietarios);
      poblarSelect(fProyecto, data.proyectos);
      poblarSelect(fPais, data.paises);
      poblarSelect(fEstacion, data.estaciones);
      poblarSelect(fFechaIni, data.aniosIni);
      poblarSelect(fFechaFin, data.aniosFin);

      if (data.totales) {
        elCountTotal.textContent = formatNumber(data.totales.ubicacionesTotales);
        elCountDatosTotal.textContent = formatNumber(data.totales.datosTotales);
      }

      await ejecutarBusqueda(false);
    } catch (err) {
      mostrarBanner("Error cargando catálogos de venta: " + err.message);
      listEl.innerHTML = '<div class="venta-empty">No fue posible consultar los datos de venta.</div>';
    } finally {
      setLoading(false);
    }
  }

  async function ejecutarBusqueda(ajustarZoom) {
    var params = new URLSearchParams();
    params.set("accion", "buscar");

    if (fTipoDatos.value) params.set("tipoDatos", fTipoDatos.value);
    if (fDisciplina.value) params.set("disciplina", fDisciplina.value);
    if (fVariable.value) params.set("variable", fVariable.value);
    if (fPlataforma.value) params.set("plataforma", fPlataforma.value);
    if (fPropietario.value) params.set("propietario", fPropietario.value);
    if (fProyecto.value) params.set("proyecto", fProyecto.value);
    if (fPais.value) params.set("pais", fPais.value);
    if (fEstacion.value) params.set("estacion", fEstacion.value);
    if (fFechaIni.value) params.set("fechaIni", fFechaIni.value);
    if (fFechaFin.value) params.set("fechaFin", fFechaFin.value);

    if (chkGeo.checked) {
      var xmin = inXmin.value.trim();
      var xmax = inXmax.value.trim();
      var ymin = inYmin.value.trim();
      var ymax = inYmax.value.trim();
      if (!xmin || !xmax || !ymin || !ymax) {
        alert("Los datos de coordenadas del rectángulo geográfico no deben estar vacíos.");
        return;
      }
      params.set("xmin", xmin);
      params.set("xmax", xmax);
      params.set("ymin", ymin);
      params.set("ymax", ymax);
      var b = L.latLngBounds([Number(ymin), Number(xmin)], [Number(ymax), Number(xmax)]);
      if (b.isValid()) {
        dibujarRectanguloFiltro(b);
      }
    } else {
      dibujarRectanguloFiltro(null);
    }

    setLoading(true);
    ocultarBanner();
    try {
      var res = await fetch(API_VENTA_URL + "?" + params.toString());
      var data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "HTTP " + res.status);
      }

      state.allFilteredItems = Array.isArray(data.items) ? data.items : [];
      if (data.truncado) {
        mostrarBanner("Mostrando los primeros " + formatNumber(state.allFilteredItems.length) + " conjuntos de " + formatNumber(data.totalUbicaciones) + ". Aplique filtros para refinar.");
      }

      aplicarFiltroEspacialLocal(ajustarZoom);
    } catch (err) {
      mostrarBanner("Error ejecutando búsqueda: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  function aplicarFiltroEspacialLocal(ajustarZoom) {
    var items = state.allFilteredItems;

    if (chkShp.checked && state.shapefileGeoJson && global.VisorGeoUtils) {
      items = items.filter(function (it) {
        if (it.xLocation == null || it.yLocation == null) {
          return false;
        }
        return global.VisorGeoUtils.pointInGeoJson(Number(it.xLocation), Number(it.yLocation), state.shapefileGeoJson);
      });
    }

    state.currentItems = items;
    state.page = 1;

    var totalDatosFiltro = items.reduce(function (acc, it) {
      return acc + Number(it.cantidadDatos || 0);
    }, 0);

    elCountFiltro.textContent = formatNumber(items.length);
    elCountDatosFiltro.textContent = formatNumber(totalDatosFiltro);

    // Sincronizar selección con resultados visibles si estaba marcado "Todos"
    if (chkSelAll.checked) {
      state.selectedIds.clear();
      items.forEach(function (it) {
        state.selectedIds.add(Number(it.idConjuntoDatos));
      });
    }

    actualizarContadoresSeleccion();
    renderMapa(ajustarZoom);
    renderListaYResaltado();
  }

  function esTipoPerfil(tipo) {
    return String(tipo || "").toLowerCase().indexOf("perfil") >= 0;
  }

  function renderMapa(ajustarZoom) {
    markersLayer.clearLayers();
    state.markersById = {};

    var boundsPts = [];
    state.currentItems.forEach(function (it) {
      if (it.xLocation == null || it.yLocation == null) {
        return;
      }
      var lat = Number(it.yLocation);
      var lon = Number(it.xLocation);
      if (!isFinite(lat) || !isFinite(lon)) {
        return;
      }

      var id = Number(it.idConjuntoDatos);
      var isSel = state.selectedIds.has(id);
      var baseColor = esTipoPerfil(it.tipoDatos) ? "#da4124" : "#007bc1";

      var marker = L.circleMarker([lat, lon], {
        renderer: canvasRenderer,
        radius: isSel ? 7 : 5,
        fillColor: isSel ? "#f59e0b" : baseColor,
        color: isSel ? "#78350f" : "#ffffff",
        weight: isSel ? 2 : 1.2,
        opacity: 1,
        fillOpacity: 0.88
      });

      marker.bindPopup(function () {
        return construirPopupHtml(it);
      });

      marker.on("popupopen", function () {
        state.activeId = id;
        var chkPopup = document.getElementById("popup-chk-" + id);
        if (chkPopup) {
          chkPopup.checked = state.selectedIds.has(id);
          chkPopup.onchange = function () {
            toggleSeleccionId(id, chkPopup.checked);
          };
        }
      });

      marker.addTo(markersLayer);
      state.markersById[id] = { marker: marker, item: it };
      boundsPts.push([lat, lon]);
    });

    if (ajustarZoom && boundsPts.length > 0) {
      var b = L.latLngBounds(boundsPts);
      if (b.isValid()) {
        map.fitBounds(b, { padding: [30, 30], maxZoom: 11 });
      }
    }
  }

  function construirPopupHtml(it) {
    var id = Number(it.idConjuntoDatos);
    var checkedAttr = state.selectedIds.has(id) ? "checked" : "";
    var metaLink = it.geoNetworkId
      ? '<a class="venta-meta-link" href="' + escapeHtml(GEONETWORK_META_BASE + it.geoNetworkId) + '" target="_blank" rel="noopener noreferrer">Ver metadato</a>'
      : "";

    return (
      '<div class="venta-popup">' +
      "<h4>" + escapeHtml(it.tipoDatos || "Conjunto") + " #" + id + "</h4>" +
      '<div class="venta-popup-row"><strong>Disciplina:</strong> ' + escapeHtml(it.disciplina || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Variables:</strong> ' + escapeHtml(it.parameters || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Plataforma:</strong> ' + escapeHtml(it.plataforma || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Propietario:</strong> ' + escapeHtml(it.institucionPropietaria || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Proyecto:</strong> ' + escapeHtml(it.proyecto || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Estación:</strong> ' + escapeHtml(it.estacion || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Fechas:</strong> ' + escapeHtml(it.fechaIni || "-") + " a " + escapeHtml(it.fechaFin || "-") + "</div>" +
      '<div class="venta-popup-row"><strong>Cantidad datos:</strong> ' + formatNumber(it.cantidadDatos) + "</div>" +
      '<div class="venta-popup-row"><strong>Coordenadas:</strong> ' + Number(it.yLocation).toFixed(4) + ", " + Number(it.xLocation).toFixed(4) + "</div>" +
      '<div class="venta-popup-actions">' +
      '<label style="display:inline-flex;align-items:center;gap:5px;font-weight:600;cursor:pointer;">' +
      '<input type="checkbox" id="popup-chk-' + id + '" ' + checkedAttr + " /> Seleccionar</label>" +
      metaLink +
      "</div>" +
      "</div>"
    );
  }

  function actualizarEstiloMarcadores() {
    Object.keys(state.markersById).forEach(function (key) {
      var id = Number(key);
      var entry = state.markersById[key];
      var isSel = state.selectedIds.has(id);
      var isAct = state.activeId === id;
      var baseColor = esTipoPerfil(entry.item.tipoDatos) ? "#da4124" : "#007bc1";

      entry.marker.setStyle({
        radius: isAct ? 8 : (isSel ? 7 : 5),
        fillColor: isSel ? "#f59e0b" : baseColor,
        color: isAct ? "#0b3c6f" : (isSel ? "#78350f" : "#ffffff"),
        weight: isAct ? 2.5 : (isSel ? 2 : 1.2)
      });
    });
  }

  function renderListaYResaltado() {
    var total = state.currentItems.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) {
      state.page = totalPages;
    }

    pagerInfo.textContent = "Pág. " + state.page + " / " + totalPages + " (" + formatNumber(total) + ")";
    btnPrevPage.disabled = state.page <= 1;
    btnNextPage.disabled = state.page >= totalPages;

    if (total === 0) {
      listEl.innerHTML = '<div class="venta-empty">No se encontraron conjuntos de datos de venta con los filtros actuales.</div>';
      return;
    }

    var start = (state.page - 1) * PAGE_SIZE;
    var slice = state.currentItems.slice(start, start + PAGE_SIZE);
    var frag = document.createDocumentFragment();

    slice.forEach(function (it) {
      var id = Number(it.idConjuntoDatos);
      var isSel = state.selectedIds.has(id);
      var card = document.createElement("div");
      card.className = "venta-card" + (esTipoPerfil(it.tipoDatos) ? " tipo-perfil" : "") + (isSel ? " is-selected" : "") + (state.activeId === id ? " is-active" : "");

      var head = document.createElement("div");
      head.className = "venta-card-head";

      var lbl = document.createElement("label");
      lbl.className = "venta-card-check";
      lbl.addEventListener("click", function (ev) {
        ev.stopPropagation();
      });

      var chk = document.createElement("input");
      chk.type = "checkbox";
      chk.name = "seleccionado";
      chk.id = String(id);
      chk.checked = isSel;
      chk.addEventListener("change", function () {
        toggleSeleccionId(id, chk.checked);
      });

      var titleSpan = document.createElement("span");
      titleSpan.textContent = (it.tipoDatos || "Conjunto") + " #" + id;

      lbl.appendChild(chk);
      lbl.appendChild(titleSpan);
      head.appendChild(lbl);

      var cantBadge = document.createElement("span");
      cantBadge.style.fontSize = "11px";
      cantBadge.style.color = "#475569";
      cantBadge.textContent = formatNumber(it.cantidadDatos) + " datos";
      head.appendChild(cantBadge);

      var meta1 = document.createElement("div");
      meta1.className = "venta-card-meta";
      meta1.textContent = it.parameters || it.disciplina || "";

      var meta2 = document.createElement("div");
      meta2.className = "venta-card-meta";
      meta2.textContent = [it.pais, it.institucionPropietaria, it.proyecto, it.plataforma].filter(Boolean).join(" · ");

      var meta3 = document.createElement("div");
      meta3.className = "venta-card-meta";
      meta3.textContent = "Fechas: " + (it.fechaIni || "-") + " a " + (it.fechaFin || "-") + (it.estacion ? " | Est: " + it.estacion : "");

      card.appendChild(head);
      card.appendChild(meta1);
      card.appendChild(meta2);
      card.appendChild(meta3);

      if (it.geoNetworkId) {
        var actions = document.createElement("div");
        actions.className = "venta-card-actions";
        var aMeta = document.createElement("a");
        aMeta.className = "venta-meta-link";
        aMeta.href = GEONETWORK_META_BASE + it.geoNetworkId;
        aMeta.target = "_blank";
        aMeta.rel = "noopener noreferrer";
        aMeta.textContent = "Ver metadato";
        aMeta.addEventListener("click", function (ev) {
          ev.stopPropagation();
        });
        actions.appendChild(aMeta);
        card.appendChild(actions);
      }

      card.addEventListener("click", function () {
        enfocarConjuntoEnMapa(id);
      });

      frag.appendChild(card);
    });

    listEl.innerHTML = "";
    listEl.appendChild(frag);
  }

  function enfocarConjuntoEnMapa(id) {
    state.activeId = id;
    actualizarEstiloMarcadores();
    renderListaYResaltado();
    var entry = state.markersById[id];
    if (entry && entry.marker) {
      map.setView(entry.marker.getLatLng(), Math.max(map.getZoom(), 9));
      entry.marker.openPopup();
    }
  }

  function toggleSeleccionId(id, checked) {
    if (checked) {
      state.selectedIds.add(id);
    } else {
      state.selectedIds.delete(id);
      chkSelAll.checked = false;
    }
    actualizarContadoresSeleccion();
    renderListaYResaltado();
    actualizarEstiloMarcadores();
  }

  function actualizarContadoresSeleccion() {
    var n = state.selectedIds.size;
    elNumSelected.textContent = formatNumber(n);
    btnSolicitar.disabled = n === 0;
  }

  function solicitarDatosSeleccionados() {
    var ids = Array.from(state.selectedIds);
    if (ids.length === 0) {
      alert("No ha seleccionado datos a Solicitar. Verifique.");
      return;
    }
    if (global.parent && typeof global.parent.pasalista === "function") {
      global.parent.pasalista([
        { name: "lista", value: ids },
        { name: "tipo_dato", value: "Venta" }
      ]);
    } else {
      alert("No se encontró el contenedor SIADO (parent.pasalista). Abra esta página desde /datosDimar/sigSDGOConDatos/index.xhtml.");
    }
  }

  async function manejarCargaShapefile(ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) {
      return;
    }
    if (!global.shp) {
      alert("La librería para leer Shapefile (.zip) no cargó.");
      return;
    }
    shpStatus.textContent = "Leyendo " + file.name + "...";
    try {
      var buf = await file.arrayBuffer();
      var geojson = await global.shp(buf);
      state.shapefileGeoJson = geojson;
      chkShp.checked = true;
      mostrarShapefileEnMapa(geojson);
      shpStatus.textContent = "Shapefile activo: " + file.name;
      aplicarFiltroEspacialLocal(true);
    } catch (err) {
      shpStatus.textContent = "Error leyendo Shapefile: " + err.message;
      chkShp.checked = false;
    }
  }

  function mostrarShapefileEnMapa(geojson) {
    if (state.shapefileLayer) {
      map.removeLayer(state.shapefileLayer);
      state.shapefileLayer = null;
    }
    state.shapefileLayer = L.geoJSON(geojson, {
      style: { color: "#0b3c6f", weight: 2, fillColor: "#38bdf8", fillOpacity: 0.14 }
    }).addTo(map);
    var b = state.shapefileLayer.getBounds();
    if (b && b.isValid()) {
      map.fitBounds(b, { padding: [25, 25] });
    }
  }

  function limpiarFiltros() {
    [fTipoDatos, fDisciplina, fVariable, fPlataforma, fPropietario, fProyecto, fPais, fEstacion, fFechaIni, fFechaFin]
      .forEach(function (el) {
        el.value = "";
      });
    chkGeo.checked = false;
    inXmin.value = "";
    inXmax.value = "";
    inYmin.value = "";
    inYmax.value = "";
    dibujarRectanguloFiltro(null);

    chkShp.checked = false;
    inShp.value = "";
    shpStatus.textContent = "";
    state.shapefileGeoJson = null;
    if (state.shapefileLayer) {
      map.removeLayer(state.shapefileLayer);
      state.shapefileLayer = null;
    }

    chkSelAll.checked = false;
    state.selectedIds.clear();
    state.activeId = null;
    actualizarContadoresSeleccion();
    ejecutarBusqueda(false);
    map.setView([9.0, -76.5], 5);
  }

  function exportarCsv() {
    if (!state.currentItems.length) {
      alert("No hay resultados para exportar.");
      return;
    }
    var headers = [
      "OBJECTID", "ID_CONJUNTO_DATOS", "Link metadato", "Tipo de Datos", "Parámetros",
      "Longitud", "Latitud", "País", "Institución Propietaria", "Proyecto", "Plataforma",
      "Tarifa", "Periodicidad", "Disciplina", "Método de Medición", "Estación",
      "Fecha Inicial", "Fecha Final", "Cantidad Datos"
    ];

    var lines = [headers.join(";")];
    state.currentItems.forEach(function (it) {
      var row = [
        it.objectId,
        it.idConjuntoDatos,
        it.geoNetworkId ? GEONETWORK_META_BASE + it.geoNetworkId : "",
        it.tipoDatos,
        it.parameters,
        it.xLocation,
        it.yLocation,
        it.pais,
        it.institucionPropietaria,
        it.proyecto,
        it.plataforma,
        it.tarifa,
        it.periocidad,
        it.disciplina,
        it.metodoMedicion,
        it.estacion,
        it.fechaIni,
        it.fechaFin,
        it.cantidadDatos
      ].map(function (v) {
        return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
      });
      lines.push(row.join(";"));
    });

    var blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "BusquedaDatosVentaDimar.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  cargarCatalogosIniciales();
})(window);
