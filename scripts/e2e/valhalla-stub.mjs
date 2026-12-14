import { createServer } from 'node:http';

// Stub determinista de Valhalla para pruebas E2E sin depender del servidor demo externo.
// Responde el contrato que espera NatureMaps-Backend/src/services/valhalla.ts (precision 6).

const PORT = Number(process.env.VALHALLA_STUB_PORT) || 4100;

function encodeSigned(value) {
  let v = value < 0 ? ~(value << 1) : value << 1;
  let out = '';
  while (v >= 0x20) {
    out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  out += String.fromCharCode(v + 63);
  return out;
}

function encodePolyline(points, precision = 6) {
  const factor = 10 ** precision;
  let prevLat = 0;
  let prevLon = 0;
  let encoded = '';
  for (const point of points) {
    const lat = Math.round(point.lat * factor);
    const lon = Math.round(point.lon * factor);
    encoded += encodeSigned(lat - prevLat);
    encoded += encodeSigned(lon - prevLon);
    prevLat = lat;
    prevLon = lon;
  }
  return encoded;
}

function approxKm(a, b) {
  const dLat = (b.lat - a.lat) * 111.32;
  const dLon = (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

const server = createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (req.method === 'POST' && req.url === '/route') {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      let locations = [
        { lat: 39.4699, lon: -0.3763 },
        { lat: 39.4661, lon: -0.3605 },
      ];
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (Array.isArray(parsed?.locations) && parsed.locations.length >= 2) {
          locations = parsed.locations.map((loc) => ({
            lat: Number(loc.lat) || 39.47,
            lon: Number(loc.lon) || -0.37,
          }));
        }
      } catch {
        // usa coordenadas por defecto
      }

      let km = 0;
      for (let i = 1; i < locations.length; i++) {
        km += approxKm(locations[i - 1], locations[i]);
      }
      const length = Math.max(0.2, Number(km.toFixed(3)));
      const time = Math.max(120, Math.round(length * 800));
      const shape = encodePolyline(locations, 6);

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        trip: {
          status: 0,
          summary: { length, time },
          legs: [{ shape, summary: { length, time } }],
        },
      }));
    });
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Valhalla E2E stub listening on http://127.0.0.1:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
