const crypto = require('node:crypto');
const { hashPassword } = require('../services/authService');
const { CATEGORIES, buildSeedDesigns } = require('./seedCatalog');

function createSupabaseStore({
  supabaseUrl,
  serviceRoleKey,
  anonKey,
  storageBucket = 'jewellery-images',
  fetchFn = globalThis.fetch,
}) {
  const baseUrl = String(supabaseUrl).replace(/\/+$/, '');
  const restUrl = `${baseUrl}/rest/v1`;
  const storageUrl = `${baseUrl}/storage/v1`;
  let cachedGoldRatesMem = null;

  async function restRequest(endpoint, { method = 'GET', body = null, headers = {} } = {}) {
    const res = await fetchFn(`${restUrl}${endpoint}`, {
      method,
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }

    if (!res.ok) {
      const msg =
        (json && (json.message || json.error || json.details)) ||
        `Supabase REST error (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = json && json.code;
      throw err;
    }

    const contentRange = res.headers.get('content-range');
    let totalCount = null;
    if (contentRange && contentRange.includes('/')) {
      const totalPart = contentRange.split('/')[1];
      if (totalPart !== '*') totalCount = Number.parseInt(totalPart, 10);
    }

    return { data: json, totalCount };
  }

  function normalizeProduct(row) {
    if (!row) return null;
    return {
      ...row,
      making_charge: Number(row.making_charge),
      wastage_percentage: Number(row.wastage_percentage),
      tax_percentage: Number(row.tax_percentage),
      stone_charge: Number(row.stone_charge),
      additional_charge: Number(row.additional_charge),
      is_active: Boolean(row.is_active),
    };
  }

  async function ensureSeeded() {
    // Seed categories if empty
    const { data: existingCats } = await restRequest('/jewellery_categories?select=id,name,slug,id_prefix');
    let catRows = existingCats || [];
    if (catRows.length === 0) {
      const { data: insertedCats } = await restRequest('/jewellery_categories', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: CATEGORIES.map((c) => ({
          name: c.name,
          slug: c.slug,
          id_prefix: c.id_prefix,
          description: c.description,
          display_order: c.display_order,
          is_active: true,
        })),
      });
      catRows = insertedCats || [];
    }

    const catMap = new Map(catRows.map((c) => [c.name.toLowerCase(), c]));

    // Seed 300 products if empty
    const { data: prodCheck } = await restRequest('/jewellery_products?select=id&limit=1');
    if (!prodCheck || prodCheck.length === 0) {
      const designs = buildSeedDesigns().map((d) => {
        const cat = catMap.get(d.category.toLowerCase());
        return {
          jewellery_code: d.jewellery_code,
          category_id: cat ? cat.id : null,
          jewellery_name: d.jewellery_name,
          category: d.category,
          subcategory: d.subcategory,
          image_url: d.image_url,
          image_source: d.image_source,
          purity: d.purity,
          making_charge: d.making_charge,
          making_charge_type: d.making_charge_type,
          wastage_percentage: d.wastage_percentage,
          tax_percentage: d.tax_percentage,
          stone_charge: d.stone_charge,
          additional_charge: d.additional_charge,
          description: d.description,
          is_active: true,
        };
      });

      // Batch insert in chunks of 100
      for (let i = 0; i < designs.length; i += 100) {
        await restRequest('/jewellery_products', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: designs.slice(i, i + 100),
        });
      }
    }

    // Seed default admin user if missing
    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Aurum@2026';
    const { data: adminRows } = await restRequest(
      `/admin_users?username=eq.${encodeURIComponent(adminUsername)}&select=id`
    );
    if (!adminRows || adminRows.length === 0) {
      await restRequest('/admin_users', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: {
          username: adminUsername,
          password_hash: hashPassword(adminPassword),
          role: 'admin',
        },
      });
    }
  }

  // Trigger async bootstrap check on startup
  const readyPromise = ensureSeeded().catch((err) => {
    console.warn('[Supabase Bootstrap Warning]', err.message);
  });

  async function resolveOrCreateCategory(categoryName) {
    const clean = String(categoryName || '').trim();
    const { data: cats } = await restRequest(
      `/jewellery_categories?name=ilike.${encodeURIComponent(clean)}&limit=1`
    );
    if (cats && cats[0]) return cats[0];

    const prefix = clean
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 3)
      .padEnd(3, 'X');
    const slug = clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const { data: created } = await restRequest('/jewellery_categories', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        name: clean,
        slug: slug || prefix.toLowerCase(),
        id_prefix: prefix,
        description: '',
        is_active: true,
      },
    });
    return created && created[0];
  }

  return {
    mode: 'supabase',
    anonKey: anonKey || null,

    async getSessionSecret() {
      return (
        process.env.SESSION_SECRET ||
        crypto.createHash('sha256').update(serviceRoleKey).digest('hex')
      );
    },

    async getAdminByUsername(username) {
      await readyPromise;
      const { data } = await restRequest(
        `/admin_users?username=eq.${encodeURIComponent(username)}&limit=1`
      );
      return (data && data[0]) || null;
    },

    async getCachedGoldRates() {
      return cachedGoldRatesMem;
    },

    async saveCachedGoldRates(rates, source, updatedAt) {
      cachedGoldRatesMem = { rates, source, updatedAt };
    },

    async listCategories({ includeInactive = false } = {}) {
      await readyPromise;
      const filter = includeInactive ? '' : '&is_active=eq.true';
      const { data: cats } = await restRequest(
        `/jewellery_categories?select=*${filter}&order=display_order.asc,id.asc`
      );
      const { data: prods } = await restRequest(
        '/jewellery_products?select=category_id,is_active'
      );
      const counts = new Map();
      for (const p of prods || []) {
        const cur = counts.get(p.category_id) || { total: 0, active: 0 };
        cur.total++;
        if (p.is_active) cur.active++;
        counts.set(p.category_id, cur);
      }
      return (cats || []).map((c) => {
        const cnt = counts.get(c.id) || { total: 0, active: 0 };
        return {
          ...c,
          product_count: cnt.total,
          active_count: cnt.active,
        };
      });
    },

    async createCategory(data) {
      await readyPromise;
      const { data: created } = await restRequest('/jewellery_categories', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: {
          name: data.name,
          slug: data.slug,
          id_prefix: data.id_prefix,
          description: data.description || '',
          is_active: Boolean(data.is_active ?? true),
        },
      });
      return created[0];
    },

    async listProducts({
      category = '',
      subcategory = '',
      purity = 'all',
      status = 'all',
      imageStatus = 'all',
      search = '',
      activeOnly = false,
      page = 1,
      pageSize = 24,
    } = {}) {
      await readyPromise;
      const filters = [];
      if (activeOnly || status === 'active') filters.push('is_active=eq.true');
      else if (status === 'inactive') filters.push('is_active=eq.false');

      if (imageStatus && imageStatus !== 'all') {
        filters.push(`image_status=eq.${encodeURIComponent(imageStatus.toLowerCase())}`);
      }

      if (category && category !== 'all') {
        filters.push(`category=ilike.${encodeURIComponent(category)}`);
      }
      if (subcategory && subcategory !== 'all') {
        filters.push(`subcategory=ilike.${encodeURIComponent(subcategory)}`);
      }
      if (purity && purity !== 'all') {
        filters.push(`purity=eq.${encodeURIComponent(purity.toUpperCase())}`);
      }
      if (search && search.trim()) {
        const s = `*${search.trim()}*`;
        filters.push(
          `or=(jewellery_code.ilike.${encodeURIComponent(s)},jewellery_name.ilike.${encodeURIComponent(
            s
          )},category.ilike.${encodeURIComponent(s)},subcategory.ilike.${encodeURIComponent(s)})`
        );
      }

      const safeSize = Math.max(1, Math.min(Number(pageSize) || 24, 500));
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeSize;
      const qs = [
        'select=*',
        'order=jewellery_code.asc',
        `limit=${safeSize}`,
        `offset=${offset}`,
        ...filters,
      ].join('&');

      const { data, totalCount } = await restRequest(`/jewellery_products?${qs}`, {
        headers: { Prefer: 'count=exact' },
      });
      const total = totalCount !== null ? totalCount : (data || []).length;
      const totalPages = Math.max(1, Math.ceil(total / safeSize));

      return {
        items: (data || []).map(normalizeProduct),
        total,
        page: safePage,
        pageSize: safeSize,
        totalPages,
      };
    },

    async listSubcategories(category = '') {
      await readyPromise;
      const filter =
        category && category !== 'all'
          ? `&category=ilike.${encodeURIComponent(category)}`
          : '';
      const { data } = await restRequest(
        `/jewellery_products?select=subcategory&is_active=eq.true${filter}`
      );
      return [...new Set((data || []).map((r) => r.subcategory).filter(Boolean))].sort();
    },

    async searchActiveProducts(query, limit = 10) {
      await readyPromise;
      const q = String(query || '').trim();
      const searchPart = q
        ? `&or=(jewellery_code.ilike.${encodeURIComponent(
            `*${q}*`
          )},jewellery_name.ilike.${encodeURIComponent(`*${q}*`)},category.ilike.${encodeURIComponent(
            `*${q}*`
          )})`
        : '';
      const { data } = await restRequest(
        `/jewellery_products?select=*&is_active=eq.true${searchPart}&order=jewellery_code.asc&limit=${limit}`
      );
      return (data || []).map(normalizeProduct);
    },

    async getProductByCode(code) {
      await readyPromise;
      const normalized = String(code || '').trim().toUpperCase();
      if (!normalized) return null;
      const { data } = await restRequest(
        `/jewellery_products?jewellery_code=ilike.${encodeURIComponent(normalized)}&limit=1`
      );
      return data && data[0] ? normalizeProduct(data[0]) : null;
    },

    async getProductById(id) {
      await readyPromise;
      const { data } = await restRequest(`/jewellery_products?id=eq.${id}&limit=1`);
      return data && data[0] ? normalizeProduct(data[0]) : null;
    },

    async generateNextCodeForCategory(categoryName) {
      await readyPromise;
      let prefix = 'JWL';
      if (categoryName) {
        const { data: cats } = await restRequest(
          `/jewellery_categories?name=ilike.${encodeURIComponent(categoryName.trim())}&limit=1`
        );
        if (cats && cats[0] && cats[0].id_prefix) {
          prefix = cats[0].id_prefix.toUpperCase();
        }
      }
      const { data: prods } = await restRequest(
        `/jewellery_products?select=jewellery_code&jewellery_code=ilike.${encodeURIComponent(
          `${prefix}*`
        )}`
      );
      let maxNum = 0;
      const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
      for (const p of prods || []) {
        const m = regex.exec(p.jewellery_code);
        if (m) {
          const n = Number.parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
    },

    async createProduct(data) {
      await readyPromise;
      const cat = await resolveOrCreateCategory(data.category);
      const imageUrl =
        data.image_url || `/api/images/designs/${encodeURIComponent(data.jewellery_code)}.svg`;
      const { data: created } = await restRequest('/jewellery_products', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: {
          jewellery_code: data.jewellery_code,
          category_id: cat ? cat.id : null,
          jewellery_name: data.jewellery_name,
          category: cat ? cat.name : data.category,
          subcategory: data.subcategory || '',
          image_url: imageUrl,
          image_source: data.image_source || 'illustrative',
          purity: data.purity,
          making_charge: data.making_charge,
          making_charge_type: data.making_charge_type,
          wastage_percentage: data.wastage_percentage,
          tax_percentage: data.tax_percentage,
          stone_charge: data.stone_charge,
          additional_charge: data.additional_charge,
          description: data.description || '',
          is_active: Boolean(data.is_active ?? true),
        },
      });
      return normalizeProduct(created[0]);
    },

    async updateProduct(id, data) {
      await readyPromise;
      const cat = await resolveOrCreateCategory(data.category);
      const payload = {
        jewellery_code: data.jewellery_code,
        category_id: cat ? cat.id : undefined,
        jewellery_name: data.jewellery_name,
        category: cat ? cat.name : data.category,
        subcategory: data.subcategory || '',
        purity: data.purity,
        making_charge: data.making_charge,
        making_charge_type: data.making_charge_type,
        wastage_percentage: data.wastage_percentage,
        tax_percentage: data.tax_percentage,
        stone_charge: data.stone_charge,
        additional_charge: data.additional_charge,
        description: data.description || '',
        is_active: Boolean(data.is_active ?? true),
        updated_at: new Date().toISOString(),
      };
      if (data.image_url) payload.image_url = data.image_url;
      if (data.image_source) payload.image_source = data.image_source;
      if (data.image_status) payload.image_status = data.image_status;

      const { data: updated } = await restRequest(`/jewellery_products?id=eq.${id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: payload,
      });
      return updated && updated[0] ? normalizeProduct(updated[0]) : null;
    },

    async getUsedSourceImageUrls(excludeProductId = null) {
      await readyPromise;
      const { data } = await restRequest(
        '/jewellery_products?select=id,jewellery_code,source_image_url&source_image_url=neq.'
      );
      const map = new Map();
      for (const r of data || []) {
        if (excludeProductId && r.id === excludeProductId) continue;
        if (r.source_image_url) map.set(r.source_image_url, r.jewellery_code);
      }
      return map;
    },

    async updateProductImageMetadata(id, fields) {
      await readyPromise;
      const { data: updated } = await restRequest(`/jewellery_products?id=eq.${id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: {
          ...fields,
          updated_at: new Date().toISOString(),
        },
      });
      return updated && updated[0] ? normalizeProduct(updated[0]) : null;
    },

    async setProductStatus(id, isActive) {
      await readyPromise;
      const { data: updated } = await restRequest(`/jewellery_products?id=eq.${id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: { is_active: Boolean(isActive), updated_at: new Date().toISOString() },
      });
      return updated && updated[0] ? normalizeProduct(updated[0]) : null;
    },

    async deleteProduct(id) {
      await readyPromise;
      const { data: deleted } = await restRequest(`/jewellery_products?id=eq.${id}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' },
      });
      return deleted && deleted[0] ? normalizeProduct(deleted[0]) : null;
    },

    async saveUploadedImage({ jewelleryCode, ext, mimeType, buffer }) {
      const safeCode = String(jewelleryCode || 'DESIGN')
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const cleanExt = String(ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const objectPath = `${safeCode}/${Date.now()}.${cleanExt}`;

      const uploadRes = await fetchFn(`${storageUrl}/object/${storageBucket}/${objectPath}`, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': mimeType || 'image/png',
          'x-upsert': 'true',
        },
        body: buffer,
        signal: AbortSignal.timeout(15000),
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(`Supabase Storage upload failed (${uploadRes.status}): ${errText}`);
      }

      return {
        image_url: `${storageUrl}/object/public/${storageBucket}/${objectPath}`,
        image_source: 'uploaded',
      };
    },

    async exportProductsAll() {
      await readyPromise;
      const { data } = await restRequest(
        '/jewellery_products?select=*&order=category.asc,jewellery_code.asc'
      );
      return (data || []).map(normalizeProduct);
    },

    async importProductsBatch(validatedRows) {
      await readyPromise;
      let created = 0;
      let updated = 0;
      for (const item of validatedRows) {
        const existing = await this.getProductByCode(item.jewellery_code);
        if (existing) {
          await this.updateProduct(existing.id, item);
          updated++;
        } else {
          await this.createProduct(item);
          created++;
        }
      }
      return { created, updated };
    },

    async createBillingRecord(record) {
      await readyPromise;
      const { data: created } = await restRequest('/billing_records', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: record,
      });
      return created && created[0];
    },

    async listBillingRecords({ limit = 50 } = {}) {
      await readyPromise;
      const { data } = await restRequest(
        `/billing_records?select=*&order=id.desc&limit=${limit}`
      );
      return data || [];
    },

    async getAdminStats() {
      await readyPromise;
      const { data: prods } = await restRequest(
        '/jewellery_products?select=is_active,making_charge,making_charge_type,image_status,image_source'
      );
      const { data: cats } = await restRequest('/jewellery_categories?select=id&is_active=eq.true');
      const { totalCount: billCount } = await restRequest('/billing_records?select=id&limit=1', {
        headers: { Prefer: 'count=exact' },
      });

      const list = prods || [];
      const active = list.filter((p) => p.is_active).length;
      const image_available = list.filter(
        (p) => (p.image_status || (p.image_source === 'uploaded' ? 'available' : 'missing')) === 'available'
      ).length;
      const image_failed = list.filter((p) => p.image_status === 'failed').length;
      const image_missing = list.length - image_available - image_failed;
      const perGram = list.filter((p) => p.making_charge_type === 'per_gram');
      const avgMaking =
        perGram.length > 0
          ? perGram.reduce((acc, p) => acc + Number(p.making_charge), 0) / perGram.length
          : 0;

      return {
        total_products: list.length,
        active_products: active,
        inactive_products: list.length - active,
        image_available,
        image_missing,
        image_failed,
        avg_per_gram_making: Math.round(avgMaking * 100) / 100,
        total_categories: (cats || []).length,
        total_bills: billCount || 0,
      };
    },

    close() {
      // Stateless REST client
    },
  };
}

module.exports = {
  createSupabaseStore,
};
