(function (global) {
  "use strict";

  const ctxMatch = (global.location && global.location.pathname ? global.location.pathname : "").match(/^(\/[^/]+)\//);
  const CTX_PATH = ctxMatch ? ctxMatch[1] : "/datosDimar";
  const API_URL = CTX_PATH + "/visorConsulta/api";

  async function requestJson(queryString) {
    const res = await fetch(API_URL + "?" + queryString);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "HTTP " + res.status);
    }
    return data;
  }

  function fetchFiltros() {
    return requestJson("accion=filtros");
  }

  function fetchBusqueda(filtros) {
    const params = new URLSearchParams();
    params.set("accion", "buscar");
    params.set("page", "1");
    params.set("size", "500");

    Object.keys(filtros || {}).forEach(function (k) {
      const val = filtros[k];
      if (val !== null && val !== undefined && String(val).trim() !== "") {
        params.set(k, String(val).trim());
      }
    });

    return requestJson(params.toString());
  }

  function fetchDetalle(idInventario) {
    return requestJson("accion=detalle&idConjunto=" + encodeURIComponent(idInventario));
  }

  global.VisorApiClient = {
    fetchFiltros: fetchFiltros,
    fetchBusqueda: fetchBusqueda,
    fetchDetalle: fetchDetalle
  };
})(window);
