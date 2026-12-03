const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('../services/authService');
const { CATEGORIES, buildSeedDesigns } = require('./seedCatalog');

function normalizeCategoryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    id_prefix: row.id_prefix,
    description: row.description || '',
    display_order: Number(row.display_order || 0),
    is_active: Boolean(row.is_active),
    product_count: row.product_count !== undefined ? Number(row.product_count) : undefined,
    active_count: row.active_count !== undefined ? Number(row.active_count) : undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function normalizeProductRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    jewellery_code: row.jewellery_code,
    category_id: row.category_id,
    jewellery_name: row.jewellery_name,
    category: row.category,
    subcategory: row.subcategory || '',
    image_url: row.image_url,
    image_source: row.image_source || 'illustrative',
    image_status:
      row.image_status ||
      (row.image_source === 'uploaded' ? 'available' : 'missing'),
    image_search_query: row.image_search_query || '',
    image_provider: row.image_provider || '',
    image_license: row.image_license || '',
    image_attribution: row.image_attribution || '',
    source_image_url: row.source_image_url || '',
    image_fetch_error: row.image_fetch_error || '',
    purity: row.purity,
    making_charge: Number(row.making_charge),
    making_charge_type: row.making_charge_type,
    wastage_percentage: Number(row.wastage_percentage),
    tax_percentage: Number(row.tax_percentage),
    stone_charge: Number(row.stone_charge),
    additional_charge: Number(row.additional_charge),
    description: row.description || '',
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function createSqliteStore({ dbPath, uploadsDir }) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  fs.mkdirSync(uploadsDir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  function ensureSchemaAndSeed() {
    db.exec(`
      CREATE TABLE IF NOT EXISTS jewellery_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        slug TEXT NOT NULL UNIQUE,
        id_prefix TEXT NOT NULL UNIQUE COLLATE NOCASE,
        description TEXT NOT NULL DEFAULT '',
        display_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jewellery_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        jewellery_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
        category_id INTEGER REFERENCES jewellery_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        jewellery_name TEXT NOT NULL,
        category TEXT NOT NULL,
        subcategory TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        image_source TEXT NOT NULL DEFAULT 'illustrative' CHECK (image_source IN ('illustrative', 'uploaded')),
        image_status TEXT NOT NULL DEFAULT 'missing' CHECK (image_status IN ('available', 'missing', 'failed')),
        image_search_query TEXT NOT NULL DEFAULT '',
        image_provider TEXT NOT NULL DEFAULT '',
        image_license TEXT NOT NULL DEFAULT '',
        image_attribution TEXT NOT NULL DEFAULT '',
        source_image_url TEXT NOT NULL DEFAULT '',
        image_fetch_error TEXT NOT NULL DEFAULT '',
        purity TEXT NOT NULL CHECK (purity IN ('18K', '21K', '22K', '24K')),
        making_charge REAL NOT NULL CHECK (making_charge >= 0),
        making_charge_type TEXT NOT NULL CHECK (making_charge_type IN ('per_gram', 'fixed')),
        wastage_percentage REAL NOT NULL CHECK (wastage_percentage >= 0 AND wastage_percentage <= 100),
        tax_percentage REAL NOT NULL DEFAULT 3 CHECK (tax_percentage >= 0 AND tax_percentage <= 100),
        stone_charge REAL NOT NULL DEFAULT 0 CHECK (stone_charge >= 0),
        additional_charge REAL NOT NULL DEFAULT 0 CHECK (additional_charge >= 0),
        description TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS billing_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invoice_number TEXT NOT NULL UNIQUE,
        product_id INTEGER REFERENCES jewellery_products(id) ON DELETE SET NULL,
        jewellery_code TEXT NOT NULL,
        jewellery_name TEXT NOT NULL,
        category TEXT NOT NULL,
        purity TEXT NOT NULL,
        weight_grams REAL NOT NULL CHECK (weight_grams > 0),
        gold_rate REAL NOT NULL,
        gold_amount REAL NOT NULL,
        making_charge REAL NOT NULL,
        making_charge_type TEXT NOT NULL,
        making_charge_amount REAL NOT NULL,
        wastage_percentage REAL NOT NULL,
        wastage_amount REAL NOT NULL,
        stone_charge REAL NOT NULL DEFAULT 0,
        additional_charge REAL NOT NULL DEFAULT 0,
        subtotal REAL NOT NULL,
        tax_percentage REAL NOT NULL,
        tax_amount REAL NOT NULL,
        final_cost REAL NOT NULL,
        customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
        customer_phone TEXT NOT NULL DEFAULT '',
        rate_source TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_billing_created_at ON billing_records(created_at DESC);

      CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS gold_rate_cache (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        rates_json TEXT NOT NULL,
        source TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Migrate older v1 schema if jewellery_products existed without new columns
    const cols = db.prepare('PRAGMA table_info(jewellery_products)').all();
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('category_id')) {
      db.exec('ALTER TABLE jewellery_products ADD COLUMN category_id INTEGER;');
    }
    if (!colNames.has('subcategory')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN subcategory TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_url')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_url TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_source')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_source TEXT NOT NULL DEFAULT 'illustrative';");
    }
    if (!colNames.has('image_status')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_status TEXT NOT NULL DEFAULT 'missing';");
      db.exec("UPDATE jewellery_products SET image_status = 'available' WHERE image_source = 'uploaded';");
    }
    if (!colNames.has('image_search_query')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_search_query TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_provider')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_provider TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_license')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_license TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_attribution')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_attribution TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('source_image_url')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN source_image_url TEXT NOT NULL DEFAULT '';");
    }
    if (!colNames.has('image_fetch_error')) {
      db.exec("ALTER TABLE jewellery_products ADD COLUMN image_fetch_error TEXT NOT NULL DEFAULT '';");
    }

    const adminCols = db.prepare('PRAGMA table_info(admin_users)').all();
    if (!new Set(adminCols.map((c) => c.name)).has('role')) {
      db.exec("ALTER TABLE admin_users ADD COLUMN role TEXT NOT NULL DEFAULT 'admin';");
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_jewellery_code ON jewellery_products(jewellery_code);
      CREATE INDEX IF NOT EXISTS idx_jewellery_category_id ON jewellery_products(category_id);
      CREATE INDEX IF NOT EXISTS idx_jewellery_active ON jewellery_products(is_active);
      CREATE INDEX IF NOT EXISTS idx_jewellery_purity ON jewellery_products(purity);
      CREATE INDEX IF NOT EXISTS idx_jewellery_image_status ON jewellery_products(image_status);
    `);

    seedCategoriesAndDesigns();
    curateGeneratedSamples();
    seedAdminAndSecrets();
  }

  function seedCategoriesAndDesigns() {
    const now = new Date().toISOString();
    const catCount = db.prepare('SELECT COUNT(*) AS count FROM jewellery_categories').get().count;

    if (catCount === 0) {
      const insertCat = db.prepare(`
        INSERT INTO jewellery_categories (
          name, slug, id_prefix, description, display_order, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      `);
      for (const cat of CATEGORIES) {
        insertCat.run(cat.name, cat.slug, cat.id_prefix, cat.description, cat.display_order, now, now);
      }
    }

    const categoryRows = db.prepare('SELECT id, name, slug, id_prefix FROM jewellery_categories').all();
    const catByName = new Map(categoryRows.map((c) => [c.name.toLowerCase(), c]));

    const prodCount = db.prepare('SELECT COUNT(*) AS count FROM jewellery_products').get().count;
    // Upgrade legacy 8-item JWL001-JWL008 seed or seed fresh 300-item dataset
    const legacyOnly =
      prodCount === 8 &&
      db.prepare("SELECT COUNT(*) AS count FROM jewellery_products WHERE jewellery_code LIKE 'JWL00%'").get().count === 8;

    if (prodCount === 0 || legacyOnly) {
      if (legacyOnly) {
        db.exec('DELETE FROM jewellery_products;');
      }
      const designs = buildSeedDesigns();
      const insertProd = db.prepare(`
        INSERT INTO jewellery_products (
          jewellery_code, category_id, jewellery_name, category, subcategory,
          image_url, image_source, purity, making_charge, making_charge_type,
          wastage_percentage, tax_percentage, stone_charge, additional_charge,
          description, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      db.exec('BEGIN;');
      try {
        for (const item of designs) {
          const catRow = catByName.get(item.category.toLowerCase());
          insertProd.run(
            item.jewellery_code,
            catRow ? catRow.id : null,
            item.jewellery_name,
            item.category,
            item.subcategory,
            item.image_url,
            item.image_source,
            item.purity,
            item.making_charge,
            item.making_charge_type,
            item.wastage_percentage,
            item.tax_percentage,
            item.stone_charge,
            item.additional_charge,
            item.description,
            item.is_active,
            now,
            now
          );
        }
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    }
  }

  // Safely trim legacy auto-generated catalogue rows to the 60-design catalogue.
  // Only rows bearing the old generator's description signature are eligible;
  // uploaded images and manually-created products are never deleted or rewritten.
  function curateGeneratedSamples() {
    const generated = db.prepare(`
      SELECT id, jewellery_code, image_source
      FROM jewellery_products
      WHERE description LIKE '%featuring%in certified% gold.%'
    `).all();
    if (generated.length === 0) return;

    const keepCodes = new Set(buildSeedDesigns().map((d) => d.jewellery_code));
    const remove = db.prepare(
      `DELETE FROM jewellery_products WHERE id = ? AND image_source <> 'uploaded'`
    );
    db.exec('BEGIN;');
    try {
      for (const row of generated) {
        if (!keepCodes.has(row.jewellery_code) && row.image_source !== 'uploaded') {
          remove.run(row.id);
        }
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  function seedAdminAndSecrets() {
    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Aurum@2026';
    const existingAdmin = db
      .prepare('SELECT id FROM admin_users WHERE username = ?')
      .get(adminUsername);
    if (!existingAdmin) {
      db.prepare(
        'INSERT INTO admin_users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)'
      ).run(adminUsername, hashPassword(adminPassword), 'admin', new Date().toISOString());
    }

    const secretRow = db
      .prepare("SELECT value FROM app_config WHERE key = 'session_secret'")
      .get();
    if (!secretRow) {
      db.prepare("INSERT INTO app_config (key, value) VALUES ('session_secret', ?)").run(
        crypto.randomBytes(32).toString('hex')
      );
    }
  }

  ensureSchemaAndSeed();

  function resolveOrCreateCategory(categoryInput, fallbackPrefix = null) {
    const cleanName = String(categoryInput || '').trim();
    if (!cleanName) return null;

    let existing = db
      .prepare('SELECT * FROM jewellery_categories WHERE name = ? COLLATE NOCASE OR slug = ? COLLATE NOCASE')
      .get(cleanName, cleanName.toLowerCase());
    if (existing) return existing;

    // Auto-create category during CSV/Excel import if missing
    const now = new Date().toISOString();
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    let prefix =
      fallbackPrefix ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 3)
        .padEnd(3, 'X');

    let suffix = 1;
    let candidate = prefix;
    while (
      db
        .prepare('SELECT 1 FROM jewellery_categories WHERE id_prefix = ? COLLATE NOCASE')
        .get(candidate)
    ) {
      candidate = `${prefix.slice(0, 2)}${suffix}`;
      suffix++;
    }

    const maxOrder = db
      .prepare('SELECT COALESCE(MAX(display_order), 0) AS m FROM jewellery_categories')
      .get().m;
    const res = db
      .prepare(
        `INSERT INTO jewellery_categories (name, slug, id_prefix, description, display_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, '', ?, 1, ?, ?)`
      )
      .run(cleanName, slug || candidate.toLowerCase(), candidate, maxOrder + 1, now, now);
    return db.prepare('SELECT * FROM jewellery_categories WHERE id = ?').get(res.lastInsertRowid);
  }

  return {
    mode: 'sqlite',

    async getSessionSecret() {
      if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
      const row = db
        .prepare("SELECT value FROM app_config WHERE key = 'session_secret'")
        .get();
      return row ? row.value : 'fallback-dev-secret';
    },

    async getAdminByUsername(username) {
      return db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username) || null;
    },

    async getCachedGoldRates() {
      const row = db.prepare('SELECT * FROM gold_rate_cache WHERE id = 1').get();
      if (!row) return null;
      try {
        return {
          rates: JSON.parse(row.rates_json),
          source: row.source,
          updatedAt: row.updated_at,
        };
      } catch {
        return null;
      }
    },

    async saveCachedGoldRates(rates, source, updatedAt) {
      db.prepare(`
        INSERT INTO gold_rate_cache (id, rates_json, source, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          rates_json = excluded.rates_json,
          source = excluded.source,
          updated_at = excluded.updated_at
      `).run(JSON.stringify(rates), source, updatedAt);
    },

    async listCategories({ includeInactive = false } = {}) {
      const where = includeInactive ? '' : 'WHERE c.is_active = 1';
      const rows = db
        .prepare(`
          SELECT c.*,
            COUNT(p.id) AS product_count,
            COALESCE(SUM(CASE WHEN p.is_active = 1 THEN 1 ELSE 0 END), 0) AS active_count
          FROM jewellery_categories c
          LEFT JOIN jewellery_products p ON p.category_id = c.id
          ${where}
          GROUP BY c.id
          ORDER BY c.display_order ASC, c.id ASC
        `)
        .all();
      return rows.map(normalizeCategoryRow);
    },

    async createCategory(data) {
      const now = new Date().toISOString();
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(display_order), 0) AS m FROM jewellery_categories')
        .get().m;
      const res = db
        .prepare(
          `INSERT INTO jewellery_categories (name, slug, id_prefix, description, display_order, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          data.name,
          data.slug,
          data.id_prefix,
          data.description || '',
          maxOrder + 1,
          data.is_active ?? 1,
          now,
          now
        );
      const row = db
        .prepare('SELECT * FROM jewellery_categories WHERE id = ?')
        .get(res.lastInsertRowid);
      return normalizeCategoryRow(row);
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
      const conditions = [];
      const params = [];

      if (activeOnly || status === 'active') {
        conditions.push('is_active = 1');
      } else if (status === 'inactive') {
        conditions.push('is_active = 0');
      }

      if (imageStatus && imageStatus !== 'all') {
        conditions.push('image_status = ?');
        params.push(imageStatus.toLowerCase());
      }

      if (category && category !== 'all') {
        conditions.push('(category = ? COLLATE NOCASE OR category_id = ?)');
        params.push(category, Number(category) || -1);
      }

      if (subcategory && subcategory !== 'all') {
        conditions.push('subcategory = ? COLLATE NOCASE');
        params.push(subcategory);
      }

      if (purity && purity !== 'all') {
        conditions.push('purity = ?');
        params.push(purity.toUpperCase());
      }

      if (search && search.trim()) {
        const pattern = `%${search.trim()}%`;
        conditions.push(
          '(jewellery_code LIKE ? COLLATE NOCASE OR jewellery_name LIKE ? COLLATE NOCASE OR category LIKE ? COLLATE NOCASE OR subcategory LIKE ? COLLATE NOCASE)'
        );
        params.push(pattern, pattern, pattern, pattern);
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const total = db
        .prepare(`SELECT COUNT(*) AS count FROM jewellery_products ${whereClause}`)
        .get(...params).count;

      const safeSize = Math.max(1, Math.min(Number(pageSize) || 24, 500));
      const totalPages = Math.max(1, Math.ceil(total / safeSize));
      const safePage = Math.max(1, Math.min(Number(page) || 1, totalPages));
      const offset = (safePage - 1) * safeSize;

      const rows = db
        .prepare(
          `SELECT * FROM jewellery_products ${whereClause}
           ORDER BY jewellery_code ASC
           LIMIT ? OFFSET ?`
        )
        .all(...params, safeSize, offset);

      return {
        items: rows.map(normalizeProductRow),
        total,
        page: safePage,
        pageSize: safeSize,
        totalPages,
      };
    },

    async listSubcategories(category = '') {
      const where =
        category && category !== 'all'
          ? 'WHERE category = ? COLLATE NOCASE AND is_active = 1'
          : 'WHERE is_active = 1';
      const params = category && category !== 'all' ? [category] : [];
      const rows = db
        .prepare(
          `SELECT DISTINCT subcategory FROM jewellery_products ${where} ORDER BY subcategory ASC`
        )
        .all(...params);
      return rows.map((r) => r.subcategory).filter(Boolean);
    },

    async searchActiveProducts(query, limit = 10) {
      const q = String(query || '').trim();
      if (!q) {
        const rows = db
          .prepare(
            'SELECT * FROM jewellery_products WHERE is_active = 1 ORDER BY jewellery_code ASC LIMIT ?'
          )
          .all(limit);
        return rows.map(normalizeProductRow);
      }
      const pattern = `%${q}%`;
      const rows = db
        .prepare(
          `SELECT * FROM jewellery_products
           WHERE is_active = 1
             AND (jewellery_code LIKE ? COLLATE NOCASE
                  OR jewellery_name LIKE ? COLLATE NOCASE
                  OR category LIKE ? COLLATE NOCASE
                  OR subcategory LIKE ? COLLATE NOCASE)
           ORDER BY
             CASE WHEN jewellery_code = ? COLLATE NOCASE THEN 0
                  WHEN jewellery_code LIKE ? COLLATE NOCASE THEN 1
                  ELSE 2 END,
             jewellery_code ASC
           LIMIT ?`
        )
        .all(pattern, pattern, pattern, pattern, q, `${q}%`, limit);
      return rows.map(normalizeProductRow);
    },

    async getProductByCode(code) {
      const normalized = String(code || '').trim().toUpperCase();
      if (!normalized) return null;
      const row = db
        .prepare('SELECT * FROM jewellery_products WHERE jewellery_code = ? COLLATE NOCASE')
        .get(normalized);
      return normalizeProductRow(row);
    },

    async getProductById(id) {
      const row = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      return normalizeProductRow(row);
    },

    async generateNextCodeForCategory(categoryName) {
      let prefix = 'JWL';
      if (categoryName) {
        const cat = db
          .prepare('SELECT id_prefix FROM jewellery_categories WHERE name = ? COLLATE NOCASE')
          .get(String(categoryName).trim());
        if (cat && cat.id_prefix) {
          prefix = cat.id_prefix.toUpperCase();
        }
      }

      const rows = db
        .prepare('SELECT jewellery_code FROM jewellery_products WHERE jewellery_code LIKE ? COLLATE NOCASE')
        .all(`${prefix}%`);

      let maxNum = 0;
      const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
      for (const row of rows) {
        const m = regex.exec(row.jewellery_code.trim());
        if (m) {
          const n = Number.parseInt(m[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }

      let candidateNum = maxNum + 1;
      while (true) {
        const candidate = `${prefix}${String(candidateNum).padStart(3, '0')}`;
        const exists = db
          .prepare('SELECT 1 FROM jewellery_products WHERE jewellery_code = ? COLLATE NOCASE')
          .get(candidate);
        if (!exists) return candidate;
        candidateNum++;
      }
    },

    async createProduct(data) {
      const now = new Date().toISOString();
      const catRow = resolveOrCreateCategory(data.category);
      const imageUrl =
        data.image_url || `/api/images/designs/${encodeURIComponent(data.jewellery_code)}.svg`;
      const imageSource = data.image_source || 'illustrative';

      const res = db
        .prepare(`
          INSERT INTO jewellery_products (
            jewellery_code, category_id, jewellery_name, category, subcategory,
            image_url, image_source, purity, making_charge, making_charge_type,
            wastage_percentage, tax_percentage, stone_charge, additional_charge,
            description, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          data.jewellery_code,
          catRow ? catRow.id : data.category_id || null,
          data.jewellery_name,
          catRow ? catRow.name : data.category,
          data.subcategory || '',
          imageUrl,
          imageSource,
          data.purity,
          data.making_charge,
          data.making_charge_type,
          data.wastage_percentage,
          data.tax_percentage,
          data.stone_charge,
          data.additional_charge,
          data.description || '',
          data.is_active === undefined ? 1 : (data.is_active ? 1 : 0),
          now,
          now
        );

      const row = db
        .prepare('SELECT * FROM jewellery_products WHERE id = ?')
        .get(res.lastInsertRowid);
      return normalizeProductRow(row);
    },

    async updateProduct(id, data) {
      const existing = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      if (!existing) return null;

      const now = new Date().toISOString();
      const catRow = resolveOrCreateCategory(data.category || existing.category);
      const nextCode = data.jewellery_code || existing.jewellery_code;

      let nextImageUrl = data.image_url || existing.image_url;
      let nextImageSource = data.image_source || existing.image_source;
      let nextImageStatus =
        data.image_status ||
        (nextImageSource === 'uploaded' ? 'available' : existing.image_status || 'missing');
      if (!data.image_url && existing.image_source === 'illustrative') {
        nextImageUrl = `/api/images/designs/${encodeURIComponent(nextCode)}.svg`;
      }

      db.prepare(`
        UPDATE jewellery_products
        SET jewellery_code = ?,
            category_id = ?,
            jewellery_name = ?,
            category = ?,
            subcategory = ?,
            image_url = ?,
            image_source = ?,
            image_status = ?,
            purity = ?,
            making_charge = ?,
            making_charge_type = ?,
            wastage_percentage = ?,
            tax_percentage = ?,
            stone_charge = ?,
            additional_charge = ?,
            description = ?,
            is_active = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        nextCode,
        catRow ? catRow.id : existing.category_id,
        data.jewellery_name,
        catRow ? catRow.name : data.category,
        data.subcategory ?? existing.subcategory,
        nextImageUrl,
        nextImageSource,
        nextImageStatus,
        data.purity,
        data.making_charge,
        data.making_charge_type,
        data.wastage_percentage,
        data.tax_percentage,
        data.stone_charge,
        data.additional_charge,
        data.description ?? existing.description,
        data.is_active === undefined ? existing.is_active : (data.is_active ? 1 : 0),
        now,
        id
      );

      const row = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      return normalizeProductRow(row);
    },

    async getUsedSourceImageUrls(excludeProductId = null) {
      const rows = db
        .prepare(
          "SELECT id, jewellery_code, source_image_url FROM jewellery_products WHERE source_image_url != ''"
        )
        .all();
      const map = new Map();
      for (const r of rows) {
        if (excludeProductId && r.id === excludeProductId) continue;
        map.set(r.source_image_url, r.jewellery_code);
      }
      return map;
    },

    async updateProductImageMetadata(id, fields) {
      const existing = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      if (!existing) return null;
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE jewellery_products
        SET image_url = ?,
            image_source = ?,
            image_status = ?,
            image_search_query = ?,
            image_provider = ?,
            image_license = ?,
            image_attribution = ?,
            source_image_url = ?,
            image_fetch_error = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        fields.image_url ?? existing.image_url,
        fields.image_source ?? existing.image_source,
        fields.image_status ?? existing.image_status,
        fields.image_search_query ?? existing.image_search_query ?? '',
        fields.image_provider ?? existing.image_provider ?? '',
        fields.image_license ?? existing.image_license ?? '',
        fields.image_attribution ?? existing.image_attribution ?? '',
        fields.source_image_url ?? existing.source_image_url ?? '',
        fields.image_fetch_error ?? '',
        now,
        id
      );
      const row = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      return normalizeProductRow(row);
    },

    async setProductStatus(id, isActive) {
      const existing = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      if (!existing) return null;
      const now = new Date().toISOString();
      db.prepare('UPDATE jewellery_products SET is_active = ?, updated_at = ? WHERE id = ?').run(
        isActive ? 1 : 0,
        now,
        id
      );
      const row = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      return normalizeProductRow(row);
    },

    async deleteProduct(id) {
      const existing = db.prepare('SELECT * FROM jewellery_products WHERE id = ?').get(id);
      if (!existing) return null;
      db.prepare('DELETE FROM jewellery_products WHERE id = ?').run(id);
      return normalizeProductRow(existing);
    },

    async saveUploadedImage({ jewelleryCode, ext, buffer }) {
      const safeCode = String(jewelleryCode || 'DESIGN')
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const cleanExt = String(ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const filename = `${safeCode}-${Date.now()}.${cleanExt}`;
      const filePath = path.join(uploadsDir, filename);
      fs.writeFileSync(filePath, buffer);
      return {
        image_url: `/uploads/${filename}`,
        image_source: 'uploaded',
      };
    },

    async exportProductsAll() {
      const rows = db
        .prepare('SELECT * FROM jewellery_products ORDER BY category ASC, jewellery_code ASC')
        .all();
      return rows.map(normalizeProductRow);
    },

    async importProductsBatch(validatedRows) {
      let created = 0;
      let updated = 0;
      const now = new Date().toISOString();

      db.exec('BEGIN;');
      try {
        for (const item of validatedRows) {
          const catRow = resolveOrCreateCategory(item.category);
          const existing = db
            .prepare('SELECT * FROM jewellery_products WHERE jewellery_code = ? COLLATE NOCASE')
            .get(item.jewellery_code);

          const imageUrl =
            item.image_url ||
            (existing ? existing.image_url : `/api/images/designs/${encodeURIComponent(item.jewellery_code)}.svg`);
          const imageSource =
            item.image_source || (existing ? existing.image_source : 'illustrative');

          if (existing) {
            db.prepare(`
              UPDATE jewellery_products
              SET category_id = ?, jewellery_name = ?, category = ?, subcategory = ?,
                  image_url = ?, image_source = ?, purity = ?, making_charge = ?,
                  making_charge_type = ?, wastage_percentage = ?, tax_percentage = ?,
                  stone_charge = ?, additional_charge = ?, description = ?, is_active = ?,
                  updated_at = ?
              WHERE id = ?
            `).run(
              catRow ? catRow.id : existing.category_id,
              item.jewellery_name,
              catRow ? catRow.name : item.category,
              item.subcategory || '',
              imageUrl,
              imageSource,
              item.purity,
              item.making_charge,
              item.making_charge_type,
              item.wastage_percentage,
              item.tax_percentage,
              item.stone_charge,
              item.additional_charge,
              item.description || '',
              item.is_active === undefined ? 1 : (item.is_active ? 1 : 0),
              now,
              existing.id
            );
            updated++;
          } else {
            db.prepare(`
              INSERT INTO jewellery_products (
                jewellery_code, category_id, jewellery_name, category, subcategory,
                image_url, image_source, purity, making_charge, making_charge_type,
                wastage_percentage, tax_percentage, stone_charge, additional_charge,
                description, is_active, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              item.jewellery_code,
              catRow ? catRow.id : null,
              item.jewellery_name,
              catRow ? catRow.name : item.category,
              item.subcategory || '',
              imageUrl,
              imageSource,
              item.purity,
              item.making_charge,
              item.making_charge_type,
              item.wastage_percentage,
              item.tax_percentage,
              item.stone_charge,
              item.additional_charge,
              item.description || '',
              item.is_active === undefined ? 1 : (item.is_active ? 1 : 0),
              now,
              now
            );
            created++;
          }
        }
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      return { created, updated };
    },

    async createBillingRecord(record) {
      const now = new Date().toISOString();
      const res = db
        .prepare(`
          INSERT INTO billing_records (
            invoice_number, product_id, jewellery_code, jewellery_name, category,
            purity, weight_grams, gold_rate, gold_amount, making_charge, making_charge_type,
            making_charge_amount, wastage_percentage, wastage_amount, stone_charge,
            additional_charge, subtotal, tax_percentage, tax_amount, final_cost,
            customer_name, customer_phone, rate_source, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          record.invoice_number,
          record.product_id || null,
          record.jewellery_code,
          record.jewellery_name,
          record.category,
          record.purity,
          record.weight_grams,
          record.gold_rate,
          record.gold_amount,
          record.making_charge,
          record.making_charge_type,
          record.making_charge_amount,
          record.wastage_percentage,
          record.wastage_amount,
          record.stone_charge,
          record.additional_charge,
          record.subtotal,
          record.tax_percentage,
          record.tax_amount,
          record.final_cost,
          record.customer_name || 'Walk-in Customer',
          record.customer_phone || '',
          record.rate_source || '',
          now
        );
      return db.prepare('SELECT * FROM billing_records WHERE id = ?').get(res.lastInsertRowid);
    },

    async listBillingRecords({ limit = 50 } = {}) {
      return db
        .prepare('SELECT * FROM billing_records ORDER BY id DESC LIMIT ?')
        .all(limit);
    },

    async getAdminStats() {
      const stats = db
        .prepare(`
          SELECT
            COUNT(*) AS total_products,
            COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS active_products,
            COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS inactive_products,
            COALESCE(SUM(CASE WHEN image_status = 'available' THEN 1 ELSE 0 END), 0) AS image_available,
            COALESCE(SUM(CASE WHEN image_status = 'missing' THEN 1 ELSE 0 END), 0) AS image_missing,
            COALESCE(SUM(CASE WHEN image_status = 'failed' THEN 1 ELSE 0 END), 0) AS image_failed,
            COALESCE(AVG(CASE WHEN making_charge_type = 'per_gram' THEN making_charge END), 0) AS avg_per_gram_making
          FROM jewellery_products
        `)
        .get();
      const categoryCount = db
        .prepare('SELECT COUNT(*) AS count FROM jewellery_categories WHERE is_active = 1')
        .get().count;
      const billCount = db.prepare('SELECT COUNT(*) AS count FROM billing_records').get().count;
      return {
        total_products: Number(stats.total_products),
        active_products: Number(stats.active_products),
        inactive_products: Number(stats.inactive_products),
        image_available: Number(stats.image_available),
        image_missing: Number(stats.image_missing),
        image_failed: Number(stats.image_failed),
        avg_per_gram_making: Math.round(Number(stats.avg_per_gram_making || 0) * 100) / 100,
        total_categories: Number(categoryCount),
        total_bills: Number(billCount),
      };
    },

    close() {
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        db.close();
      } catch {
        // ignore close errors
      }
    },
  };
}

module.exports = {
  createSqliteStore,
};
