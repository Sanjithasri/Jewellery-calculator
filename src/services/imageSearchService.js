const CATEGORY_QUERY_HINTS = {
  Necklaces: 'Indian gold necklace product photo',
  Chains: 'gold chain jewellery product photo',
  Bangles: 'gold bangle jewellery product photo',
  Bracelets: 'gold bracelet jewellery product photo',
  Earrings: 'Indian gold earrings product photo',
  Rings: 'gold ring jewellery product photo',
  Pendants: 'gold pendant jewellery product photo',
  Mangalsutra: 'Indian gold mangalsutra necklace product photo',
  Anklets: 'Indian gold anklet payal jewellery photo',
  'Waist Belts / Vaddanam': 'South Indian gold vaddanam waist belt jewellery',
  'Nose Jewellery': 'Indian gold nose pin nath jewellery',
  'Jewellery Sets': 'Indian bridal gold jewellery set necklace earrings',
};

// Broad terms used when specific queries find nothing (Commons needs every word to match)
const CATEGORY_BROAD_TERMS = {
  Necklaces: ['necklace jewellery', 'gold necklace'],
  Chains: ['chain jewellery', 'gold chain'],
  Bangles: ['bangle jewellery', 'gold bangles'],
  Bracelets: ['bracelet jewellery', 'gold bracelet'],
  Earrings: ['earrings jewellery', 'gold earrings'],
  Rings: ['ring jewellery', 'gold ring'],
  Pendants: ['pendant jewellery', 'gold pendant'],
  Mangalsutra: ['mangalsutra', 'mangalsutra jewellery'],
  Anklets: ['anklet jewellery', 'payal anklet'],
  'Waist Belts / Vaddanam': ['vaddanam', 'waist belt jewellery', 'kamarbandh'],
  'Nose Jewellery': ['nose ring jewellery', 'nath nose', 'nose pin'],
  'Jewellery Sets': ['jewellery set', 'bridal jewellery'],
};

const ALLOWED_IMAGE_MIME = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function buildImageSearchQuery(product) {
  const name = String(product?.jewellery_name || '').trim();
  const category = String(product?.category || '').trim();
  const subcategory = String(product?.subcategory || '').trim();

  // Specific clean queries inspired by traditional Indian & fine gold jewellery
  const subLower = subcategory.toLowerCase();
  const catLower = category.toLowerCase();

  if (subLower.includes('temple') && catLower.includes('necklace')) {
    return 'Indian temple gold necklace product photo';
  }
  if (subLower.includes('jhumka')) {
    return 'Traditional Indian gold jhumka product photo';
  }
  if (subLower.includes('antique') && catLower.includes('bangle')) {
    return 'Antique gold bangle product photo';
  }
  if (subLower.includes('solitaire') && catLower.includes('ring')) {
    return 'Gold solitaire ring product photo';
  }
  if (subLower.includes('kasu')) {
    return 'Indian kasu mala gold coin necklace jewellery';
  }
  if (subLower.includes('chandbali')) {
    return 'Indian gold chandbali earrings product photo';
  }
  if (subLower.includes('vaddanam') || subLower.includes('oddiyanam') || subLower.includes('kamarbandh')) {
    return 'Indian gold vaddanam waist belt jewellery';
  }
  if (subLower.includes('nath')) {
    return 'Indian gold bridal nath nose ring jewellery';
  }

  if (subcategory) {
    const baseHint = catLower.includes('set')
      ? 'Indian bridal gold jewellery'
      : 'gold jewellery product photo';
    return `${subcategory} ${baseHint}`.trim();
  }

  if (CATEGORY_QUERY_HINTS[category]) {
    return CATEGORY_QUERY_HINTS[category];
  }

  return `${name || category || 'gold jewellery'} product photo`.trim();
}

function buildFallbackSearchQuery(product) {
  const category = String(product?.category || '').trim();
  return CATEGORY_QUERY_HINTS[category] || `${category || 'gold'} jewellery`;
}

