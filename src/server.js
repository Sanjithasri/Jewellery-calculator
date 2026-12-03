const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const { createRepository } = require('./db/repository');
const {
  verifyPassword,
  createSessionCookieHeader,
  clearSessionCookieHeader,
  getAuthenticatedAdmin,
} = require('./services/authService');
const { createGoldRateService } = require('./services/goldRateService');
const { createImageSearchService } = require('./services/imageSearchService');
const {
  calculateJewelleryCost,
  validateProductPayload,
  validateCategoryPayload,
} = require('./utils/calculator');
const { placeholderSvg } = require('./utils/placeholderSvg');
const {
  productsToCsv,
  productsToExcelXml,
  parseDatasetImportContent,
} = require('./utils/csvExcel');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const ALLOWED_IMAGE_MIME = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readBodyBuffer(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  const buf = await readBodyBuffer(req, maxBytes);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new Error('Invalid JSON request body');
  }
}

function serveFileSafe(baseDir, relPath, res, cacheControl = 'public, max-age=300') {
  const resolved = path.resolve(baseDir, `.${relPath}`);
  if (!resolved.startsWith(path.resolve(baseDir))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
      }
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : cacheControl,
    });
    res.end(content);
  });
}

function createAppServer({
  dbPath = path.join(__dirname, '..', 'data', 'jewellery.db'),
  uploadsDir = path.join(__dirname, '..', 'uploads'),
  fetchFn = globalThis.fetch,
} = {}) {
  const repo = createRepository({ dbPath, uploadsDir, fetchFn });
  const goldRateService = createGoldRateService({ db: repo, fetchFn });
  const imageSearchService = createImageSearchService({ fetchFn });

  async function requireAdmin(req, res) {
    const secret = await repo.getSessionSecret();
    const admin = getAuthenticatedAdmin(req, secret);
    if (!admin) {
      sendJson(res, 401, {
        error: 'Administrator authentication required.',
      });
      return null;
    }
    return admin;
  }

  const server = http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: 'Invalid URL' });
      return;
    }

    const pathname = parsedUrl.pathname;

    try {
      // Health
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          mode: repo.mode,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Gold Rates
      if (method === 'GET' && pathname === '/api/gold-rates') {
        const forceRefresh = parsedUrl.searchParams.get('refresh') === '1';
        const ratesPayload = await goldRateService.getGoldRates({ forceRefresh });
        sendJson(res, 200, ratesPayload);
        return;
      }

      // Live reference photo (Wikimedia/Pixabay/etc.), cached 1 hour; uploaded shop photos take priority
      const refMatch = /^\/api\/images\/reference\/([A-Za-z0-9_-]+)$/.exec(pathname);
      if (method === 'GET' && refMatch) {
        const product = await repo.getProductByCode(decodeURIComponent(refMatch[1]).toUpperCase());
        let image = null;
        if (product && product.image_source !== 'uploaded') {
          image = await imageSearchService.getReferenceImage(product);
        }
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': image ? 'public, max-age=3600' : 'public, max-age=60',
        });
        res.end(JSON.stringify({ found: Boolean(image), image }));
        return;
      }

      // Neutral placeholder used only when no approved product photograph exists
      const svgMatch = /^\/api\/images\/designs\/([A-Za-z0-9_-]+)\.svg$/.exec(pathname);
      if (method === 'GET' && svgMatch) {
        const code = decodeURIComponent(svgMatch[1]).toUpperCase();
        const product = (await repo.getProductByCode(code)) || {
          jewellery_code: code,
          jewellery_name: code,
          category: 'Necklaces',
          subcategory: '',
          purity: '22K',
          stone_charge: 0,
        };
        const svg = placeholderSvg(product);
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(svg);
        return;
      }

      // Uploaded local images
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const rel = pathname.slice('/uploads'.length);
        serveFileSafe(uploadsDir, rel, res, 'public, max-age=86400');
        return;
      }

      // Public: list active categories
      if (method === 'GET' && pathname === '/api/categories') {
        const categories = await repo.listCategories({ includeInactive: false });
        sendJson(res, 200, { categories });
        return;
      }

      // Public: list distinct subcategories
      if (method === 'GET' && pathname === '/api/subcategories') {
        const category = parsedUrl.searchParams.get('category') || '';
        const subcategories = await repo.listSubcategories(category);
        sendJson(res, 200, { subcategories });
        return;
      }

      // Public: paginated & filtered active products
      if (method === 'GET' && pathname === '/api/jewellery') {
        const result = await repo.listProducts({
          category: parsedUrl.searchParams.get('category') || '',
          subcategory: parsedUrl.searchParams.get('subcategory') || '',
          purity: parsedUrl.searchParams.get('purity') || 'all',
          search: parsedUrl.searchParams.get('search') || '',
          activeOnly: true,
          page: Number.parseInt(parsedUrl.searchParams.get('page') || '1', 10),
          pageSize: Number.parseInt(parsedUrl.searchParams.get('pageSize') || '24', 10),
        });
        sendJson(res, 200, {
          products: result.items,
          ...result,
        });
        return;
      }

      // Public: autocomplete search
      if (method === 'GET' && pathname === '/api/jewellery/search') {
        const q = parsedUrl.searchParams.get('q') || '';
        const limitRaw = Number.parseInt(parsedUrl.searchParams.get('limit') || '10', 10);
        const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 10;
        const products = await repo.searchActiveProducts(q, limit);
        sendJson(res, 200, { products });
        return;
      }

      // Public: exact lookup by Jewellery ID
      if (method === 'GET' && pathname.startsWith('/api/jewellery/code/')) {
        const code = decodeURIComponent(pathname.slice('/api/jewellery/code/'.length));
        if (!code.trim()) {
          sendJson(res, 400, { error: 'Please enter a Jewellery ID.' });
          return;
        }
        const product = await repo.getProductByCode(code);
        if (!product) {
          sendJson(res, 404, {
            error: 'Jewellery ID not found. Please check the ID or contact the administrator.',
            notFound: true,
          });
          return;
        }
        if (!product.is_active) {
          sendJson(res, 403, {
            error: `Jewellery ID ${product.jewellery_code} is currently inactive and cannot be used. Please contact the administrator.`,
            inactive: true,
            jewellery_code: product.jewellery_code,
          });
          return;
        }
        sendJson(res, 200, { product });
        return;
      }

      // Public: persist generated invoice / billing record
      if (method === 'POST' && pathname === '/api/billing') {
        const body = await readJsonBody(req);
        const calc = calculateJewelleryCost({
          goldRate: body.gold_rate,
          goldWeight: body.weight_grams,
          makingCharge: body.making_charge,
          makingChargeType: body.making_charge_type,
          wastagePercentage: body.wastage_percentage,
          taxPercentage: body.tax_percentage,
          stoneCharge: body.stone_charge ?? 0,
          additionalCharge: body.additional_charge ?? 0,
        });

        const invoiceNumber =
          String(body.invoice_number || '').trim() ||
          `INV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

        const product = body.jewellery_code && body.jewellery_code !== 'CUSTOM'
          ? await repo.getProductByCode(body.jewellery_code)
          : null;

        const saved = await repo.createBillingRecord({
          invoice_number: invoiceNumber,
          product_id: product ? product.id : null,
          jewellery_code: String(body.jewellery_code || 'CUSTOM').toUpperCase(),
          jewellery_name: String(body.jewellery_name || 'Custom Gold Ornament').slice(0, 120),
          category: String(body.category || 'Custom').slice(0, 60),
          purity: String(body.purity || '22K').toUpperCase(),
          weight_grams: Number(body.weight_grams),
          gold_rate: Number(body.gold_rate),
          gold_amount: calc.goldAmount,
          making_charge: Number(body.making_charge),
          making_charge_type: body.making_charge_type,
          making_charge_amount: calc.makingChargeAmount,
          wastage_percentage: Number(body.wastage_percentage),
          wastage_amount: calc.wastageAmount,
          stone_charge: calc.stoneCharge,
          additional_charge: calc.additionalCharge,
          subtotal: calc.subtotal,
          tax_percentage: Number(body.tax_percentage),
          tax_amount: calc.taxAmount,
          final_cost: calc.finalCost,
          customer_name: String(body.customer_name || 'Walk-in Customer').trim() || 'Walk-in Customer',
          customer_phone: String(body.customer_phone || '').trim(),
          rate_source: String(body.rate_source || '').trim(),
        });

        sendJson(res, 201, { billing: saved });
        return;
      }

      // Admin Auth: session
      if (method === 'GET' && pathname === '/api/admin/session') {
        const secret = await repo.getSessionSecret();
        const admin = getAuthenticatedAdmin(req, secret);
        sendJson(res, 200, {
          authenticated: Boolean(admin),
          username: admin ? admin.sub : null,
          storageMode: repo.mode,
        });
        return;
      }

      // Admin Auth: login
      if (method === 'POST' && pathname === '/api/admin/login') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');

        if (!username || !password) {
          sendJson(res, 400, { error: 'Username and password are required.' });
          return;
        }

        const adminUser = await repo.getAdminByUsername(username);
        if (!adminUser || !verifyPassword(password, adminUser.password_hash)) {
          sendJson(res, 401, { error: 'Invalid administrator username or password.' });
          return;
        }

        const secret = await repo.getSessionSecret();
        const cookieHeader = createSessionCookieHeader(adminUser.username, secret);
        sendJson(
          res,
          200,
          { authenticated: true, username: adminUser.username },
          { 'Set-Cookie': cookieHeader }
        );
        return;
      }

      // Admin Auth: logout
      if (method === 'POST' && pathname === '/api/admin/logout') {
        sendJson(
          res,
          200,
          { authenticated: false },
          { 'Set-Cookie': clearSessionCookieHeader() }
        );
        return;
      }

      // Admin: stats
      if (method === 'GET' && pathname === '/api/admin/stats') {
        if (!(await requireAdmin(req, res))) return;
        const stats = await repo.getAdminStats();
        sendJson(res, 200, { stats, mode: repo.mode });
        return;
      }

      // Admin: billing history
      if (method === 'GET' && pathname === '/api/admin/billing') {
        if (!(await requireAdmin(req, res))) return;
        const limit = Number.parseInt(parsedUrl.searchParams.get('limit') || '50', 10);
        const records = await repo.listBillingRecords({ limit });
        sendJson(res, 200, { records });
        return;
      }

      // Admin: categories list & create
      if (method === 'GET' && pathname === '/api/admin/categories') {
        if (!(await requireAdmin(req, res))) return;
        const categories = await repo.listCategories({ includeInactive: true });
        sendJson(res, 200, { categories });
        return;
      }

      if (method === 'POST' && pathname === '/api/admin/categories') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req);
        const validation = validateCategoryPayload(body);
        if (!validation.valid) {
          sendJson(res, 400, { error: validation.errors.join(' ') });
          return;
        }
        try {
          const category = await repo.createCategory(validation.data);
          sendJson(res, 201, { category });
        } catch (err) {
          if (String(err.message).includes('UNIQUE') || err.code === '23505') {
            sendJson(res, 409, {
              error: 'Category name or ID prefix already exists.',
            });
            return;
          }
          throw err;
        }
        return;
      }

      // Admin: generate next sequential ID for category
      if (method === 'GET' && pathname === '/api/admin/next-id') {
        if (!(await requireAdmin(req, res))) return;
        const category = parsedUrl.searchParams.get('category') || '';
        const nextCode = await repo.generateNextCodeForCategory(category);
        sendJson(res, 200, { jewellery_code: nextCode });
        return;
      }

      // Admin: upload product photograph (JSON base64)
      if (method === 'POST' && pathname === '/api/admin/upload-image') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req, 8 * 1024 * 1024);
        const mimeType = String(body.mimeType || '').toLowerCase();
        const ext = ALLOWED_IMAGE_MIME[mimeType];
        if (!ext) {
          sendJson(res, 400, {
            error: 'Unsupported image format. Please upload PNG, JPEG, or WebP.',
          });
          return;
        }

        const rawBase64 = String(body.base64 || '').replace(/^data:[^;]+;base64,/, '');
        if (!rawBase64) {
          sendJson(res, 400, { error: 'Image data is required.' });
          return;
        }

        const buffer = Buffer.from(rawBase64, 'base64');
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
          sendJson(res, 400, { error: 'Image must be between 1 byte and 5 MB.' });
          return;
        }

        const jewelleryCode = String(body.jewellery_code || 'DESIGN').trim().toUpperCase();
        const saved = await repo.saveUploadedImage({
          jewelleryCode,
          ext,
          mimeType,
          buffer,
        });

        // If product_id provided, immediately associate image with product in DB
        if (body.product_id) {
          const existing = await repo.getProductById(Number(body.product_id));
          if (existing) {
            await repo.updateProductImageMetadata(existing.id, {
              image_url: saved.image_url,
              image_source: 'uploaded',
              image_status: 'available',
              image_provider: 'Manual Upload',
              image_license: 'Store Inventory Photo',
              image_attribution: 'Uploaded by Admin',
              source_image_url: '',
              image_fetch_error: '',
            });
          }
        }

        sendJson(res, 201, saved);
        return;
      }

      // Admin: list configured authorized image providers
      if (method === 'GET' && pathname === '/api/admin/images/providers') {
        if (!(await requireAdmin(req, res))) return;
        sendJson(res, 200, {
          providers: imageSearchService.getConfiguredProviders(),
        });
        return;
      }

      // Admin: search authorized image candidates for an individual design
      if (method === 'POST' && pathname === '/api/admin/images/search') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req);
        const productId = body.product_id ? Number(body.product_id) : null;
        const product = productId
          ? await repo.getProductById(productId)
          : body.jewellery_code
            ? await repo.getProductByCode(body.jewellery_code)
            : null;

        if (!product && !body.query) {
          sendJson(res, 400, { error: 'Product or search query is required.' });
          return;
        }

        const customQuery = String(body.query || '').trim();
        const searchResult = await imageSearchService.searchCandidates({
          query: customQuery || imageSearchService.buildImageSearchQuery(product),
          product,
          limit: Number(body.limit) || 8,
        });

        const usedUrls = await repo.getUsedSourceImageUrls(product ? product.id : null);
        const annotatedCandidates = searchResult.candidates.map((c) => ({
          ...c,
          alreadyUsedBy: usedUrls.get(c.downloadUrl) || null,
        }));

        if (product) {
          if (annotatedCandidates.length === 0 && product.image_status !== 'available') {
            await repo.updateProductImageMetadata(product.id, {
              image_status: 'failed',
              image_search_query: searchResult.query,
              image_fetch_error:
                searchResult.errors[0] ||
                'No suitable authorized photographs found for this query.',
            });
          } else {
            await repo.updateProductImageMetadata(product.id, {
              image_search_query: searchResult.query,
              image_fetch_error: '',
            });
          }
        }

        sendJson(res, 200, {
          product_id: product ? product.id : null,
          jewellery_code: product ? product.jewellery_code : null,
          query: searchResult.query,
          candidates: annotatedCandidates,
          errors: searchResult.errors,
          providers: searchResult.providers,
        });
        return;
      }

      // Admin: download verified image candidate, store in Supabase/local storage, and link to product
      if (method === 'POST' && pathname === '/api/admin/images/select') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req);
        const productId = Number(body.product_id);
        const candidate = body.candidate;
        if (!productId || !candidate || !candidate.downloadUrl) {
          sendJson(res, 400, { error: 'product_id and candidate.downloadUrl are required.' });
          return;
        }

        const product = await repo.getProductById(productId);
        if (!product) {
          sendJson(res, 404, { error: 'Jewellery product not found.' });
          return;
        }

        const usedUrls = await repo.getUsedSourceImageUrls(product.id);
        const existingOwner = usedUrls.get(candidate.downloadUrl);
        if (existingOwner && !body.allowDuplicate) {
          sendJson(res, 409, {
            error: `This image is already assigned to ${existingOwner}. Please select a unique photograph for ${product.jewellery_code}.`,
          });
          return;
        }

        try {
          const downloaded = await imageSearchService.downloadAndValidateImage(candidate);
          const stored = await repo.saveUploadedImage({
            jewelleryCode: product.jewellery_code,
            ext: downloaded.ext,
            mimeType: downloaded.mimeType,
            buffer: downloaded.buffer,
          });

          const updated = await repo.updateProductImageMetadata(product.id, {
            image_url: stored.image_url,
            image_source: 'uploaded',
            image_status: 'available',
            image_search_query:
              String(body.query || '').trim() ||
              product.image_search_query ||
              imageSearchService.buildImageSearchQuery(product),
            image_provider: candidate.provider || '',
            image_license: candidate.license || '',
            image_attribution: candidate.attribution || '',
            source_image_url: candidate.downloadUrl,
            image_fetch_error: '',
          });

          sendJson(res, 200, { product: updated });
        } catch (err) {
          if (product.image_status !== 'available') {
            await repo.updateProductImageMetadata(product.id, {
              image_status: 'failed',
              image_fetch_error: err.message,
            });
          }
          sendJson(res, 422, {
            error: `Could not download/verify selected image: ${err.message}`,
          });
        }
        return;
      }

      // Admin: bulk auto-fetch images for multiple designs (preserving uniqueness & placeholder on failure)
      if (method === 'POST' && pathname === '/api/admin/images/bulk-fetch') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req);
        const limit = Math.max(1, Math.min(Number(body.limit) || 10, 25));
        const category = body.category || 'all';
        const targetStatus = body.imageStatus || 'missing_or_failed';

        let targetProducts = [];
        if (Array.isArray(body.product_ids) && body.product_ids.length > 0) {
          for (const pid of body.product_ids.slice(0, limit)) {
            const p = await repo.getProductById(Number(pid));
            if (p) targetProducts.push(p);
          }
        } else if (targetStatus === 'missing_or_failed') {
          const missingRes = await repo.listProducts({
            category,
            imageStatus: 'missing',
            page: 1,
            pageSize: limit,
          });
          targetProducts = [...missingRes.items];
          if (targetProducts.length < limit) {
            const failedRes = await repo.listProducts({
              category,
              imageStatus: 'failed',
              page: 1,
              pageSize: limit - targetProducts.length,
            });
            targetProducts.push(...failedRes.items);
          }
        } else {
          const listRes = await repo.listProducts({
            category,
            imageStatus: targetStatus,
            page: 1,
            pageSize: limit,
          });
          targetProducts = listRes.items;
        }

        const usedUrls = await repo.getUsedSourceImageUrls();
        const results = [];
        let succeeded = 0;
        let failed = 0;

        for (const product of targetProducts) {
          const query =
            product.image_search_query || imageSearchService.buildImageSearchQuery(product);
          let assigned = false;
          let lastErr = '';

          try {
            const searchResult = await imageSearchService.searchCandidates({
              query,
              product,
              limit: 8,
            });

            const unusedCandidates = searchResult.candidates.filter(
              (c) => c.downloadUrl && !usedUrls.has(c.downloadUrl)
            );

            if (unusedCandidates.length === 0) {
              lastErr =
                searchResult.candidates.length > 0
                  ? 'All matching candidates are already assigned to other designs.'
                  : searchResult.errors[0] || 'No suitable authorized images found.';
            } else {
              for (const candidate of unusedCandidates.slice(0, 3)) {
                try {
                  const downloaded = await imageSearchService.downloadAndValidateImage(candidate);
                  const stored = await repo.saveUploadedImage({
                    jewelleryCode: product.jewellery_code,
                    ext: downloaded.ext,
                    mimeType: downloaded.mimeType,
                    buffer: downloaded.buffer,
                  });
                  usedUrls.set(candidate.downloadUrl, product.jewellery_code);

                  const updated = await repo.updateProductImageMetadata(product.id, {
                    image_url: stored.image_url,
                    image_source: 'uploaded',
                    image_status: 'available',
                    image_search_query: searchResult.query,
                    image_provider: candidate.provider || '',
                    image_license: candidate.license || '',
                    image_attribution: candidate.attribution || '',
                    source_image_url: candidate.downloadUrl,
                    image_fetch_error: '',
                  });
                  results.push({
                    id: product.id,
                    jewellery_code: product.jewellery_code,
                    status: 'available',
                    query: searchResult.query,
                    provider: candidate.provider,
                    image_url: updated.image_url,
                  });
                  assigned = true;
                  succeeded++;
                  break;
                } catch (dlErr) {
                  lastErr = dlErr.message;
                }
              }
            }
          } catch (err) {
            lastErr = err.message;
          }

          if (!assigned) {
            await repo.updateProductImageMetadata(product.id, {
              image_status: 'failed',
              image_search_query: query,
              image_fetch_error: lastErr || 'Failed to fetch a verified unique photograph.',
            });
            results.push({
              id: product.id,
              jewellery_code: product.jewellery_code,
              status: 'failed',
              query,
              error: lastErr || 'No suitable image found',
            });
            failed++;
          }
        }

        sendJson(res, 200, {
          processed: targetProducts.length,
          succeeded,
          failed,
          results,
        });
        return;
      }

      // Admin: export CSV or Excel (.xls)
      if (method === 'GET' && pathname === '/api/admin/export') {
        if (!(await requireAdmin(req, res))) return;
        const format = (parsedUrl.searchParams.get('format') || 'csv').toLowerCase();
        const products = await repo.exportProductsAll();

        if (format === 'excel' || format === 'xls') {
          const xml = productsToExcelXml(products);
          res.writeHead(200, {
            'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
            'Content-Disposition': 'attachment; filename="jewellery-master-dataset.xls"',
            'Cache-Control': 'no-store',
          });
          res.end(xml);
          return;
        }

        const csv = productsToCsv(products);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="jewellery-master-dataset.csv"',
          'Cache-Control': 'no-store',
        });
        res.end(csv);
        return;
      }

      // Admin: import CSV or Excel XML
      if (method === 'POST' && pathname === '/api/admin/import') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req, 10 * 1024 * 1024);
        let rawRows = [];
        if (Array.isArray(body.rows)) {
          rawRows = body.rows;
        } else if (typeof body.content === 'string') {
          rawRows = parseDatasetImportContent(body.content);
        }

        if (rawRows.length === 0) {
          sendJson(res, 400, {
            error: 'No valid rows found in import file. Ensure headers and at least one data row are present.',
          });
          return;
        }

        const validatedRows = [];
        const rowErrors = [];
        rawRows.forEach((raw, idx) => {
          const v = validateProductPayload(raw, { requireCode: true });
          if (v.valid) {
            validatedRows.push(v.data);
          } else {
            rowErrors.push(`Row ${idx + 2}: ${v.errors.join(' ')}`);
          }
        });

        if (validatedRows.length === 0) {
          sendJson(res, 400, {
            error: `All ${rawRows.length} rows failed validation.`,
            errors: rowErrors.slice(0, 15),
          });
          return;
        }

        const result = await repo.importProductsBatch(validatedRows);
        sendJson(res, 200, {
          ...result,
          skipped: rowErrors.length,
          errors: rowErrors.slice(0, 15),
        });
        return;
      }

      // Admin: list products (paginated & filtered)
      if (method === 'GET' && pathname === '/api/admin/jewellery') {
        if (!(await requireAdmin(req, res))) return;
        const result = await repo.listProducts({
          category: parsedUrl.searchParams.get('category') || '',
          subcategory: parsedUrl.searchParams.get('subcategory') || '',
          purity: parsedUrl.searchParams.get('purity') || 'all',
          status: parsedUrl.searchParams.get('status') || 'all',
          imageStatus: parsedUrl.searchParams.get('imageStatus') || 'all',
          search: parsedUrl.searchParams.get('search') || '',
          activeOnly: false,
          page: Number.parseInt(parsedUrl.searchParams.get('page') || '1', 10),
          pageSize: Number.parseInt(parsedUrl.searchParams.get('pageSize') || '25', 10),
        });
        const itemsWithQuery = result.items.map((item) => ({
          ...item,
          suggested_query:
            item.image_search_query || imageSearchService.buildImageSearchQuery(item),
        }));
        sendJson(res, 200, {
          products: itemsWithQuery,
          ...result,
          items: itemsWithQuery,
        });
        return;
      }

      // Admin: create product
      if (method === 'POST' && pathname === '/api/admin/jewellery') {
        if (!(await requireAdmin(req, res))) return;
        const body = await readJsonBody(req);
        if (!body.jewellery_code || !String(body.jewellery_code).trim()) {
          body.jewellery_code = await repo.generateNextCodeForCategory(body.category || '');
        }
        const validation = validateProductPayload(body, { requireCode: true });
        if (!validation.valid) {
          sendJson(res, 400, {
            error: validation.errors.join(' '),
            errors: validation.errors,
          });
          return;
        }
        try {
          const created = await repo.createProduct(validation.data);
          sendJson(res, 201, { product: created });
        } catch (err) {
          if (String(err.message).includes('UNIQUE') || err.code === '23505') {
            sendJson(res, 409, {
              error: `Jewellery ID "${validation.data.jewellery_code}" already exists. Please use a unique Jewellery ID.`,
            });
            return;
          }
          throw err;
        }
        return;
      }

      // Admin: update or delete product
      const adminItemMatch = /^\/api\/admin\/jewellery\/(\d+)$/.exec(pathname);
      if (adminItemMatch && method === 'PUT') {
        if (!(await requireAdmin(req, res))) return;
        const id = Number.parseInt(adminItemMatch[1], 10);
        const body = await readJsonBody(req);
        const validation = validateProductPayload(body, { requireCode: true });
        if (!validation.valid) {
          sendJson(res, 400, {
            error: validation.errors.join(' '),
            errors: validation.errors,
          });
          return;
        }
        try {
          const updated = await repo.updateProduct(id, validation.data);
          if (!updated) {
            sendJson(res, 404, { error: 'Jewellery record not found.' });
            return;
          }
          sendJson(res, 200, { product: updated });
        } catch (err) {
          if (String(err.message).includes('UNIQUE') || err.code === '23505') {
            sendJson(res, 409, {
              error: `Jewellery ID "${validation.data.jewellery_code}" is already assigned to another record.`,
            });
            return;
          }
          throw err;
        }
        return;
      }

      if (adminItemMatch && method === 'DELETE') {
        if (!(await requireAdmin(req, res))) return;
        const id = Number.parseInt(adminItemMatch[1], 10);
        const deleted = await repo.deleteProduct(id);
        if (!deleted) {
          sendJson(res, 404, { error: 'Jewellery record not found.' });
          return;
        }
        sendJson(res, 200, { deleted });
        return;
      }

      // Admin: toggle active/inactive status
      const adminStatusMatch = /^\/api\/admin\/jewellery\/(\d+)\/status$/.exec(pathname);
      if (adminStatusMatch && method === 'PATCH') {
        if (!(await requireAdmin(req, res))) return;
        const id = Number.parseInt(adminStatusMatch[1], 10);
        const body = await readJsonBody(req);
        if (typeof body.is_active !== 'boolean') {
          sendJson(res, 400, { error: 'is_active boolean is required.' });
          return;
        }
        const updated = await repo.setProductStatus(id, body.is_active);
        if (!updated) {
          sendJson(res, 404, { error: 'Jewellery record not found.' });
          return;
        }
        sendJson(res, 200, { product: updated });
        return;
      }

      // Unhandled API routes
      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API endpoint not found.' });
        return;
      }

      // Static frontend assets
      if (method === 'GET' || method === 'HEAD') {
        const safePath = pathname === '/' ? '/index.html' : pathname;
        serveFileSafe(PUBLIC_DIR, safePath, res);
        return;
      }

      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
    } catch (err) {
      if (
        err.message === 'Invalid JSON request body' ||
        err.message === 'Request body too large' ||
        err.message.includes('must be')
      ) {
        sendJson(res, 400, { error: err.message });
        return;
      }
      console.error('[Server Error]', err);
      sendJson(res, 500, { error: 'An unexpected server error occurred.' });
    }
  });

  server.on('close', () => {
    repo.close();
  });

  return { server, repo };
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const { server, repo } = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(
      `Aurum Jewellery Inventory & Cost Calculator (${repo.mode}) running at http://127.0.0.1:${port}`
    );
  });
}

module.exports = { createAppServer };
