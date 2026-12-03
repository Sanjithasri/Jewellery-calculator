#!/usr/bin/env node
// Keep only the first N designs per category (default 5) so you can add your own photos.
// Designs that already have an uploaded photo are always kept.
//   npm run trim          -> 5 per category
//   npm run trim -- 3     -> 3 per category
const { createRepository } = require('../src/db/repository');

async function main() {
  const keep = Math.max(1, parseInt(process.argv[2], 10) || 5);
  const repo = createRepository();
  const { items } = await repo.listProducts({ page: 1, pageSize: 500, status: 'all' });
  const seen = {};
  let removed = 0;
  for (const p of items.sort((a, b) => a.jewellery_code.localeCompare(b.jewellery_code))) {
    seen[p.category] = (seen[p.category] || 0) + 1;
    if (seen[p.category] > keep && p.image_source !== 'uploaded') {
      await repo.deleteProduct(p.id);
      removed++;
    }
  }
  console.log(`Removed ${removed} designs. Kept the first ${keep} per category (plus any with an uploaded photo).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
