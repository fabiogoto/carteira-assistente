const validTicker = /^[A-Z0-9.\-^]{1,16}$/;

export default async (request) => {
  const url = new URL(request.url);
  const tickers = [...new Set((url.searchParams.get("tickers") || "")
    .split(",")
    .map((ticker) => ticker.trim().toUpperCase())
    .filter((ticker) => validTicker.test(ticker)))].slice(0, 20);

  if (!tickers.length) {
    return Response.json({ error: "Informe ao menos um ticker válido." }, { status: 400 });
  }

  const token = Netlify.env.get("BRAPI_TOKEN");
  if (!token && tickers.length > 1) {
    return Response.json({ error: "Configure BRAPI_TOKEN no Netlify para consultar vários ativos de uma vez." }, { status: 503 });
  }
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const upstream = await fetch(`https://brapi.dev/api/quote/${encodeURIComponent(tickers.join(","))}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    const payload = await upstream.json();
    if (!upstream.ok) {
      return Response.json({ error: "A provedora não conseguiu consultar esses ativos." }, { status: upstream.status });
    }

    const results = (payload.results || []).map((quote) => ({
      symbol: quote.symbol,
      price: Number(quote.regularMarketPrice),
      currency: quote.currency || "BRL",
      updatedAt: quote.regularMarketTime || payload.requestedAt || null,
      changePercent: Number(quote.regularMarketChangePercent),
    })).filter((quote) => Number.isFinite(quote.price));

    return Response.json({ results, requestedAt: payload.requestedAt || new Date().toISOString() }, {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=60" },
    });
  } catch {
    return Response.json({ error: "Não foi possível acessar a provedora de cotações agora." }, { status: 502 });
  }
};

export const config = {
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip"],
    windowSize: 60,
    windowLimit: 30,
  },
};
