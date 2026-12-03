const { roundCurrency } = require('../utils/calculator');

const TROY_OUNCE_IN_GRAMS = 31.1034768;
const DEFAULT_BASELINE_24K_INR = 7850; // Reference fallback if offline and no cache exists

function buildRatesFrom24K(rate24K) {
  const r24 = roundCurrency(rate24K);
  return {
    '24K': r24,
    '22K': roundCurrency((r24 * 22) / 24),
    '21K': roundCurrency((r24 * 21) / 24),
    '18K': roundCurrency((r24 * 18) / 24),
  };
}

function createGoldRateService({ db, fetchFn = globalThis.fetch } = {}) {
  let memoryCache = null;
  const MEMORY_TTL_MS = 60 * 1000;

  async function fetchFromGoldApiIo() {
    const apiKey = process.env.GOLD_API_KEY;
    if (!apiKey) return null;

    const res = await fetchFn('https://www.goldapi.io/api/XAU/INR', {
      headers: {
        'x-access-token': apiKey,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      throw new Error(`GoldAPI.io returned HTTP ${res.status}`);
    }
    const json = await res.json();
    const gram24k =
      Number(json.price_gram_24k) ||
      (Number(json.price) ? Number(json.price) / TROY_OUNCE_IN_GRAMS : 0);
    if (!Number.isFinite(gram24k) || gram24k <= 0) {
      throw new Error('GoldAPI.io returned invalid price payload');
    }
    return {
      rates: {
        '24K': roundCurrency(gram24k),
        '22K': roundCurrency(Number(json.price_gram_22k) || (gram24k * 22) / 24),
        '21K': roundCurrency(Number(json.price_gram_21k) || (gram24k * 21) / 24),
        '18K': roundCurrency(Number(json.price_gram_18k) || (gram24k * 18) / 24),
      },
      source: 'GoldAPI.io (Live)',
    };
  }

  async function fetchFromGoldPriceOrg() {
    const res = await fetchFn('https://data-asg.goldprice.org/dbXRates/INR', {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AurumJewelleryCalculator/1.0',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      throw new Error(`GoldPrice.org returned HTTP ${res.status}`);
    }
    const json = await res.json();
    const item = Array.isArray(json.items) ? json.items[0] : null;
    const xauInrPerOz = item ? Number(item.xauPrice) : 0;
    if (!Number.isFinite(xauInrPerOz) || xauInrPerOz <= 0) {
      throw new Error('GoldPrice.org returned invalid XAU/INR price');
    }
    const gram24k = xauInrPerOz / TROY_OUNCE_IN_GRAMS;
    return {
      rates: buildRatesFrom24K(gram24k),
      source: 'Live Spot Feed (XAU/INR)',
    };
  }

  async function fetchFromGoldApiAndFx() {
    const [goldRes, fxRes] = await Promise.all([
      fetchFn('https://api.gold-api.com/price/XAU', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      }),
      fetchFn('https://open.er-api.com/v6/latest/USD', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      }),
    ]);

    if (!goldRes.ok) {
      throw new Error(`Gold-API returned HTTP ${goldRes.status}`);
    }
    if (!fxRes.ok) {
      throw new Error(`FX API returned HTTP ${fxRes.status}`);
    }

    const goldJson = await goldRes.json();
    const fxJson = await fxRes.json();
    const xauUsd = Number(goldJson.price);
    const usdInr = Number(fxJson?.rates?.INR);

    if (!Number.isFinite(xauUsd) || xauUsd <= 0 || !Number.isFinite(usdInr) || usdInr <= 0) {
      throw new Error('Invalid spot or FX conversion data');
    }

    const gram24k = (xauUsd * usdInr) / TROY_OUNCE_IN_GRAMS;
    return {
      rates: buildRatesFrom24K(gram24k),
      source: 'Live Spot + FX (XAU/USD × INR)',
    };
  }

  async function getGoldRates({ forceRefresh = false } = {}) {
    if (
      !forceRefresh &&
      memoryCache &&
      Date.now() - memoryCache.fetchedAtMs < MEMORY_TTL_MS
    ) {
      return memoryCache.payload;
    }

    const errors = [];
    const providers = [
      ...(process.env.GOLD_API_KEY ? [fetchFromGoldApiIo] : []),
      fetchFromGoldPriceOrg,
      fetchFromGoldApiAndFx,
    ];

    for (const provider of providers) {
      try {
        const result = await provider();
        if (result) {
          const updatedAt = new Date().toISOString();
          if (db && db.saveCachedGoldRates) {
            await db.saveCachedGoldRates(result.rates, result.source, updatedAt);
          }
          const payload = {
            status: 'live',
            currency: 'INR',
            unit: 'per_gram',
            rates: result.rates,
            source: result.source,
            updatedAt,
            warning: null,
          };
          memoryCache = { fetchedAtMs: Date.now(), payload };
          return payload;
        }
      } catch (err) {
        errors.push(err.message || String(err));
      }
    }

    // Fallback to DB cache if live providers fail
    const cached = db && db.getCachedGoldRates ? await db.getCachedGoldRates() : null;
    if (cached && cached.rates) {
      const payload = {
        status: 'cached',
        currency: 'INR',
        unit: 'per_gram',
        rates: cached.rates,
        source: `${cached.source} (Cached)`,
        updatedAt: cached.updatedAt,
        warning: `Live API unavailable (${errors[0] || 'network error'}). Showing last saved market rates.`,
      };
      memoryCache = { fetchedAtMs: Date.now(), payload };
      return payload;
    }

    // Baseline reference rates when completely offline on first run
    const fallbackRates = buildRatesFrom24K(DEFAULT_BASELINE_24K_INR);
    const payload = {
      status: 'fallback',
      currency: 'INR',
      unit: 'per_gram',
      rates: fallbackRates,
      source: 'Reference Fallback Rate (Offline)',
      updatedAt: new Date().toISOString(),
      warning: `Live Gold Rate API could not be reached (${errors[0] || 'offline'}). Using baseline reference rates; you may manually adjust the Gold Rate field.`,
    };
    return payload;
  }

  return {
    getGoldRates,
    buildRatesFrom24K,
  };
}

module.exports = {
  createGoldRateService,
  buildRatesFrom24K,
  DEFAULT_BASELINE_24K_INR,
};
