(function (global) {
  "use strict";

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInPolygonCoords(lon, lat, rings) {
    if (!rings || !rings.length) return false;
    if (!pointInRing(lon, lat, rings[0])) return false;
    for (let k = 1; k < rings.length; k++) {
      if (pointInRing(lon, lat, rings[k])) return false;
    }
    return true;
  }

  function pointInGeometry(lon, lat, geom) {
    if (!geom) return false;
    if (geom.type === "Polygon") {
      return pointInPolygonCoords(lon, lat, geom.coordinates);
    }
    if (geom.type === "MultiPolygon") {
      for (let i = 0; i < geom.coordinates.length; i++) {
        if (pointInPolygonCoords(lon, lat, geom.coordinates[i])) return true;
      }
      return false;
    }
    if (geom.type === "GeometryCollection" && geom.geometries) {
      return geom.geometries.some(function (g) { return pointInGeometry(lon, lat, g); });
    }
    return false;
  }

  function pointInGeoJson(lon, lat, geojson) {
    if (!geojson) return true;
    if (geojson.type === "FeatureCollection" && geojson.features) {
      return geojson.features.some(function (f) { return pointInGeometry(lon, lat, f.geometry); });
    }
    if (geojson.type === "Feature") {
      return pointInGeometry(lon, lat, geojson.geometry);
    }
    if (Array.isArray(geojson)) {
      return geojson.some(function (g) { return pointInGeoJson(lon, lat, g); });
    }
    return pointInGeometry(lon, lat, geojson);
  }

  async function parseShapefileOrGeoJson(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".geojson") || name.endsWith(".json")) {
      const txt = await file.text();
      return JSON.parse(txt);
    }
    if (typeof global.shp === "function") {
      const buf = await file.arrayBuffer();
      return await global.shp(buf);
    }
    throw new Error("Librería shpjs no disponible.");
  }

  function agruparPorCoordenadaEstacion(items) {
    const gruposMap = new Map();
    (items || []).forEach(function (item) {
      const lon = Number(item.longitudX);
      const lat = Number(item.latitudY);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return;
      const key = lat.toFixed(6) + "_" + lon.toFixed(6);
      if (!gruposMap.has(key)) {
        gruposMap.set(key, {
          key: key,
          lat: lat,
          lon: lon,
          nombreEstacion: item.nombreEstacion || item.etiquetaEstacion || "-",
          ubicacionEspecifica: item.ubicacionEspecifica || "",
          litoral: item.litoral || "",
          departamento: item.departamento || "",
          municipio: item.municipio || "",
          categoriaEstacion: item.categoriaEstacion || "",
          categoriaPlataforma: item.categoriaPlataforma || "",
          estadoEstacion: item.estadoEstacion || "",
          series: []
        });
      }
      gruposMap.get(key).series.push(item);
    });
    return Array.from(gruposMap.values());
  }

  global.VisorGeoUtils = {
    pointInGeoJson: pointInGeoJson,
    parseShapefileOrGeoJson: parseShapefileOrGeoJson,
    agruparPorCoordenadaEstacion: agruparPorCoordenadaEstacion
  };
})(window);
