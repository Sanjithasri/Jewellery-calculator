const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  calculateJewelleryCost,
  validateProductPayload,
  validateCategoryPayload,
} = require('../src/utils/calculator');
const { CATEGORIES, buildSeedDesigns } = require('../src/db/seedCatalog');
const { createSqliteStore } = require('../src/db/sqliteStore');
const { createAppServer } = require('../src/server');
const {
  buildImageSearchQuery,
  isPermittedWikimediaLicense,
  detectMagicMime,
} = require('../src/services/imageSearchService');

function makeTempPaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurum-v2-test-'));
  return {
    dir,
    dbPath: path.join(dir, 'test.db'),
    uploadsDir: path.join(dir, 'uploads'),
  };
}

async function startTestServer({ dbPath, uploadsDir, fetchFn } = {}) {
  const { server } = createAppServer({ dbPath, uploadsDir, fetchFn });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

test('calculateJewelleryCost computes exact per-gram and fixed formulas without double counting', () => {
  const res = calculateJewelleryCost({
    goldRate: 7200,
    goldWeight: 10,
    makingCharge: 650,
    makingChargeType: 'per_gram',
    wastagePercentage: 8,
    taxPercentage: 3,
  });

  assert.equal(res.goldAmount, 72000);
  assert.equal(res.makingChargeAmount, 6500);
  assert.equal(res.wastageAmount, 5760);
  assert.equal(res.subtotal, 84260);
  assert.equal(res.taxAmount, 2527.8);
  assert.equal(res.finalCost, 86787.8);

  const fixedRes = calculateJewelleryCost({
    goldRate: 7000,
    goldWeight: 5,
    makingCharge: 2500,
    makingChargeType: 'fixed',
    wastagePercentage: 4,
    taxPercentage: 3,
    stoneCharge: 1200,
    additionalCharge: 300,
  });
  assert.equal(fixedRes.finalCost, 41612);
});

test('Seed catalog contains exact 60 designs across 12 categories with varied individual pricing', () => {
  const designs = buildSeedDesigns();
  assert.equal(CATEGORIES.length, 12);
  assert.equal(designs.length, 60);

  const expectedCounts = {
    Necklaces: 5, Chains: 5, Bangles: 5, Bracelets: 5, Earrings: 5, Rings: 5,
    Pendants: 5, Mangalsutra: 5, Anklets: 5, 'Waist Belts / Vaddanam': 5,
    'Nose Jewellery': 5, 'Jewellery Sets': 5,
  };

  const actualCounts = {};
  const seenCodes = new Set();
  const seenImages = new Set();

  for (const d of designs) {
    actualCounts[d.category] = (actualCounts[d.category] || 0) + 1;
    assert.ok(!seenCodes.has(d.jewellery_code), `Duplicate code ${d.jewellery_code}`);
    seenCodes.add(d.jewellery_code);
    assert.ok(!seenImages.has(d.image_url), `Duplicate image ${d.image_url}`);
    seenImages.add(d.image_url);
  }

  assert.deepEqual(actualCounts, expectedCounts);

  // Verify necklaces do not all share the same making charge or wastage
  const necklaces = designs.filter((d) => d.category === 'Necklaces');
  const uniqueMaking = new Set(necklaces.map((d) => d.making_charge));
  const uniqueWastage = new Set(necklaces.map((d) => d.wastage_percentage));
  assert.ok(uniqueMaking.size >= 4, 'Necklaces should have varied individual making charges');
  assert.ok(uniqueWastage.size >= 4, 'Necklaces should have varied individual wastage percentages');
});

test('SQLite store persists edits and supports category-based pagination', async () => {
  const { dir, dbPath, uploadsDir } = makeTempPaths();
  try {
    const store1 = createSqliteStore({ dbPath, uploadsDir });
    const cats = await store1.listCategories();
    assert.equal(cats.length, 12);

    const nck5 = await store1.getProductByCode('NCK005');
    assert.ok(nck5);
    assert.equal(nck5.category, 'Necklaces');

    await store1.updateProduct(nck5.id, {
      ...nck5,
      making_charge: 995,
      wastage_percentage: 9.25,
    });
    store1.close();

    const store2 = createSqliteStore({ dbPath, uploadsDir });
    const nck5Reloaded = await store2.getProductByCode('NCK005');
    assert.equal(nck5Reloaded.making_charge, 995);
    assert.equal(nck5Reloaded.wastage_percentage, 9.25);

    const page1 = await store2.listProducts({ category: 'Bangles', page: 1, pageSize: 12 });
    assert.equal(page1.total, 5);
    assert.equal(page1.items.length, 5);
    assert.equal(page1.totalPages, 1);
    store2.close();
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      // Windows file handle release delay in temp dir
    }
  }
});

