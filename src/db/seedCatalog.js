const CATEGORIES = [
  {
    name: 'Necklaces',
    slug: 'necklaces',
    id_prefix: 'NCK',
    count: 5,
    display_order: 1,
    description: 'Traditional temple harams, kasu malas, bridal collars, and contemporary gold necklaces.',
    subcategories: [
      'Temple Necklace',
      'Bridal Haram',
      'Kasu Mala',
      'Short Necklace',
      'Long Necklace',
      'Antique Necklace',
      'Nakshi Necklace',
      'Lakshmi Necklace',
      'Floral Necklace',
      'Beaded Gold Necklace',
    ],
  },
  {
    name: 'Chains',
    slug: 'chains',
    id_prefix: 'CHN',
    count: 5,
    display_order: 2,
    description: 'Hand-woven and Italian-link gold chains in rope, box, snake, figaro, and Singapore profiles.',
    subcategories: [
      'Rope Chain',
      'Box Chain',
      'Snake Chain',
      'Figaro Chain',
      'Fancy Chain',
      'Singapore Chain',
      'Hollow Chain',
      'Traditional Chain',
    ],
  },
  {
    name: 'Bangles',
    slug: 'bangles',
    id_prefix: 'BNG',
    count: 5,
    display_order: 3,
    description: 'Daily wear plain kadas, nakshi bridal bangles, floral carvings, and antique patla sets.',
    subcategories: [
      'Plain Gold Bangle',
      'Antique Bangle',
      'Kada',
      'Floral Bangle',
      'Engraved Bangle',
      'Nakshi Bangle',
      'Bridal Bangle',
      'Designer Bangle',
    ],
  },
  {
    name: 'Bracelets',
    slug: 'bracelets',
    id_prefix: 'BRC',
    count: 5,
    display_order: 4,
    description: 'Link bracelets, tennis silhouettes, sleek cuffs, and artisanal charm gold bracelets.',
    subcategories: [
      'Tennis Bracelet',
      'Kada Bracelet',
      'Charm Bracelet',
      'Link Bracelet',
      'Cuff Bracelet',
      'Pearl Gold Bracelet',
      'Mens Heavy Bracelet',
      'Filigree Bracelet',
    ],
  },
  {
    name: 'Earrings',
    slug: 'earrings',
    id_prefix: 'ERG',
    count: 5,
    display_order: 5,
    description: 'Sculpted jhumkas, chandbalis, temple drops, floral studs, and bridal ear cuffs.',
    subcategories: [
      'Jhumka',
      'Studs',
      'Chandbali',
      'Hoop Earrings',
      'Drop Earrings',
      'Temple Earrings',
      'Floral Earrings',
      'Bridal Earrings',
    ],
  },
  {
    name: 'Rings',
    slug: 'rings',
    id_prefix: 'RNG',
    count: 5,
    display_order: 6,
    description: 'Solitaire mounts, men’s signets, antique nakshi bands, and adjustable cocktail rings.',
    subcategories: [
      'Solitaire Ring',
      'Antique Ring',
      'Floral Ring',
      "Men's Ring",
      'Wedding Ring',
      'Adjustable Ring',
      'Temple Ring',
      'Designer Ring',
    ],
  },
  {
    name: 'Pendants',
    slug: 'pendants',
    id_prefix: 'PND',
    count: 5,
    display_order: 7,
    description: 'Spiritual medallions, solitaire lockets, filigree drops, and heirloom Lakshmi pendants.',
    subcategories: [
      'Lakshmi Pendant',
      'Floral Pendant',
      'Solitaire Pendant',
      'Heart Pendant',
      'Spiritual Pendant',
      'Peacock Pendant',
      'Filigree Pendant',
    ],
  },
  {
    name: 'Mangalsutra',
    slug: 'mangalsutra',
    id_prefix: 'MGS',
    count: 5,
    display_order: 8,
    description: 'Sacred black-bead mangalsutras spanning classic Maharashtrian vatis and modern bars.',
    subcategories: [
      'Vati Mangalsutra',
      'Diamond-Look Mangalsutra',
      'Short Daily Mangalsutra',
      'Double-Chain Mangalsutra',
      'Temple Mangalsutra',
      'Floral Mangalsutra',
      'Antique Mangalsutra',
    ],
  },
  {
    name: 'Anklets',
    slug: 'anklets',
    id_prefix: 'ANK',
    count: 5,
    display_order: 9,
    description: 'Delicate chain payals, ghungroo-belled festive anklets, and temple-inspired ankle cuffs.',
    subcategories: [
      'Ghungroo Anklet',
      'Chain Anklet',
      'Bridal Payal',
      'Minimalist Anklet',
      'Temple Anklet',
      'Floral Anklet',
    ],
  },
  {
    name: 'Waist Belts / Vaddanam',
    slug: 'waist-belts-vaddanam',
    id_prefix: 'WBL',
    count: 5,
    display_order: 10,
    description: 'Grand South Indian oddiyanams, Lakshmi vaddanams, and bridal nakshi waist belts.',
    subcategories: [
      'Temple Vaddanam',
      'Lakshmi Kamarbandh',
      'Antique Oddiyanam',
      'Floral Waist Belt',
      'Bridal Nakshi Vaddanam',
    ],
  },
  {
    name: 'Nose Jewellery',
    slug: 'nose-jewellery',
    id_prefix: 'NSJ',
    count: 5,
    display_order: 11,
    description: 'Bridal Maharashtrian naths, floral screw nose pins, and diamond-cut minimalist studs.',
    subcategories: [
      'Bridal Nath',
      'Floral Nose Stud',
      'Screw Nose Pin',
      'Maharashtrian Nath',
      'Diamond-Cut Nose Pin',
    ],
  },
  {
    name: 'Jewellery Sets',
    slug: 'jewellery-sets',
    id_prefix: 'JWS',
    count: 5,
    display_order: 12,
    description: 'Coordinated necklace-and-earring bridal suites, temple chokers, and reception ensembles.',
    subcategories: [
      'Bridal Haram Set',
      'Temple Choker Set',
      'Antique Necklace Set',
      'Reception Festive Set',
      'Lightweight Suite Set',
    ],
  },
];

