const ALLOWED_HOSTS = new Set([
  'api.frankfurter.dev',
  'api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'hu.wikipedia.org'
]);

export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const rawUrl = new URL(request.url).searchParams.get('url');
    if (!rawUrl) {
      return new Response(JSON.stringify({ error: 'Hiányzó url paraméter.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
      });
    }

    let parsedTarget;
    try {
      parsedTarget = new URL(rawUrl);
    } catch {
      return new Response(JSON.stringify({ error: 'Érvénytelen cél URL.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
      });
    }

    if (parsedTarget.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsedTarget.hostname)) {
      return new Response(JSON.stringify({ error: 'Nem engedélyezett cél-host.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
      });
    }

    const upstream = await fetch(parsedTarget.toString(), {
      headers: {
        'User-Agent': 'Aether-Szalon/1.7',
        'Accept': 'application/json'
      },
      cf: { cacheTtl: 120, cacheEverything: true }
    });

    const bodyText = await upstream.text();
    const contentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8';

    return new Response(bodyText, {
      status: upstream.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=120',
        ...cors
      }
    });
  }
};