// Specific -> broad. Each step is only tried if the previous one found nothing.
function buildQueryLadder(product, firstQuery) {
  const category = String(product?.category || '').trim();
  const subcategory = String(product?.subcategory || '').trim();
  const steps = [firstQuery, buildFallbackSearchQuery(product)];
  if (subcategory) steps.push(`${subcategory} ${category}`.trim());
  steps.push(...(CATEGORY_BROAD_TERMS[category] || []), 'gold jewellery');
  return [...new Set(steps.map((q) => String(q || '').trim()).filter(Boolean))].slice(0, 6);
}

function isPermittedWikimediaLicense(licenseShortName) {
  const lic = String(licenseShortName || '').trim();
  if (!lic) return false;
  if (/\b(NC|ND|NonCommercial|NoDerivs|Copyrighted|Fair use)\b/i.test(lic)) {
    return false;
  }
  return /^(CC0|CC-BY|CC BY|Public domain|PDM|PD-)/i.test(lic);
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectMagicMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function createImageSearchService({ fetchFn = globalThis.fetch } = {}) {
  function getConfiguredProviders() {
    const providers = [];
    if (process.env.PEXELS_API_KEY) {
      providers.push({ id: 'pexels', name: 'Pexels', license: 'Pexels License (Free Commercial Use)' });
    }
    if (process.env.UNSPLASH_ACCESS_KEY) {
      providers.push({ id: 'unsplash', name: 'Unsplash', license: 'Unsplash License (Free Use)' });
    }
    if (process.env.PIXABAY_API_KEY) {
      providers.push({ id: 'pixabay', name: 'Pixabay', license: 'Pixabay Content License' });
    }
    providers.push({
      id: 'wikimedia',
      name: 'Wikimedia Commons',
      license: 'Open Licenses (CC0 / CC-BY / CC-BY-SA / Public Domain)',
    });
    return providers;
  }

  async function searchPexels(query, perPage = 8) {
    const key = process.env.PEXELS_API_KEY;
    if (!key) return [];
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(
      query
    )}&per_page=${perPage}`;
    const res = await fetchFn(url, {
      headers: { Authorization: key, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Pexels API HTTP ${res.status}`);
    const json = await res.json();
    return (json.photos || []).map((p) => ({
      candidateId: `pexels:${p.id}`,
      provider: 'Pexels',
      title: p.alt || query,
      previewUrl: p.src?.medium || p.src?.small,
      downloadUrl: p.src?.large || p.src?.medium,
      width: p.width || 0,
      height: p.height || 0,
      license: 'Pexels License',
      attribution: p.photographer || 'Pexels Photographer',
      sourcePageUrl: p.url || '',
    }));
  }

  async function searchUnsplash(query, perPage = 8) {
    const key = process.env.UNSPLASH_ACCESS_KEY;
    if (!key) return [];
    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
      query
    )}&per_page=${perPage}&content_filter=high`;
    const res = await fetchFn(url, {
      headers: {
        Authorization: `Client-ID ${key}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Unsplash API HTTP ${res.status}`);
    const json = await res.json();
    return (json.results || []).map((p) => ({
      candidateId: `unsplash:${p.id}`,
      provider: 'Unsplash',
      title: p.alt_description || p.description || query,
      previewUrl: p.urls?.small || p.urls?.thumb,
      downloadUrl: p.urls?.regular || p.urls?.small,
      unsplashDownloadLocation: p.links?.download_location || '',
      width: p.width || 0,
      height: p.height || 0,
      license: 'Unsplash License',
      attribution: p.user?.name || 'Unsplash Creator',
      sourcePageUrl: p.links?.html || '',
    }));
  }

  async function searchPixabay(query, perPage = 8) {
    const key = process.env.PIXABAY_API_KEY;
    if (!key) return [];
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(
      key
    )}&q=${encodeURIComponent(query)}&image_type=photo&safesearch=true&per_page=${perPage}`;
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Pixabay API HTTP ${res.status}`);
    const json = await res.json();
    return (json.hits || []).map((p) => ({
      candidateId: `pixabay:${p.id}`,
      provider: 'Pixabay',
      title: p.tags || query,
      previewUrl: p.webformatURL || p.previewURL,
      downloadUrl: p.largeImageURL || p.webformatURL,
      width: p.imageWidth || 0,
      height: p.imageHeight || 0,
      license: 'Pixabay License',
      attribution: p.user || 'Pixabay Creator',
      sourcePageUrl: p.pageURL || '',
    }));
  }

  async function searchWikimedia(query, limit = 10) {
    const searchQuery = `${query} filetype:bitmap`;
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrsearch=${encodeURIComponent(searchQuery)}&gsrlimit=${limit}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=800&format=json&origin=*`;

    const res = await fetchFn(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AurumAtelierJewelleryApp/1.0 (Authorized CC/PD image lookup)',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) throw new Error(`Wikimedia Commons API HTTP ${res.status}`);
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});

    const candidates = [];
    for (const page of pages) {
      const info = Array.isArray(page.imageinfo) ? page.imageinfo[0] : null;
      if (!info) continue;
      if (!ALLOWED_IMAGE_MIME[String(info.mime || '').toLowerCase()]) continue;
      if (Number(info.width) < 300 || Number(info.height) < 250) continue;

      const meta = info.extmetadata || {};
      const licenseShort = stripHtml(meta.LicenseShortName?.value || '');
      if (!isPermittedWikimediaLicense(licenseShort)) continue;

      const artist = stripHtml(meta.Artist?.value || '') || 'Wikimedia Commons Contributor';
      const titleClean = String(page.title || '')
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '')
        .replace(/_/g, ' ');

      // Prefer 800px thumburl for fast clean download, fallback to full url
      const dlUrl = info.thumburl || info.url;
      const prevUrl = info.thumburl || info.url;
      if (!dlUrl || !dlUrl.startsWith('https://')) continue;

      candidates.push({
        candidateId: `wikimedia:${page.pageid}`,
        provider: 'Wikimedia Commons',
        title: titleClean || query,
        previewUrl: prevUrl,
        downloadUrl: dlUrl,
        width: info.thumbwidth || info.width || 0,
        height: info.thumbheight || info.height || 0,
        license: licenseShort,
        attribution: artist.slice(0, 120),
        sourcePageUrl: info.descriptionurl || '',
      });
    }
    return candidates;
  }

  async function searchCandidates({ query, product = null, limit = 8 } = {}) {
    const primaryQuery = String(query || buildImageSearchQuery(product)).trim();
    const errors = [];
    let candidates = [];

    const runProviders = async (q) => {
      const results = [];
      const tasks = [];
      if (process.env.PEXELS_API_KEY) tasks.push(searchPexels(q, limit));
      if (process.env.UNSPLASH_ACCESS_KEY) tasks.push(searchUnsplash(q, limit));
      if (process.env.PIXABAY_API_KEY) tasks.push(searchPixabay(q, limit));
      tasks.push(searchWikimedia(q, limit + 4));

      const settled = await Promise.allSettled(tasks);
      for (const s of settled) {
        if (s.status === 'fulfilled') {
          results.push(...s.value);
        } else {
          errors.push(s.reason?.message || 'Provider error');
        }
      }
      return results;
    };

    // Try the specific query first, then progressively broader ones until something is found
    let usedQuery = primaryQuery;
    const ladder = product ? buildQueryLadder(product, primaryQuery) : [primaryQuery];
    for (const q of ladder) {
      candidates = await runProviders(q);
      if (candidates.length > 0) {
        usedQuery = q;
        break;
      }
    }

    // Deduplicate candidates by downloadUrl
    const seen = new Set();
    const unique = [];
    for (const c of candidates) {
      if (!c.downloadUrl || seen.has(c.downloadUrl)) continue;
      seen.add(c.downloadUrl);
      unique.push(c);
    }

    return {
      query: usedQuery,
      candidates: unique.slice(0, limit * 2),
      errors,
      providers: getConfiguredProviders(),
    };
  }

  async function downloadAndValidateImage(candidate) {
    const downloadUrl = String(candidate?.downloadUrl || '').trim();
    if (!downloadUrl.startsWith('https://')) {
      throw new Error('Only secure HTTPS image URLs from authorized providers are permitted.');
    }

    const res = await fetchFn(downloadUrl, {
      headers: {
        Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8',
        'User-Agent': 'AurumAtelierJewelleryApp/1.0',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      throw new Error(`Image download failed with HTTP ${res.status}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    // 12 bytes is the least the magic-byte check can read; a valid minimal PNG/WebP is only ~70 bytes.
    // Content validity is enforced by the magic-byte check below, not by a size floor.
    if (buffer.length < 12 || buffer.length > 5 * 1024 * 1024) {
      throw new Error('Downloaded file is empty or exceeds 5 MB limit.');
    }

    const headerMime = String(res.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const magicMime = detectMagicMime(buffer);
    const resolvedMime = magicMime || (ALLOWED_IMAGE_MIME[headerMime] ? headerMime : null);

    if (!resolvedMime || !ALLOWED_IMAGE_MIME[resolvedMime]) {
      throw new Error(
        `Downloaded content is not a valid PNG, JPEG, or WebP photograph (got ${headerMime || 'unknown'}).`
      );
    }

    // Trigger Unsplash download attribution endpoint if applicable
    if (candidate.unsplashDownloadLocation && process.env.UNSPLASH_ACCESS_KEY) {
      try {
        await fetchFn(candidate.unsplashDownloadLocation, {
          headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` },
          signal: AbortSignal.timeout(3000),
        });
      } catch {
        // Non-blocking attribution ping
      }
    }

    return {
      buffer,
      mimeType: resolvedMime,
      ext: ALLOWED_IMAGE_MIME[resolvedMime],
    };
  }

  // ---- Live reference photos (not stored): one search per query, cached for 1 hour.
  const REFERENCE_TTL_MS = 60 * 60 * 1000;
  const REFERENCE_RETRY_MS = 60 * 1000; // retry sooner when nothing/an error came back
  const referenceCache = new Map(); // query -> { expires, promise }

  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) >>> 0;
    return h;
  }

  async function getReferenceImage(product) {
    const query = buildImageSearchQuery(product);
    const now = Date.now();
    let entry = referenceCache.get(query);
    if (!entry || entry.expires < now) {
      const promise = searchCandidates({ query, product, limit: 10 })
        .then((r) => r.candidates.filter((c) => String(c.previewUrl || '').startsWith('https://')))
        .catch(() => []);
      entry = { expires: now + REFERENCE_TTL_MS, promise };
      referenceCache.set(query, entry);
      if (referenceCache.size > 300) referenceCache.delete(referenceCache.keys().next().value);
      promise.then((list) => {
        if (list.length === 0) entry.expires = Date.now() + REFERENCE_RETRY_MS;
      });
    }
    const list = await entry.promise;
    if (list.length === 0) return null;
    // Spread designs across the results so neighbouring designs don't all show the same photo
    const c = list[hashCode(String(product.jewellery_code || '')) % list.length];
    return {
      url: c.previewUrl,
      provider: c.provider,
      license: c.license,
      attribution: c.attribution,
      sourceUrl: c.sourcePageUrl || '',
    };
  }

  return {
    buildImageSearchQuery,
    buildFallbackSearchQuery,
    getConfiguredProviders,
    searchCandidates,
    downloadAndValidateImage,
    getReferenceImage,
  };
}

module.exports = {
  createImageSearchService,
  buildImageSearchQuery,
  buildFallbackSearchQuery,
  buildQueryLadder,
  isPermittedWikimediaLicense,
  detectMagicMime,
};