const DESIGN_ADJECTIVES = [
  'Royal',
  'Heritage',
  'Arundhati',
  'Mayuri',
  'Kundan',
  'Padmavati',
  'Ashtalakshmi',
  'Surya',
  'Chandrika',
  'Nandini',
  'Meenakshi',
  'Kaveri',
  'Swarna',
  'Divya',
  'Rajwadi',
  'Deccan',
  'Nizam',
  'Lotus',
  'Zaveri',
  'Parampara',
  'Utsav',
  'Shubham',
  'Kalyani',
  'Ananya',
  'Maharani',
  'Tanjore',
  'Vedic',
  'Nakshatra',
  'Aishwarya',
  'Tarang',
  'Suvarna',
  'Padmini',
  'Kesar',
  'Vasant',
  'Madhuri',
  'Tejas',
  'Roshni',
  'Alankar',
  'Sringaar',
  'Navratna',
];

const FINISH_NOTES = [
  'hallmarked BIS 916 matte antique finish',
  'high-polish mirror-cut detailing',
  'hand-chased temple repousse work',
  'micro-granulated rava bead border',
  'fine filigree lattice craftsmanship',
  'hand-engraved floral scroll motif',
  'dual-tone rhodium accent detailing',
  'heirloom Kemp and ruby cabochon accents',
  'precision diamond-cut facet shimmer',
  'traditional South Indian nakshi embossing',
];

/**
 * Generates deterministic, varied per-design pricing & metadata for 60 curated catalogue designs.
 * No two designs in a category share identical boilerplate pricing across the board.
 */