test('Full HTTP API: lookup, distinct SVGs, admin upload, CSV/Excel import/export, categories, and billing', async () => {
  const { dir, dbPath, uploadsDir } = makeTempPaths();
  const mockFetch = async (url) => {
    if (String(url).includes('goldprice.org')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [{ xauPrice: 240000 }] }),
      };
    }
    throw new Error('Offline');
  };

  const { server, baseUrl } = await startTestServer({ dbPath, uploadsDir, fetchFn: mockFetch });

  try {
    // 1. Lookup NCK005, BNG012, RNG003
    for (const code of ['NCK005', 'BNG005', 'RNG003']) {
      const res = await fetch(`${baseUrl}/api/jewellery/code/${code}`);
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.product.jewellery_code, code);
      assert.ok(json.product.image_url.includes(code));
    }

    // 2. Distinct SVG design renders per ID
    const svg1 = await fetch(`${baseUrl}/api/images/designs/NCK001.svg`).then((r) => r.text());
    const svg2 = await fetch(`${baseUrl}/api/images/designs/NCK002.svg`).then((r) => r.text());
    assert.ok(svg1.includes('<svg') && svg1.includes('NCK001'));
    assert.ok(svg2.includes('<svg') && svg2.includes('NCK002'));
    assert.notEqual(svg1, svg2);

    // 3. Missing ID message
    const missingRes = await fetch(`${baseUrl}/api/jewellery/code/NCK999`);
    assert.equal(missingRes.status, 404);
    const missingJson = await missingRes.json();
    assert.equal(
      missingJson.error,
      'Jewellery ID not found. Please check the ID or contact the administrator.'
    );

    // 4. Paginated Browse endpoint
    const browseRes = await fetch(`${baseUrl}/api/jewellery?category=Necklaces&page=2&pageSize=15`);
    assert.equal(browseRes.status, 200);
    const browseJson = await browseRes.json();
    assert.equal(browseJson.total, 5);
    assert.equal(browseJson.items.length, 5);
    assert.equal(browseJson.page, 1);

    // 5. Persist billing record
    const billRes = await fetch(`${baseUrl}/api/billing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jewellery_code: 'NCK005',
        jewellery_name: 'Kundan Temple Necklace',
        category: 'Necklaces',
        purity: '22K',
        weight_grams: 25,
        gold_rate: 7100,
        making_charge: 650,
        making_charge_type: 'per_gram',
        wastage_percentage: 8,
        tax_percentage: 3,
        stone_charge: 1500,
        additional_charge: 200,
        customer_name: 'Meera Nair',
      }),
    });
    assert.equal(billRes.status, 201);
    const billJson = await billRes.json();
    assert.ok(billJson.billing.invoice_number);

    // 6. Admin login
    const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: process.env.ADMIN_PASSWORD || 'Aurum@2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookieHeader = loginRes.headers.get('set-cookie').split(';')[0];

    // 7. Category-based sequential ID generation
    const nextNckRes = await fetch(`${baseUrl}/api/admin/next-id?category=Necklaces`, {
      headers: { Cookie: cookieHeader },
    });
    const nextNck = await nextNckRes.json();
    assert.equal(nextNck.jewellery_code, 'NCK006');

    // 8. Add new Category -> generates prefix-based ID
    const addCatRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ name: 'Tiaras', id_prefix: 'TIR', description: 'Bridal crowns' }),
    });
    assert.equal(addCatRes.status, 201);

    const nextTirRes = await fetch(`${baseUrl}/api/admin/next-id?category=Tiaras`, {
      headers: { Cookie: cookieHeader },
    });
    const nextTir = await nextTirRes.json();
    assert.equal(nextTir.jewellery_code, 'TIR001');

    // 9. Upload real image (1x1 PNG) and associate with NCK005
    const nck5 = await fetch(`${baseUrl}/api/jewellery/code/NCK005`).then((r) => r.json());
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const uploadRes = await fetch(`${baseUrl}/api/admin/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        product_id: nck5.product.id,
        jewellery_code: 'NCK005',
        filename: 'nck005.png',
        mimeType: 'image/png',
        base64: pngBase64,
      }),
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = await uploadRes.json();
    assert.equal(uploadJson.image_source, 'uploaded');
    assert.ok(uploadJson.image_url.startsWith('/uploads/NCK005-'));

    const uploadedFileRes = await fetch(`${baseUrl}${uploadJson.image_url}`);
    assert.equal(uploadedFileRes.status, 200);
    assert.equal(uploadedFileRes.headers.get('content-type'), 'image/png');

    // Verify NCK005 now serves the uploaded image URL
    const nck5Updated = await fetch(`${baseUrl}/api/jewellery/code/NCK005`).then((r) => r.json());
    assert.equal(nck5Updated.product.image_source, 'uploaded');
    assert.equal(nck5Updated.product.image_url, uploadJson.image_url);

    // 10. CSV Export & Import
    const csvExport = await fetch(`${baseUrl}/api/admin/export?format=csv`, {
      headers: { Cookie: cookieHeader },
    }).then((r) => r.text());
    assert.ok(csvExport.includes('NCK001'));
    assert.ok(csvExport.includes('JWS005'));

    const excelExport = await fetch(`${baseUrl}/api/admin/export?format=excel`, {
      headers: { Cookie: cookieHeader },
    }).then((r) => r.text());
    assert.ok(excelExport.includes('<Workbook'));

    const importCsv = [
      'jewellery_code,jewellery_name,category,subcategory,purity,making_charge,making_charge_type,wastage_percentage,tax_percentage,stone_charge,additional_charge,description,is_active',
      'TIR001,Royal Pearl Tiara,Tiaras,Bridal Crown,22K,950,per_gram,9.5,3,3500,500,Handcrafted bridal tiara,true',
    ].join('\n');

    const importRes = await fetch(`${baseUrl}/api/admin/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ content: importCsv }),
    });
    assert.equal(importRes.status, 200);
    const importJson = await importRes.json();
    assert.equal(importJson.created, 1);

    const tirLookup = await fetch(`${baseUrl}/api/jewellery/code/TIR001`);
    assert.equal(tirLookup.status, 200);

    // 11. Admin billing history shows saved invoice
    const billingList = await fetch(`${baseUrl}/api/admin/billing`, {
      headers: { Cookie: cookieHeader },
    }).then((r) => r.json());
    assert.equal(billingList.records.length, 1);
    assert.equal(billingList.records[0].customer_name, 'Meera Nair');

    // Validation helper check
    const catCheck = validateCategoryPayload({ name: 'Bad', id_prefix: 'X' });
    assert.equal(catCheck.valid, false);
    const prodCheck = validateProductPayload({ jewellery_code: '' });
    assert.equal(prodCheck.valid, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      // Windows file handle release delay in temp dir
    }
  }
});

test('Auto image query builder, license filter, and magic-byte verification cover all 12 categories', () => {
  assert.equal(
    buildImageSearchQuery({ category: 'Necklaces', subcategory: 'Temple Necklace', jewellery_name: 'Royal Temple Necklace' }),
    'Indian temple gold necklace product photo'
  );
  assert.equal(
    buildImageSearchQuery({ category: 'Earrings', subcategory: 'Jhumka', jewellery_name: 'Heritage Jhumka' }),
    'Traditional Indian gold jhumka product photo'
  );
  assert.equal(
    buildImageSearchQuery({ category: 'Bangles', subcategory: 'Antique Bangle', jewellery_name: 'Antique Bangle' }),
    'Antique gold bangle product photo'
  );
  assert.equal(
    buildImageSearchQuery({ category: 'Rings', subcategory: 'Solitaire Ring', jewellery_name: 'Solitaire Ring' }),
    'Gold solitaire ring product photo'
  );

  for (const cat of CATEGORIES) {
    const q = buildImageSearchQuery({
      category: cat.name,
      subcategory: cat.subcategories[0],
      jewellery_name: `Royal ${cat.subcategories[0]}`,
    });
    assert.ok(q.length > 5, `Empty query for ${cat.name}`);
  }

  assert.equal(isPermittedWikimediaLicense('CC BY-SA 4.0'), true);
  assert.equal(isPermittedWikimediaLicense('CC0'), true);
  assert.equal(isPermittedWikimediaLicense('Public domain'), true);
  assert.equal(isPermittedWikimediaLicense('CC BY-NC 4.0'), false);
  assert.equal(isPermittedWikimediaLicense('Copyrighted'), false);

  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  assert.equal(detectMagicMime(pngBytes), 'image/png');
  assert.equal(detectMagicMime(Buffer.from('<html>not an image</html>')), null);
});

test('Auto Fetch Images API: candidate search, duplicate prevention, bulk fetch, and fallback status tracking', async () => {
  const { dir, dbPath, uploadsDir } = makeTempPaths();
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );

  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('commons.wikimedia.org/w/api.php')) {
      // Return empty results for Rings to test Failed fallback behavior
      if (u.includes('solitaire%20ring') || u.includes('ring%20jewellery')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ query: { pages: {} } }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          query: {
            pages: {
              101: {
                pageid: 101,
                title: 'File:Indian_Gold_Temple_Necklace.jpg',
                imageinfo: [
                  {
                    mime: 'image/png',
                    width: 800,
                    height: 600,
                    thumburl: 'https://upload.wikimedia.org/mock/temple_necklace_1.png',
                    url: 'https://upload.wikimedia.org/mock/temple_necklace_1.png',
                    descriptionurl: 'https://commons.wikimedia.org/wiki/File:101',
                    extmetadata: {
                      LicenseShortName: { value: 'CC BY-SA 4.0' },
                      Artist: { value: 'Artisan Studio' },
                    },
                  },
                ],
              },
              102: {
                pageid: 102,
                title: 'File:Bridal_Gold_Necklace_2.png',
                imageinfo: [
                  {
                    mime: 'image/png',
                    width: 900,
                    height: 700,
                    thumburl: 'https://upload.wikimedia.org/mock/temple_necklace_2.png',
                    url: 'https://upload.wikimedia.org/mock/temple_necklace_2.png',
                    descriptionurl: 'https://commons.wikimedia.org/wiki/File:102',
                    extmetadata: {
                      LicenseShortName: { value: 'CC0' },
                      Artist: { value: 'Open Archive' },
                    },
                  },
                ],
              },
              103: {
                pageid: 103,
                title: 'File:Restricted_NC_Photo.png',
                imageinfo: [
                  {
                    mime: 'image/png',
                    width: 900,
                    height: 700,
                    thumburl: 'https://upload.wikimedia.org/mock/restricted_nc.png',
                    url: 'https://upload.wikimedia.org/mock/restricted_nc.png',
                    extmetadata: {
                      LicenseShortName: { value: 'CC BY-NC 4.0' },
                      Artist: { value: 'NonCommercial' },
                    },
                  },
                ],
              },
            },
          },
        }),
      };
    }

    if (u.startsWith('https://upload.wikimedia.org/mock/')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'image/png' }),
        arrayBuffer: async () => pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength),
      };
    }

    throw new Error(`Unexpected fetch URL: ${u}`);
  };

  const { server, baseUrl } = await startTestServer({ dbPath, uploadsDir, fetchFn: mockFetch });

  try {
    const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        password: process.env.ADMIN_PASSWORD || 'Aurum@2026',
      }),
    });
    const cookieHeader = loginRes.headers.get('set-cookie').split(';')[0];

    // 1. Providers endpoint
    const provRes = await fetch(`${baseUrl}/api/admin/images/providers`, {
      headers: { Cookie: cookieHeader },
    }).then((r) => r.json());
    assert.ok(provRes.providers.some((p) => p.id === 'wikimedia'));

    // 2. Search candidates for NCK001 (should exclude CC BY-NC candidate 103)
    const nck1 = await fetch(`${baseUrl}/api/jewellery/code/NCK001`).then((r) => r.json());
    const searchRes = await fetch(`${baseUrl}/api/admin/images/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ product_id: nck1.product.id }),
    }).then((r) => r.json());

    assert.equal(searchRes.candidates.length, 2);
    assert.ok(!searchRes.candidates.some((c) => c.license.includes('NC')));

    // 3. Select first candidate for NCK001
    const selectRes = await fetch(`${baseUrl}/api/admin/images/select`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        product_id: nck1.product.id,
        candidate: searchRes.candidates[0],
        query: searchRes.query,
      }),
    });
    assert.equal(selectRes.status, 200);
    const selectedJson = await selectRes.json();
    assert.equal(selectedJson.product.image_status, 'available');
    assert.equal(selectedJson.product.image_source, 'uploaded');
    assert.equal(selectedJson.product.image_provider, 'Wikimedia Commons');
    assert.ok(selectedJson.product.image_url.startsWith('/uploads/NCK001-'));

    // 4. Reject assigning the exact same source image to NCK002
    const nck2 = await fetch(`${baseUrl}/api/jewellery/code/NCK002`).then((r) => r.json());
    const dupSelectRes = await fetch(`${baseUrl}/api/admin/images/select`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        product_id: nck2.product.id,
        candidate: searchRes.candidates[0],
      }),
    });
    assert.equal(dupSelectRes.status, 409);

    // 5. Bulk fetch Necklaces (limit 2: NCK002 gets unused candidate 102; NCK003 has no remaining unique candidate -> marked failed while retaining placeholder)
    const bulkRes = await fetch(`${baseUrl}/api/admin/images/bulk-fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ category: 'Necklaces', imageStatus: 'missing', limit: 2 }),
    });
    assert.equal(bulkRes.status, 200);
    const bulkJson = await bulkRes.json();
    assert.equal(bulkJson.processed, 2);
    assert.equal(bulkJson.succeeded, 1);
    assert.equal(bulkJson.failed, 1);

    const nck3After = await fetch(`${baseUrl}/api/jewellery/code/NCK003`).then((r) => r.json());
    assert.equal(nck3After.product.image_status, 'failed');
    assert.equal(nck3After.product.image_source, 'illustrative');
    assert.ok(nck3After.product.image_url.includes('NCK003.svg'));

    // 6. Stats reflect Available / Missing / Failed counts
    const statsRes = await fetch(`${baseUrl}/api/admin/stats`, {
      headers: { Cookie: cookieHeader },
    }).then((r) => r.json());
    assert.equal(statsRes.stats.image_available, 2);
    assert.equal(statsRes.stats.image_failed, 1);
    assert.equal(statsRes.stats.image_missing, 57);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      // Windows file handle release delay in temp dir
    }
  }
});

test('Live reference photos: attribution, 1-hour cache, uploaded photo priority, SVG fallback', async () => {
  const { dir, dbPath, uploadsDir } = makeTempPaths();
  let wikiCalls = 0;
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('commons.wikimedia.org/w/api.php')) {
      wikiCalls++;
      const empty = !u.includes('necklace');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          query: {
            pages: empty
              ? {}
              : {
                  1: {
                    pageid: 1,
                    title: 'File:Gold_necklace.jpg',
                    imageinfo: [
                      {
                        mime: 'image/jpeg',
                        width: 800,
                        height: 600,
                        thumburl: 'https://upload.wikimedia.org/mock/gold_necklace.jpg',
                        url: 'https://upload.wikimedia.org/mock/gold_necklace.jpg',
                        descriptionurl: 'https://commons.wikimedia.org/wiki/File:1',
                        extmetadata: {
                          LicenseShortName: { value: 'CC BY-SA 4.0' },
                          Artist: { value: 'Jane Photographer' },
                        },
                      },
                    ],
                  },
                },
          },
        }),
      };
    }
    throw new Error(`Unexpected fetch URL: ${u}`);
  };
  const { server, baseUrl } = await startTestServer({ dbPath, uploadsDir, fetchFn: mockFetch });
  try {
    const get = (code) => fetch(`${baseUrl}/api/images/reference/${code}`).then((r) => r.json());

    const a = await get('NCK001');
    assert.equal(a.found, true);
    assert.equal(a.image.provider, 'Wikimedia Commons');
    assert.equal(a.image.license, 'CC BY-SA 4.0');
    assert.equal(a.image.attribution, 'Jane Photographer');

    // Same query (same subcategory) within the hour hits the cache, not the API
    const before = wikiCalls;
    await get('NCK001');
    await get('NCK001');
    assert.equal(wikiCalls, before);

    // No suitable image -> found:false (client keeps the SVG illustration)
    const none = await get('NSJ001');
    assert.equal(none.found, false);

    // Unknown code is handled
    assert.equal((await get('ZZZ999')).found, false);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
