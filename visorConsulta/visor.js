(function () {
  "use strict";

  const PAGE_SIZE = 25;
  const apiClient = window.VisorApiClient;
  const geoUtils = window.VisorGeoUtils;

  const state = {
    page: 1,
    total: 0,
    items: [],
    mapaItems: [],
    allRecords: [],
    allParametros: [],
    catalogosBase: null,
    selectedId: null,
    shapefileGeoJson: null,
    drawingBbox: false,
    bboxFirstPoint: null,
    consultaSeq: 0
  };

  const els = {
    // Tematico
    fProveedor: document.getElementById("fProveedor"),
    fTipoDatos: document.getElementById("fTipoDatos"),
    fCategoriaPlataforma: document.getElementById("fCategoriaPlataforma"),
    fModalidadObservacion: document.getElementById("fModalidadObservacion"),
    fCategoriaEstacion: document.getElementById("fCategoriaEstacion"),
    fDisciplina: document.getElementById("fDisciplina"),
    fParametro: document.getElementById("fParametro"),
    // Temporal
    fAnioIni: document.getElementById("fAnioIni"),
    fAnioFin: document.getElementById("fAnioFin"),
    // Geografico
    fPais: document.getElementById("fPais"),
    fDepartamento: document.getElementById("fDepartamento"),
    chkShapefile: document.getElementById("chkShapefile"),
    boxShapefile: document.getElementById("boxShapefile"),
    inShapefile: document.getElementById("inShapefile"),
    shpStatus: document.getElementById("shpStatus"),
    btnLimpiarShp: document.getElementById("btnLimpiarShp"),
    chkBbox: document.getElementById("chkBbox"),
    boxBbox: document.getElementById("boxBbox"),
    fXmin: document.getElementById("fXmin"),
    fXmax: document.getElementById("fXmax"),
    fYmin: document.getElementById("fYmin"),
    fYmax: document.getElementById("fYmax"),
    btnDibujarBbox: document.getElementById("btnDibujarBbox"),
    btnUsarVistaBbox: document.getElementById("btnUsarVistaBbox"),
    // Botones y resumen
    btnBuscar: document.getElementById("btnBuscar"),
    btnLimpiar: document.getElementById("btnLimpiar"),
    btnPrev: document.getElementById("btnPrev"),
    btnNext: document.getElementById("btnNext"),
    btnExportarCsv: document.getElementById("btnExportarCsv"),
    btnCerrarDetalle: document.getElementById("btnCerrarDetalle"),
    statTotal: document.getElementById("statTotal"),
    statEstaciones: document.getElementById("statEstaciones"),
    estadoConsulta: document.getElementById("estadoConsulta"),
    pageInfo: document.getElementById("pageInfo"),
    tablaBody: document.getElementById("tablaBody"),
    mapAndDetail: document.querySelector(".map-and-detail"),
    detalleCard: document.getElementById("detalleCard"),
    detalleTitulo: document.getElementById("detalleTitulo"),
    detalleMeta: document.getElementById("detalleMeta"),
    detalleVariables: document.getElementById("detalleVariables"),
    detalleSeriesEstacion: document.getElementById("detalleSeriesEstacion"),
    termsModal: document.getElementById("termsModal"),
    chkAceptarTerminos: document.getElementById("chkAceptarTerminos"),
    btnContinuarTerminos: document.getElementById("btnContinuarTerminos"),
    noDataModal: document.getElementById("noDataModal"),
    noDataModalMsg: document.getElementById("noDataModalMsg"),
    btnCerrarNoData: document.getElementById("btnCerrarNoData")
  };

  function mostrarAlertaSinDatos(mensaje) {
    if (!els.noDataModal) return;
    if (els.noDataModalMsg) {
      els.noDataModalMsg.textContent = mensaje || "La consulta realizada no arrojó datos para los filtros seleccionados.";
    }
    els.noDataModal.classList.remove("hidden");
  }

  if (els.btnCerrarNoData && els.noDataModal) {
    els.btnCerrarNoData.addEventListener("click", function () {
      els.noDataModal.classList.add("hidden");
    });
  }

  function inicializarModalTerminos() {
    if (!els.termsModal || !els.chkAceptarTerminos || !els.btnContinuarTerminos) return;
    if (sessionStorage.getItem("terminosok") === "true") {
      els.termsModal.classList.add("hidden");
      return;
    }
    els.chkAceptarTerminos.checked = false;
    els.btnContinuarTerminos.disabled = true;

    els.chkAceptarTerminos.addEventListener("change", function () {
      els.btnContinuarTerminos.disabled = !els.chkAceptarTerminos.checked;
    });

    els.btnContinuarTerminos.addEventListener("click", function () {
      if (!els.chkAceptarTerminos.checked) return;
      sessionStorage.setItem("terminosok", "true");
      els.termsModal.classList.add("hidden");
    });
  }
  inicializarModalTerminos();

  const INITIAL_CENTER = [8.5, -76.5];
  const INITIAL_ZOOM = 5;
  const DIMAR_VECTOR_ITEM_ID = "e9b2cbfa0edd441fb8f082562a96ee67";
  const DIMAR_FONDO_MARINO_URL = "https://ide.dimar.mil.co/image/rest/services/SIGDIMAR_ARHID/Fondo_Marino_Colombia/ImageServer";

  const map = L.map("map").setView(INITIAL_CENTER, INITIAL_ZOOM);

  const HomeControl = L.Control.extend({
    options: {
      position: "topleft"
    },
    onAdd: function () {
      const container = L.DomUtil.create("div", "leaflet-bar leaflet-control leaflet-control-home");
      const btn = L.DomUtil.create("a", "leaflet-control-home-btn", container);
      btn.href = "#";
      btn.title = "Vista inicial del mapa";
      btn.setAttribute("role", "button");
      btn.setAttribute("aria-label", "Vista inicial del mapa");
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 3.2 2.8 11h2.4v8.8h5.3v-5.6h3v5.6h5.3V11h2.4L12 3.2z"/></svg>';

      L.DomEvent.disableClickPropagation(container);
      L.DomEvent.on(btn, "click", function (ev) {
        L.DomEvent.preventDefault(ev);
        resetVistaInicialMapa();
      });
      return container;
    }
  });
  map.addControl(new HomeControl());

  function resetVistaInicialMapa() {
    const estaciones = geoUtils.agruparPorCoordenadaEstacion(state.mapaItems);
    if (estaciones.length > 0 && !els.chkBbox.checked && !els.chkShapefile.checked) {
      const bounds = estaciones.map(function (e) { return [e.lat, e.lon]; });
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
    } else {
      map.setView(INITIAL_CENTER, INITIAL_ZOOM);
    }
  }

  const osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap"
  });

  const esriOceansGroup = L.layerGroup([
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
      attribution: "Esri, GEBCO, NOAA, National Geographic"
    }),
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Reference/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16
    })
  ]);

  let dimarBasemapLayer = null;
  let dimarFondoMarinoLayer = null;

  if (L.esri && L.esri.Vector && typeof L.esri.Vector.vectorTileLayer === "function") {
    dimarBasemapLayer = L.esri.Vector.vectorTileLayer(DIMAR_VECTOR_ITEM_ID, {
      attribution: "DIMAR - Mapa Oficial del Mar | Esri"
    });
    dimarBasemapLayer.addTo(map);
  } else {
    osmLayer.addTo(map);
  }

  if (L.esri && typeof L.esri.imageMapLayer === "function") {
    dimarFondoMarinoLayer = L.esri.imageMapLayer({
      url: DIMAR_FONDO_MARINO_URL,
      opacity: 0.85,
      attribution: "DIMAR - IDE Marítima"
    });
  }

  const layerEstaciones = L.layerGroup().addTo(map);
  const layerGeometriaFiltro = L.layerGroup().addTo(map);
  const layerBboxPreview = L.layerGroup().addTo(map);
  const layerSeleccion = L.layerGroup().addTo(map);

  const baseMapsControl = {};
  if (dimarBasemapLayer) {
    baseMapsControl["Mapa Oficial del Mar (DIMAR)"] = dimarBasemapLayer;
  }
  baseMapsControl["Océanos y Batimetría (Esri)"] = esriOceansGroup;
  baseMapsControl["OpenStreetMap"] = osmLayer;

  const overlayMapsControl = {
    "Estaciones Oceanográficas": layerEstaciones
  };
  if (dimarFondoMarinoLayer) {
    overlayMapsControl["Fondo Marino Colombia (IDE DIMAR)"] = dimarFondoMarinoLayer;
  }

  L.control.layers(baseMapsControl, overlayMapsControl, {
    position: "topright",
    collapsed: true
  }).addTo(map);

  function setStatus(msg) {
    if (els.estadoConsulta) {
      els.estadoConsulta.textContent = msg;
    }
  }

  const CATALOGO_PARAMETROS_BODC = {
    "TEMPST01": "Temperatura del agua con CTD",
    "TEMPBT01": "Temperatura del agua con batitermógrafo",
    "PSSTTS01": "Temperatura del agua con termómetro",
    "TEMPRTNX": "Temperatura del agua con termómetro reversible",
    "TEMPTC01": "Temperatura del agua con termistor",
    "TEMPPR01": "Temperatura del agua",
    "SSALST01": "Salinidad con CTD",
    "SSALSG01": "Salinidad con termosalinómetro",
    "SSALPR01": "Salinidad por conductividad en celda",
    "ODSDM021": "Salinidad",
    "SSALBSTX": "Salinidad del agua medida con salinografo",
    "ASLVRADR": "Nivel del agua",
    "CLFORULE": "Color del agua - escala Forel-Ule",
    "SECCSDNX": "Visibilidad del agua - disco Secchi",
    "WMOCWPXX": "Período de la ola por estimación visual (OMM-3155)",
    "WMOCWHXX": "Altura de la ola por estimación visual (OMM-1555)",
    "WMOCWDXX": "Dirección de la ola por estimación visual (OMM- 0885/0877)",
    "LCSAAP01": "Velocidad de la corriente con perfilador ADCP anclado",
    "LCDAAP01": "Dirección de la corriente con perfilador ADCP anclado",
    "LCSAEL01": "Velocidad de la corriente mediante correntómetro",
    "LCDAEL01": "Dirección de la corriente mediante correntómetro",
    "CRELSS01": "Humedad de la atmósfera con sensor",
    "CRELZZ01": "Humedad de la atmósfera",
    "CTMPZZ01": "Temperatura del aire con sensor",
    "CDTAZZ01": "Temperatura del aire con termómetro",
    "CDTASS01": "Temperatura del aire con termómetro de bulbo seco",
    "CWETZZ01": "Temperatura del aire con termómetro de bulbo húmedo",
    "CAPASS01": "Presión atmosférica con barómetro",
    "CAPHZZ01": "Presión atmosférica",
    "CPRPRG01": "Precipitación acumulada con pluviómetro",
    "EWDASS01": "Dirección del viento con anemómetro",
    "EWDAZZ01": "Dirección del viento",
    "WMOCDWXX": "Dirección del viento por estimación visual (WMO 0885/0877)",
    "EWSBZZ01": "Velocidad del viento",
    "EWSBSS01": "Velocidad del viento con anemómetro",
    "WMOCWFBF": "Velocidad del viento por estimación visual (escala de Beaufort)",
    "CSLRZZ01": "Radiación solar con piranómetro",
    "ZZZZZZ16": "Cubierta de nubes en la atmósfera por modelo de predicción",
    "WMOCCTAC": "Tipo de nubes (todas las nubes) por estimación visual WMO",
    "TSEDZZZZ": "Concentración de Sólidos Suspendidos (SS) en el cuerpo de agua",
    "TURBXXXX": "Turbidez del agua",
    "RBYJLY26": "Concentración de Sólidos Suspendidos Totales (SST) en el cuerpo de agua",
    "DOXYZZ01": "Oxígeno disuelto con sensor in situ",
    "DOXYWITX": "Oxígeno disuelto con método Winkler",
    "PHXXZZXX": "pH del cuerpo de agua",
    "PHXXPR01": "pH del cuerpo de agua (electrodo)",
    "AMONAAWB": "Concentración de amonio en el cuerpo de agua",
    "AMONMATX": "Concentración de amonio en el cuerpo de agua por análisis colorimétrico",
    "NTRIYYDZ": "Concentración de nitrito en el cuerpo de agua",
    "NTRIMATX": "Concentración de nitrito en el cuerpo de agua por análisis colorimétrico",
    "NTRAYYDZ": "Concentración de nitrato en el cuerpo de agua",
    "NTRAMADZ": "Concentración de nitrato en el cuerpo de agua por análisis colorimétrico",
    "PHOSYYDZ": "Concentración de fosfato en el cuerpo de agua",
    "PHOSAADZ": "Concentración de fosfato en el cuerpo de agua por análisis colorimétrico",
    "SLCAX1Z1": "Concentración de silicato en el cuerpo de agua",
    "SLCAAAD3": "Concentración de silicato en el cuerpo de agua por análisis colorimétrico",
    "CPHLZZXX": "Concentración de clorofila-a en el cuerpo de agua",
    "CHLCXXPX": "Concentración de clorofila-c en el cuerpo de agua",
    "PHAEZZXX": "Concentración de feopigmentos en el cuerpo de agua",
    "BODZZZZZ": "Demanda Bioquímica de Oxígeno [DBO] en el cuerpo de agua"
  };

  function obtenerNombresParametros(codigosVariablesStr, fallbackDisciplinas) {
    if (!codigosVariablesStr) return fallbackDisciplinas || "";
    const mapa = Object.assign({}, CATALOGO_PARAMETROS_BODC);
    (state.allParametros || []).forEach(function (p) {
      if (p && p.codigo && p.nombre) {
        mapa[p.codigo.trim().toUpperCase()] = p.nombre;
      }
    });
    const codigos = String(codigosVariablesStr)
      .split(/[;,]/)
      .map(function (c) { return c.trim(); })
      .filter(Boolean);
    if (!codigos.length) return fallbackDisciplinas || "";
    const nombres = codigos.map(function (c) {
      return mapa[c.toUpperCase()] || c;
    });
    return nombres.join("; ");
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString("es-CO");
  }

  function populateSelect(selectEl, values, defaultLabel, preserveValue) {
    const prev = preserveValue !== undefined ? preserveValue : selectEl.value;
    selectEl.innerHTML = "";
    const optAll = document.createElement("option");
    optAll.value = "";
    optAll.textContent = defaultLabel;
    selectEl.appendChild(optAll);

    const strValues = (values || []).map(function (v) { return String(v); });
    strValues.forEach(function (val) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      selectEl.appendChild(opt);
    });

    if (prev && strValues.indexOf(String(prev)) !== -1) {
      selectEl.value = String(prev);
    } else {
      selectEl.value = "";
    }
  }

  function splitSeparated(str) {
    if (!str) return [];
    return String(str)
      .split(/[;,]/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  function itemCumpleFiltrosExcepto(item, filtros, ignoreField) {
    if (ignoreField !== "proveedor" && filtros.proveedor && item.proveedor !== filtros.proveedor) return false;
    if (ignoreField !== "tipoDatos" && filtros.tipoDatos && item.tipoDatos !== filtros.tipoDatos) return false;
    if (ignoreField !== "categoriaPlataforma" && filtros.categoriaPlataforma && item.categoriaPlataforma !== filtros.categoriaPlataforma) return false;
    if (ignoreField !== "modalidadObservacion" && filtros.modalidadObservacion && item.modalidadObservacion !== filtros.modalidadObservacion) return false;
    if (ignoreField !== "categoriaEstacion" && filtros.categoriaEstacion && item.categoriaEstacion !== filtros.categoriaEstacion) return false;
    if (ignoreField !== "pais" && filtros.pais && item.codigoPais !== filtros.pais) return false;
    if (ignoreField !== "departamento" && filtros.departamento && item.departamento !== filtros.departamento) return false;

    if (ignoreField !== "disciplina" && filtros.disciplina) {
      const discs = splitSeparated(item.disciplinas);
      if (discs.indexOf(filtros.disciplina) === -1) return false;
    }

    if (ignoreField !== "parametro" && filtros.parametro) {
      const vars = splitSeparated(item.codigosVariables).map(function (c) { return c.toUpperCase(); });
      if (vars.indexOf(filtros.parametro.toUpperCase()) === -1) return false;
    }

    if (ignoreField !== "anioIni" && filtros.anioIni) {
      const aIni = Number(filtros.anioIni);
      if (Number.isFinite(aIni) && (item.anioInicio == null || Number(item.anioInicio) < aIni)) return false;
    }

    if (ignoreField !== "anioFin" && filtros.anioFin) {
      const aFin = Number(filtros.anioFin);
      if (Number.isFinite(aFin) && (item.anioUltimaVerificacion == null || Number(item.anioUltimaVerificacion) > aFin)) return false;
    }

    return true;
  }

  function uniqueSorted(arr, numeric) {
    const set = new Set();
    (arr || []).forEach(function (v) {
      if (v != null && String(v).trim() !== "") {
        set.add(String(v).trim());
      }
    });
    const list = Array.from(set);
    if (numeric) {
      list.sort(function (a, b) { return Number(a) - Number(b); });
    } else {
      list.sort(function (a, b) { return a.localeCompare(b, "es"); });
    }
    return list;
  }

  function populateParametrosSelect(disciplinaFiltro, codigosPermitidosSet) {
    const actual = els.fParametro.value;
    els.fParametro.innerHTML = "";
    const optAll = document.createElement("option");
    optAll.value = "";
    optAll.textContent = "Todos";
    els.fParametro.appendChild(optAll);

    const disponibles = [];
    (state.allParametros || []).forEach(function (p) {
      if (!p || !p.codigo) return;
      const codUpper = p.codigo.trim().toUpperCase();
      if (disciplinaFiltro && p.disciplina !== disciplinaFiltro) return;
      if (codigosPermitidosSet && !codigosPermitidosSet.has(codUpper)) return;
      disponibles.push(p.codigo);
      const opt = document.createElement("option");
      opt.value = p.codigo;
      opt.textContent = p.etiqueta || (p.codigo + " - " + p.nombre);
      els.fParametro.appendChild(opt);
    });

    if (actual && disponibles.indexOf(actual) !== -1) {
      els.fParametro.value = actual;
    } else {
      els.fParametro.value = "";
    }
  }

  function actualizarCombosAnidados() {
    if (!state.allRecords || !state.allRecords.length) {
      populateParametrosSelect(els.fDisciplina.value, null);
      return;
    }

    const filtros = leerFiltrosFormulario();

    function opcionesParaCampo(campoClave, extractorFn, numeric) {
      const valores = [];
      state.allRecords.forEach(function (item) {
        if (itemCumpleFiltrosExcepto(item, filtros, campoClave)) {
          const extraidos = extractorFn(item);
          if (Array.isArray(extraidos)) {
            extraidos.forEach(function (v) { valores.push(v); });
          } else if (extraidos != null) {
            valores.push(extraidos);
          }
        }
      });
      return uniqueSorted(valores, numeric);
    }

    populateSelect(els.fProveedor,
      opcionesParaCampo("proveedor", function (it) { return it.proveedor; }, false),
      "Todos");

    populateSelect(els.fTipoDatos,
      opcionesParaCampo("tipoDatos", function (it) { return it.tipoDatos; }, false),
      "Todos");

    populateSelect(els.fCategoriaPlataforma,
      opcionesParaCampo("categoriaPlataforma", function (it) { return it.categoriaPlataforma; }, false),
      "Todas");

    populateSelect(els.fModalidadObservacion,
      opcionesParaCampo("modalidadObservacion", function (it) { return it.modalidadObservacion; }, false),
      "Todas");

    populateSelect(els.fCategoriaEstacion,
      opcionesParaCampo("categoriaEstacion", function (it) { return it.categoriaEstacion; }, false),
      "Todas");

    populateSelect(els.fDisciplina,
      opcionesParaCampo("disciplina", function (it) { return splitSeparated(it.disciplinas); }, false),
      "Todas");

    const codigosVarsDisponibles = new Set(
      opcionesParaCampo("parametro", function (it) {
        return splitSeparated(it.codigosVariables).map(function (c) { return c.toUpperCase(); });
      }, false)
    );
    populateParametrosSelect(els.fDisciplina.value, codigosVarsDisponibles);

    populateSelect(els.fAnioIni,
      opcionesParaCampo("anioIni", function (it) { return it.anioInicio; }, true),
      "Todos");

    populateSelect(els.fAnioFin,
      opcionesParaCampo("anioFin", function (it) { return it.anioUltimaVerificacion; }, true),
      "Todos");

    populateSelect(els.fPais,
      opcionesParaCampo("pais", function (it) { return it.codigoPais; }, false),
      "Todos");

    populateSelect(els.fDepartamento,
      opcionesParaCampo("departamento", function (it) { return it.departamento; }, false),
      "Todos");
  }

  async function cargarFiltros() {
    try {
      const results = await Promise.all([
        apiClient.fetchFiltros(),
        apiClient.fetchBusqueda({})
      ]);
      const data = results[0] || {};
      const busquedaTotal = results[1] || {};

      state.catalogosBase = data;
      state.allParametros = data.parametros || [];
      state.allRecords = busquedaTotal.mapaItems || busquedaTotal.items || [];

      populateSelect(els.fProveedor, data.proveedores, "Todos");
      populateSelect(els.fTipoDatos, data.tiposDatos, "Todos");
      populateSelect(els.fCategoriaPlataforma, data.categoriasPlataforma, "Todas");
      populateSelect(els.fModalidadObservacion, data.modalidadesObservacion, "Todas");
      populateSelect(els.fCategoriaEstacion, data.categoriasEstacion, "Todas");
      populateSelect(els.fDisciplina, data.disciplinas, "Todas");
      populateParametrosSelect("", null);

      populateSelect(els.fAnioIni, data.aniosInicio, "Todos");
      populateSelect(els.fAnioFin, data.aniosFin, "Todos");

      populateSelect(els.fPais, data.paises, "Todos");
      populateSelect(els.fDepartamento, data.departamentos, "Todos");

      actualizarCombosAnidados();
    } catch (err) {
      setStatus("No se pudieron cargar filtros (verifica Tomcat/BD): " + err.message);
    }
  }

  function parseCoord(val) {
    if (val === null || val === undefined) return NaN;
    const s = String(val).trim().replace(",", ".");
    return s === "" ? NaN : parseFloat(s);
  }

  function leerFiltrosFormulario() {
    const filtros = {
      proveedor: els.fProveedor.value,
      tipoDatos: els.fTipoDatos.value,
      categoriaPlataforma: els.fCategoriaPlataforma.value,
      modalidadObservacion: els.fModalidadObservacion.value,
      categoriaEstacion: els.fCategoriaEstacion.value,
      disciplina: els.fDisciplina.value,
      parametro: els.fParametro.value,
      anioIni: els.fAnioIni.value,
      anioFin: els.fAnioFin.value,
      pais: els.fPais.value,
      departamento: els.fDepartamento.value
    };
    if (els.chkBbox.checked) {
      const xmin = parseCoord(els.fXmin.value);
      const xmax = parseCoord(els.fXmax.value);
      const ymin = parseCoord(els.fYmin.value);
      const ymax = parseCoord(els.fYmax.value);
      if (Number.isFinite(xmin)) filtros.xmin = String(xmin);
      if (Number.isFinite(xmax)) filtros.xmax = String(xmax);
      if (Number.isFinite(ymin)) filtros.ymin = String(ymin);
      if (Number.isFinite(ymax)) filtros.ymax = String(ymax);
    }
    return filtros;
  }

  function aplicarFiltrosLocales(lista, filtros) {
    let out = (lista || []).filter(function (item) {
      return itemCumpleFiltrosExcepto(item, filtros, null);
    });

    if (els.chkBbox.checked) {
      const xmin = parseCoord(els.fXmin.value);
      const xmax = parseCoord(els.fXmax.value);
      const ymin = parseCoord(els.fYmin.value);
      const ymax = parseCoord(els.fYmax.value);
      if ([xmin, xmax, ymin, ymax].every(Number.isFinite)) {
        out = out.filter(function (item) {
          const lon = Number(item.longitudX);
          const lat = Number(item.latitudY);
          return Number.isFinite(lat) && Number.isFinite(lon) &&
            lon >= xmin && lon <= xmax && lat >= ymin && lat <= ymax;
        });
      }
    }

    if (els.chkShapefile.checked && state.shapefileGeoJson) {
      out = out.filter(function (item) {
        const lon = Number(item.longitudX);
        const lat = Number(item.latitudY);
        return Number.isFinite(lat) && Number.isFinite(lon) &&
          geoUtils.pointInGeoJson(lon, lat, state.shapefileGeoJson);
      });
    }

    return out;
  }

  async function consultar(page, notificarSiVacio) {
    const reqSeq = ++state.consultaSeq;
    state.page = page;
    setStatus("Consultando sde.inventario_estacion...");
    const filtros = leerFiltrosFormulario();

    try {
      const data = await apiClient.fetchBusqueda(filtros);
      if (reqSeq !== state.consultaSeq) {
        return;
      }
      let listaCompleta = data.mapaItems || data.items || [];
      listaCompleta = aplicarFiltrosLocales(listaCompleta, filtros);

      state.mapaItems = listaCompleta;
      state.total = listaCompleta.length;

      const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;

      const start = (state.page - 1) * PAGE_SIZE;
      state.items = listaCompleta.slice(start, start + PAGE_SIZE);

      renderTabla();
      renderMapa();
      dibujarGeometriasFiltro();
      actualizarResumen();
      setStatus("");

      if (notificarSiVacio && state.total === 0) {
        if (els.chkShapefile.checked && state.shapefileGeoJson) {
          mostrarAlertaSinDatos("La consulta no tiene datos dentro del área del archivo Shapefile cargado.");
        } else if (els.chkBbox.checked) {
          mostrarAlertaSinDatos("La consulta no tiene datos dentro del rectángulo geográfico seleccionado.");
        } else {
          mostrarAlertaSinDatos("La consulta no arrojó datos para los filtros seleccionados.");
        }
      }
    } catch (err) {
      if (reqSeq !== state.consultaSeq) {
        return;
      }
      if (state.allRecords && state.allRecords.length > 0) {
        const listaFallback = aplicarFiltrosLocales(state.allRecords, filtros);
        state.mapaItems = listaFallback;
        state.total = listaFallback.length;
        const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
        if (state.page > totalPages) state.page = totalPages;
        const start = (state.page - 1) * PAGE_SIZE;
        state.items = listaFallback.slice(start, start + PAGE_SIZE);
        renderTabla();
        renderMapa();
        dibujarGeometriasFiltro();
        actualizarResumen();
        setStatus("");
      } else {
        setStatus("Error en consulta: " + err.message);
      }
    }
  }

  function actualizarResumen() {
    els.statTotal.textContent = formatNum(state.total);
    const grupos = geoUtils.agruparPorCoordenadaEstacion(state.mapaItems);
    els.statEstaciones.textContent = formatNum(grupos.length);

    if (els.pageInfo) {
      const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
      els.pageInfo.textContent = "Página " + state.page + " de " + totalPages;
    }
    if (els.btnPrev) els.btnPrev.disabled = state.page <= 1;
    if (els.btnNext) {
      const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
      els.btnNext.disabled = state.page >= totalPages;
    }
  }

  function createCell(text) {
    const td = document.createElement("td");
    td.textContent = text == null ? "" : String(text);
    return td;
  }

  function renderTabla() {
    if (!els.tablaBody) return;
    els.tablaBody.innerHTML = "";
    if (!state.items.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 11;
      td.textContent = "Sin resultados para los filtros actuales.";
      tr.appendChild(td);
      els.tablaBody.appendChild(tr);
      return;
    }

    state.items.forEach(function (item) {
      const tr = document.createElement("tr");
      if (state.selectedId === item.idInventario) {
        tr.classList.add("selected");
      }

      tr.appendChild(createCell(item.idInventario));
      tr.appendChild(createCell(item.proveedor));
      tr.appendChild(createCell(item.tipoDatos));
      tr.appendChild(createCell(item.etiquetaEstacion));
      tr.appendChild(createCell((item.litoral || "") + " / " + (item.departamento || "")));
      tr.appendChild(createCell(item.categoriaEstacion));
      tr.appendChild(createCell(item.disciplinas));
      tr.appendChild(createCell(item.codigosVariables));
      tr.appendChild(createCell((item.fechaInicio || "") + " / " + (item.fechaUltimaVerificacion || "")));

      const tdEstado = document.createElement("td");
      const pill = document.createElement("span");
      const esOp = (item.estadoEstacion || "").indexOf("OP") === 0;
      pill.className = "pill " + (esOp ? "pill-op" : "pill-other");
      pill.textContent = item.estadoEstacion || "-";
      tdEstado.appendChild(pill);
      tr.appendChild(tdEstado);

      const tdDoi = document.createElement("td");
      if (item.doiDatosNormalizados) {
        const a = document.createElement("a");
        a.href = item.doiDatosNormalizados;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.className = "doi-link";
        a.textContent = "Ver DOI";
        a.addEventListener("click", function (ev) { ev.stopPropagation(); });
        tdDoi.appendChild(a);
      } else {
        tdDoi.textContent = "-";
      }
      tr.appendChild(tdDoi);

      tr.addEventListener("click", function () {
        seleccionarConjunto(item.idInventario, true);
      });

      els.tablaBody.appendChild(tr);
    });
  }

  function renderMapa() {
    layerEstaciones.clearLayers();
    const bounds = [];
    const estaciones = geoUtils.agruparPorCoordenadaEstacion(state.mapaItems);

    estaciones.forEach(function (est) {
      const esOp = (est.estadoEstacion || "").indexOf("OP") === 0;
      const color = esOp ? "#0b4a8f" : "#d97706";
      const radius = Math.min(11, 6 + Math.floor(est.series.length / 2));

      const marker = L.circleMarker([est.lat, est.lon], {
        radius: radius,
        color: "#ffffff",
        weight: 1.8,
        fillColor: color,
        fillOpacity: 0.92
      });

      const wrap = document.createElement("div");
      wrap.className = "popup-station";

      const head = document.createElement("div");
      head.className = "popup-station-header";
      head.textContent = est.nombreEstacion + (est.ubicacionEspecifica ? " (" + est.ubicacionEspecifica + ")" : "");
      wrap.appendChild(head);

      const sub = document.createElement("div");
      sub.className = "popup-station-sub";
      sub.textContent = [est.litoral, est.departamento, est.municipio].filter(Boolean).join(" • ") +
        " | Coords: " + est.lat.toFixed(5) + ", " + est.lon.toFixed(5) +
        " | Series: " + est.series.length;
      wrap.appendChild(sub);

      const list = document.createElement("div");
      list.className = "popup-series-list";

      est.series.forEach(function (s) {
        const row = document.createElement("div");
        row.className = "popup-serie-item";

        const info = document.createElement("div");
        info.className = "popup-serie-info";
        const strong = document.createElement("strong");
        strong.textContent = "#" + s.idInventario + " [" + (s.codigosVariables || "-") + "]";
        info.appendChild(strong);
        info.appendChild(document.createElement("br"));
        const nombreParametro = obtenerNombresParametros(s.codigosVariables, s.disciplinas);
        info.appendChild(document.createTextNode([nombreParametro, s.frecuenciaMuestreo].filter(Boolean).join(" • ")));
        row.appendChild(info);

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-mini";
        btn.textContent = "Detalle";
        btn.addEventListener("click", function () {
          seleccionarConjunto(s.idInventario, false);
        });
        row.appendChild(btn);

        list.appendChild(row);
      });

      wrap.appendChild(list);
      marker.bindPopup(wrap, { maxWidth: 340 });

      marker.on("click", function () {
        if (est.series.length === 1) {
          seleccionarConjunto(est.series[0].idInventario, false);
        }
      });

      marker.addTo(layerEstaciones);
      bounds.push([est.lat, est.lon]);
    });

    if (bounds.length > 0 && !els.chkBbox.checked && !els.chkShapefile.checked) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
    }
  }

  function dibujarGeometriasFiltro() {
    layerGeometriaFiltro.clearLayers();

    if (els.chkBbox.checked) {
      const xmin = parseCoord(els.fXmin.value);
      const xmax = parseCoord(els.fXmax.value);
      const ymin = parseCoord(els.fYmin.value);
      const ymax = parseCoord(els.fYmax.value);
      if ([xmin, xmax, ymin, ymax].every(Number.isFinite)) {
        L.rectangle([[ymin, xmin], [ymax, xmax]], {
          color: "#dc2626",
          weight: 2.5,
          dashArray: "6,4",
          fillColor: "#f97316",
          fillOpacity: 0.16,
          interactive: false
        }).addTo(layerGeometriaFiltro);
      }
    }

    if (els.chkShapefile.checked && state.shapefileGeoJson) {
      L.geoJSON(state.shapefileGeoJson, {
        interactive: false,
        style: {
          color: "#7c3aed",
          weight: 2.5,
          fillColor: "#8b5cf6",
          fillOpacity: 0.16
        }
      }).addTo(layerGeometriaFiltro);
    }

    layerEstaciones.eachLayer(function (lyr) {
      if (lyr && typeof lyr.bringToFront === "function") {
        lyr.bringToFront();
      }
    });
  }

  async function seleccionarConjunto(idInventario, centrarMapa) {
    state.selectedId = idInventario;
    renderTabla();
    setStatus("Cargando detalle del registro #" + idInventario + "...");

    try {
      const data = await apiClient.fetchDetalle(idInventario);
      mostrarDetalle(data, centrarMapa);
      setStatus("");
    } catch (err) {
      setStatus("Error cargando detalle: " + err.message);
    }
  }

  function buildMiniTable(headers, rows) {
    if (!rows || !rows.length) {
      const p = document.createElement("p");
      p.style.padding = "8px";
      p.style.margin = "0";
      p.style.fontSize = "12px";
      p.textContent = "Sin registros asociados.";
      return p;
    }

    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    headers.forEach(function (h) {
      const th = document.createElement("th");
      th.textContent = h;
      trHead.appendChild(th);
    });
    thead.appendChild(trHead);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    rows.forEach(function (cols) {
      const tr = document.createElement("tr");
      cols.forEach(function (val) {
        if (val instanceof HTMLElement) {
          const td = document.createElement("td");
          td.appendChild(val);
          tr.appendChild(td);
        } else {
          tr.appendChild(createCell(val));
        }
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function addMetaLine(container, label, valueNodeOrText) {
    const div = document.createElement("div");
    const b = document.createElement("strong");
    b.textContent = label + ": ";
    div.appendChild(b);
    if (valueNodeOrText instanceof HTMLElement) {
      div.appendChild(valueNodeOrText);
    } else {
      div.appendChild(document.createTextNode(valueNodeOrText || "-"));
    }
    container.appendChild(div);
  }

  function mostrarDetalle(data, centrarMapa) {
    const c = data.conjunto;
    els.detalleCard.classList.remove("hidden");
    els.mapAndDetail.classList.add("with-detail");
    setTimeout(function () { map.invalidateSize(); }, 50);

    els.detalleTitulo.textContent = c
      ? "Registro #" + c.idInventario + " — " + (c.nombreEstacion || "")
      : "Detalle";

    els.detalleMeta.innerHTML = "";
    if (c) {
      if (c.tituloMetadato) {
        const titleEl = document.createElement("span");
        titleEl.className = "meta-title";
        titleEl.textContent = c.tituloMetadato;
        els.detalleMeta.appendChild(titleEl);
      }

      addMetaLine(els.detalleMeta, "Estación y ubicación",
        (c.nombreEstacion || "-") + (c.ubicacionEspecifica ? " (" + c.ubicacionEspecifica + ")" : ""));
      addMetaLine(els.detalleMeta, "Litoral / Departamento / Municipio",
        [c.litoral, c.departamento, c.municipio].filter(Boolean).join(" / "));
      addMetaLine(els.detalleMeta, "Coordenadas (latitud_y, longitud_x) / Prof. máx.",
        c.latitudY + ", " + c.longitudX + " | Z máx: " + (c.profundidadMaximaM || 0) + " m");
      addMetaLine(els.detalleMeta, "Proveedor / Procesador",
        (c.proveedor || "-") + " / " + (c.procesador || "-"));
      addMetaLine(els.detalleMeta, "Tipo / Categoría de datos",
        (c.tipoDatos || "-") + " (" + (c.categoriaDatos || "-") + ")");
      addMetaLine(els.detalleMeta, "Modalidad / Plataforma / Categoría estación",
        [c.modalidadObservacion, c.categoriaPlataforma, c.categoriaEstacion].filter(Boolean).join(" • "));
      addMetaLine(els.detalleMeta, "Estado de la estación", c.estadoEstacion || "-");
      addMetaLine(els.detalleMeta, "Fechas (Inicio / Última verificación)",
        (c.fechaInicio || "-") + " a " + (c.fechaUltimaVerificacion || "-") + " (" + (c.frecuenciaMuestreo || "-") + ")");

      if (c.doiDatosNormalizados && /^https?:\/\//i.test(String(c.doiDatosNormalizados).trim())) {
        const aDoi = document.createElement("a");
        aDoi.href = String(c.doiDatosNormalizados).trim();
        aDoi.target = "_blank";
        aDoi.rel = "noopener noreferrer";
        aDoi.className = "doi-link";
        aDoi.textContent = c.doiDatosNormalizados;
        addMetaLine(els.detalleMeta, "Identificador", aDoi);
      } else {
        addMetaLine(els.detalleMeta, "Identificador", c.doiDatosNormalizados || "No registrado");
      }

      if (c.doiDatosAsociados) {
        if (/^https?:\/\//i.test(String(c.doiDatosAsociados).trim())) {
          const aDoiAsoc = document.createElement("a");
          aDoiAsoc.href = String(c.doiDatosAsociados).trim();
          aDoiAsoc.target = "_blank";
          aDoiAsoc.rel = "noopener noreferrer";
          aDoiAsoc.className = "doi-link";
          aDoiAsoc.textContent = c.doiDatosAsociados;
          addMetaLine(els.detalleMeta, "Identificador Datos Asociados", aDoiAsoc);
        } else {
          addMetaLine(els.detalleMeta, "Identificador Datos Asociados", c.doiDatosAsociados);
        }
      }

      if (c.observaciones) {
        addMetaLine(els.detalleMeta, "Observaciones", c.observaciones);
      }

      layerSeleccion.clearLayers();
      const lat = Number(c.latitudY);
      const lon = Number(c.longitudX);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        L.circleMarker([lat, lon], {
          radius: 11,
          color: "#dc2626",
          weight: 2.5,
          fillColor: "#ef4444",
          fillOpacity: 0.45,
          interactive: false
        }).addTo(layerSeleccion);
        if (centrarMapa) {
          map.setView([lat, lon], Math.max(map.getZoom(), 9));
        }
      }
    }

    els.detalleVariables.innerHTML = "";
    const varRows = (data.variables || []).map(function (v) {
      return [v.codigo, v.nombre, v.disciplina];
    });
    els.detalleVariables.appendChild(
      buildMiniTable(["Código BODC", "Parámetro", "Disciplina"], varRows)
    );

    els.detalleSeriesEstacion.innerHTML = "";
    const serieRows = (data.seriesEstacion || []).map(function (s) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-mini";
      btn.textContent = s.idInventario === state.selectedId ? "Actual" : "Ver #" + s.idInventario;
      btn.disabled = s.idInventario === state.selectedId;
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        seleccionarConjunto(s.idInventario, false);
      });

      let urlNode = "-";
      if (s.doiDatosNormalizados && /^https?:\/\//i.test(String(s.doiDatosNormalizados).trim())) {
        const a = document.createElement("a");
        a.href = String(s.doiDatosNormalizados).trim();
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.className = "doi-link";
        a.textContent = "URL";
        urlNode = a;
      }

      return [s.idInventario, s.codigosVariables, s.frecuenciaMuestreo, urlNode, btn];
    });
    els.detalleSeriesEstacion.appendChild(
      buildMiniTable(["No.", "Variables", "Frecuencia", "URL", "Acción"], serieRows)
    );
  }

  function exportarCsv() {
    const lista = state.mapaItems.length ? state.mapaItems : state.items;
    if (!lista.length) {
      alert("No hay resultados cargados para exportar.");
      return;
    }
    const headers = [
      "id_inventario", "codigo_pais", "acronimo_responsable", "acronimo_procesador", "tipo_datos",
      "modalidad_observacion", "categoria_plataforma", "categoria_estacion",
      "litoral", "departamento", "municipio", "ubicacion_especifica", "nombre_estacion",
      "latitud_y", "longitud_x", "estado_estacion", "fecha_inicio", "fecha_ultima_verificacion",
      "frecuencia_muestreo", "profundidad_maxima_m", "cantidad_archivos", "codigos_variables",
      "disciplinas", "metadato_uuid", "titulo_metadato", "doi_datos_normalizados"
    ];
    const csvCell = function (v) {
      const s = v == null ? "" : String(v);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const lines = [headers.join(";")];
    lista.forEach(function (it) {
      lines.push([
        it.idInventario, it.codigoPais, it.proveedor, it.procesador, it.tipoDatos,
        it.modalidadObservacion, it.categoriaPlataforma, it.categoriaEstacion,
        it.litoral, it.departamento, it.municipio, it.ubicacionEspecifica, it.nombreEstacion,
        it.latitudY, it.longitudX, it.estadoEstacion, it.fechaInicio, it.fechaUltimaVerificacion,
        it.frecuenciaMuestreo, it.profundidadMaximaM, it.cantidadArchivos, it.codigosVariables,
        it.disciplinas, it.metadatoUuid, it.tituloMetadato, it.doiDatosNormalizados
      ].map(csvCell).join(";"));
    });

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "inventario_m5_for_183_filtrado.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const combosAnidados = [
    els.fProveedor,
    els.fTipoDatos,
    els.fCategoriaPlataforma,
    els.fModalidadObservacion,
    els.fCategoriaEstacion,
    els.fDisciplina,
    els.fParametro,
    els.fAnioIni,
    els.fAnioFin,
    els.fPais,
    els.fDepartamento
  ];

  combosAnidados.forEach(function (selectEl) {
    if (!selectEl) return;
    selectEl.addEventListener("change", function () {
      actualizarCombosAnidados();
    });
  });

  els.chkShapefile.addEventListener("change", function () {
    els.boxShapefile.classList.toggle("hidden", !els.chkShapefile.checked);
    dibujarGeometriasFiltro();
  });

  els.inShapefile.addEventListener("change", async function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    els.shpStatus.textContent = "Procesando archivo " + file.name + "...";
    try {
      state.shapefileGeoJson = await geoUtils.parseShapefileOrGeoJson(file);
      els.shpStatus.textContent = "Polígono cargado: " + file.name;
      dibujarGeometriasFiltro();
      const tempLayer = L.geoJSON(state.shapefileGeoJson);
      if (tempLayer.getBounds().isValid()) {
        map.fitBounds(tempLayer.getBounds(), { padding: [25, 25] });
      }
      consultar(1, true);
    } catch (err) {
      state.shapefileGeoJson = null;
      els.shpStatus.textContent = "Error leyendo shapefile: " + err.message;
    }
  });

  els.btnLimpiarShp.addEventListener("click", function () {
    state.shapefileGeoJson = null;
    els.inShapefile.value = "";
    els.shpStatus.textContent = "Seleccione un archivo .zip con el Shapefile";
    dibujarGeometriasFiltro();
    consultar(1, false);
  });

  function actualizarModoDibujoBbox(activo) {
    state.drawingBbox = Boolean(activo);
    state.bboxFirstPoint = null;
    layerBboxPreview.clearLayers();
    els.btnDibujarBbox.classList.toggle("active", state.drawingBbox);
    map.getContainer().classList.toggle("drawing-bbox-cursor", state.drawingBbox);
    if (state.drawingBbox) {
      els.btnDibujarBbox.textContent = "Cancelar dibujo";
      setStatus("Haz clic en la primera esquina del rectángulo sobre el mapa.");
    } else {
      els.btnDibujarBbox.textContent = "Dibujar en el mapa";
    }
  }

  els.chkBbox.addEventListener("change", function () {
    els.boxBbox.classList.toggle("hidden", !els.chkBbox.checked);
    if (!els.chkBbox.checked) {
      actualizarModoDibujoBbox(false);
    }
    dibujarGeometriasFiltro();
  });

  els.btnUsarVistaBbox.addEventListener("click", function () {
    actualizarModoDibujoBbox(false);
    const b = map.getBounds();
    els.fXmin.value = b.getWest().toFixed(4);
    els.fXmax.value = b.getEast().toFixed(4);
    els.fYmin.value = b.getSouth().toFixed(4);
    els.fYmax.value = b.getNorth().toFixed(4);
    dibujarGeometriasFiltro();
    consultar(1, true);
  });

  els.btnDibujarBbox.addEventListener("click", function () {
    actualizarModoDibujoBbox(!state.drawingBbox);
  });

  map.on("mousemove", function (ev) {
    if (!state.drawingBbox || !state.bboxFirstPoint) return;
    layerBboxPreview.clearLayers();
    const p1 = state.bboxFirstPoint;
    const p2 = ev.latlng;
    L.circleMarker(p1, {
      radius: 5,
      color: "#ffffff",
      weight: 2,
      fillColor: "#dc2626",
      fillOpacity: 1
    }).addTo(layerBboxPreview);
    L.rectangle([p1, p2], {
      color: "#dc2626",
      weight: 2.5,
      dashArray: "6,4",
      fillColor: "#f97316",
      fillOpacity: 0.22
    }).addTo(layerBboxPreview);
  });

  map.on("click", function (ev) {
    if (!state.drawingBbox) return;
    if (!state.bboxFirstPoint) {
      state.bboxFirstPoint = ev.latlng;
      layerBboxPreview.clearLayers();
      L.circleMarker(ev.latlng, {
        radius: 5,
        color: "#ffffff",
        weight: 2,
        fillColor: "#dc2626",
        fillOpacity: 1
      }).addTo(layerBboxPreview);
      setStatus("Esquina 1 fijada (" + ev.latlng.lat.toFixed(3) + ", " + ev.latlng.lng.toFixed(3) + "). Mueve el mouse y haz clic en la esquina opuesta.");
    } else {
      const p1 = state.bboxFirstPoint;
      const p2 = ev.latlng;
      els.fXmin.value = Math.min(p1.lng, p2.lng).toFixed(4);
      els.fXmax.value = Math.max(p1.lng, p2.lng).toFixed(4);
      els.fYmin.value = Math.min(p1.lat, p2.lat).toFixed(4);
      els.fYmax.value = Math.max(p1.lat, p2.lat).toFixed(4);
      actualizarModoDibujoBbox(false);
      dibujarGeometriasFiltro();
      consultar(1, true);
    }
  });

  els.btnBuscar.addEventListener("click", function () { consultar(1, true); });

  els.btnLimpiar.addEventListener("click", function () {
    els.fProveedor.value = "";
    els.fTipoDatos.value = "";
    els.fCategoriaPlataforma.value = "";
    els.fModalidadObservacion.value = "";
    els.fCategoriaEstacion.value = "";
    els.fDisciplina.value = "";
    els.fParametro.value = "";
    els.fAnioIni.value = "";
    els.fAnioFin.value = "";
    els.fPais.value = "";
    els.fDepartamento.value = "";
    actualizarCombosAnidados();
    els.chkShapefile.checked = false;
    els.boxShapefile.classList.add("hidden");
    state.shapefileGeoJson = null;
    els.inShapefile.value = "";
    els.shpStatus.textContent = "Seleccione un archivo .zip con el Shapefile";
    els.chkBbox.checked = false;
    els.boxBbox.classList.add("hidden");
    els.fXmin.value = "";
    els.fXmax.value = "";
    els.fYmin.value = "";
    els.fYmax.value = "";
    actualizarModoDibujoBbox(false);
    layerGeometriaFiltro.clearLayers();
    consultar(1, false);
  });

  if (els.btnPrev) {
    els.btnPrev.addEventListener("click", function () {
      if (state.page > 1) consultar(state.page - 1);
    });
  }
  if (els.btnNext) {
    els.btnNext.addEventListener("click", function () {
      consultar(state.page + 1);
    });
  }
  els.btnExportarCsv.addEventListener("click", exportarCsv);
  els.btnCerrarDetalle.addEventListener("click", function () {
    els.detalleCard.classList.add("hidden");
    els.mapAndDetail.classList.remove("with-detail");
    layerSeleccion.clearLayers();
    state.selectedId = null;
    renderTabla();
    setTimeout(function () { map.invalidateSize(); }, 50);
  });

  cargarFiltros().then(function () {
    if (state.consultaSeq === 0) {
      consultar(1);
    }
  });
})();