function buildSeedDesigns() {
  const designs = [];

  for (let catIdx = 0; catIdx < CATEGORIES.length; catIdx++) {
    const cat = CATEGORIES[catIdx];

    for (let i = 1; i <= cat.count; i++) {
      const seq = String(i).padStart(3, '0');
      const code = `${cat.id_prefix}${seq}`;
      const subcat = cat.subcategories[(i - 1) % cat.subcategories.length];
      const adj = DESIGN_ADJECTIVES[(i * 7 + catIdx * 3 - 1) % DESIGN_ADJECTIVES.length];
      const finish = FINISH_NOTES[(i + catIdx * 2) % FINISH_NOTES.length];

      // Individualized purity distribution per design
      let purity = '22K';
      if (i % 9 === 0) purity = '18K';
      else if (i % 11 === 0) purity = '21K';
      else if (cat.id_prefix === 'CHN' && i % 10 === 0) purity = '24K';
      else if (cat.id_prefix === 'RNG' && i % 4 === 0) purity = '18K';

      // Individualized making charge & making charge type (mix of per_gram and fixed)
      const isFixed =
        (cat.id_prefix === 'NSJ' && i % 2 === 0) ||
        (cat.id_prefix === 'PND' && i % 5 === 0) ||
        (cat.id_prefix === 'RNG' && i % 7 === 0) ||
        (cat.id_prefix === 'JWS' && i % 6 === 0);

      let makingChargeType = isFixed ? 'fixed' : 'per_gram';
      let makingCharge;

      if (makingChargeType === 'fixed') {
        if (cat.id_prefix === 'NSJ') {
          makingCharge = 1450 + ((i * 275) % 1800);
        } else if (cat.id_prefix === 'JWS') {
          makingCharge = 14500 + ((i * 1750) % 12000);
        } else {
          makingCharge = 2600 + ((i * 650 + catIdx * 200) % 5200);
        }
      } else {
        const baseByCategory = {
          NCK: 580,
          CHN: 340,
          BNG: 460,
          BRC: 490,
          ERG: 520,
          RNG: 440,
          PND: 480,
          MGS: 510,
          ANK: 360,
          WBL: 640,
          NSJ: 620,
          JWS: 720,
        }[cat.id_prefix];
        const variance = ((i * 37 + catIdx * 19) % 19) * 25; // distinct steps of ₹25
        makingCharge = baseByCategory + variance;
      }

      // Individualized wastage percentage (between 3.25% and 14.5%)
      const baseWastage = {
        NCK: 6.5,
        CHN: 3.5,
        BNG: 5.0,
        BRC: 5.5,
        ERG: 6.0,
        RNG: 4.5,
        PND: 5.5,
        MGS: 6.0,
        ANK: 4.0,
        WBL: 8.5,
        NSJ: 7.0,
        JWS: 8.0,
      }[cat.id_prefix];
      const wastageOffset = (((i * 3 + catIdx) % 11) * 0.45);
      const wastagePercentage = Math.round((baseWastage + wastageOffset) * 100) / 100;

      // Stone & Additional charges varied per design
      const hasStones =
        subcat.includes('Solitaire') ||
        subcat.includes('Bridal') ||
        subcat.includes('Temple') ||
        subcat.includes('Diamond-Look') ||
        subcat.includes('Chandbali') ||
        subcat.includes('Kemp') ||
        i % 3 === 0;

      const stoneCharge = hasStones
        ? 450 + ((i * 380 + catIdx * 150) % 6800)
        : 0;

      const additionalCharge =
        i % 4 === 0 ? 150 + ((i * 95 + catIdx * 40) % 650) : 0;

      const taxPercentage = 3;
      const jewelleryName = `${adj} ${subcat}`;
      const description = `${jewelleryName} (${code}) featuring ${finish} in certified ${purity} gold.`;

      designs.push({
        jewellery_code: code,
        jewellery_name: jewelleryName,
        category: cat.name,
        category_slug: cat.slug,
        subcategory: subcat,
        image_url: `/api/images/designs/${code}.svg`,
        image_source: 'illustrative',
        purity,
        making_charge: makingCharge,
        making_charge_type: makingChargeType,
        wastage_percentage: wastagePercentage,
        tax_percentage: taxPercentage,
        stone_charge: stoneCharge,
        additional_charge: additionalCharge,
        description,
        is_active: 1,
      });
    }
  }

  return designs;
}

module.exports = {
  CATEGORIES,
  buildSeedDesigns,
};
