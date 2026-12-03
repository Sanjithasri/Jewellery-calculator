const VALID_PURITIES = ['18K', '21K', '22K', '24K'];
const VALID_MAKING_TYPES = ['per_gram', 'fixed'];

function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Computes the complete jewellery cost breakdown according to standard formulas.
 */
function calculateJewelleryCost({
  goldRate,
  goldWeight,
  makingCharge,
  makingChargeType,
  wastagePercentage,
  taxPercentage,
  stoneCharge = 0,
  additionalCharge = 0,
}) {
  const rate = Number(goldRate);
  const weight = Number(goldWeight);
  const making = Number(makingCharge);
  const wastagePct = Number(wastagePercentage);
  const taxPct = Number(taxPercentage);
  const stone = Number(stoneCharge || 0);
  const additional = Number(additionalCharge || 0);

  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Gold rate must be a non-negative number.');
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new Error('Gold weight must be greater than zero.');
  }
  if (!Number.isFinite(making) || making < 0) {
    throw new Error('Making charge must be a non-negative number.');
  }
  if (!VALID_MAKING_TYPES.includes(makingChargeType)) {
    throw new Error('Making charge type must be either "per_gram" or "fixed".');
  }
  if (!Number.isFinite(wastagePct) || wastagePct < 0 || wastagePct > 100) {
    throw new Error('Wastage percentage must be between 0 and 100.');
  }
  if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100) {
    throw new Error('Tax percentage must be between 0 and 100.');
  }
  if (!Number.isFinite(stone) || stone < 0) {
    throw new Error('Stone charge must be a non-negative number.');
  }
  if (!Number.isFinite(additional) || additional < 0) {
    throw new Error('Additional charges must be a non-negative number.');
  }

  const goldAmount = roundCurrency(rate * weight);
  const makingChargeAmount = roundCurrency(
    makingChargeType === 'fixed' ? making : making * weight
  );
  const wastageAmount = roundCurrency((goldAmount * wastagePct) / 100);
  const subtotal = roundCurrency(
    goldAmount + makingChargeAmount + wastageAmount + stone + additional
  );
  const taxAmount = roundCurrency((subtotal * taxPct) / 100);
  const finalCost = roundCurrency(subtotal + taxAmount);

  return {
    goldAmount,
    makingChargeAmount,
    wastageAmount,
    stoneCharge: roundCurrency(stone),
    additionalCharge: roundCurrency(additional),
    subtotal,
    taxAmount,
    finalCost,
  };
}

/**
 * Validates and normalizes a jewellery product payload for create/update operations.
 */
function validateProductPayload(payload, { requireCode = true } = {}) {
  const errors = [];
  const data = {};

  if (requireCode || payload.jewellery_code !== undefined) {
    const rawCode = String(payload.jewellery_code ?? '').trim().toUpperCase();
    if (!rawCode) {
      errors.push('Jewellery ID is required.');
    } else if (!/^[A-Z0-9_-]{2,32}$/.test(rawCode)) {
      errors.push(
        'Jewellery ID must be 2-32 characters using letters, numbers, hyphens, or underscores.'
      );
    } else {
      data.jewellery_code = rawCode;
    }
  }

  const name = String(payload.jewellery_name ?? '').trim();
  if (!name) {
    errors.push('Jewellery Name is required.');
  } else if (name.length > 120) {
    errors.push('Jewellery Name must be 120 characters or fewer.');
  } else {
    data.jewellery_name = name;
  }

  const category = String(payload.category ?? '').trim();
  if (!category) {
    errors.push('Jewellery Category is required.');
  } else if (category.length > 60) {
    errors.push('Jewellery Category must be 60 characters or fewer.');
  } else {
    data.category = category;
  }

  data.subcategory = String(payload.subcategory ?? '').trim().slice(0, 80);

  if (payload.category_id !== undefined && payload.category_id !== null && payload.category_id !== '') {
    const catId = Number(payload.category_id);
    if (!Number.isInteger(catId) || catId <= 0) {
      errors.push('Category ID must be a valid positive integer.');
    } else {
      data.category_id = catId;
    }
  }

  const rawImageUrl = String(payload.image_url ?? '').trim();
  if (rawImageUrl) {
    data.image_url = rawImageUrl.slice(0, 500);
  }
  if (payload.image_source === 'uploaded' || payload.image_source === 'illustrative') {
    data.image_source = payload.image_source;
  }

  const purity = String(payload.purity ?? '').trim().toUpperCase();
  if (!VALID_PURITIES.includes(purity)) {
    errors.push(`Gold Purity must be one of: ${VALID_PURITIES.join(', ')}.`);
  } else {
    data.purity = purity;
  }

  const makingCharge = Number(payload.making_charge);
  if (!Number.isFinite(makingCharge) || makingCharge < 0) {
    errors.push('Making Charge must be a valid number >= 0.');
  } else {
    data.making_charge = roundCurrency(makingCharge);
  }

  const makingTypeRaw = String(payload.making_charge_type ?? 'per_gram')
    .trim()
    .toLowerCase();
  const makingType =
    makingTypeRaw === 'per gram' ? 'per_gram' : makingTypeRaw;
  if (!VALID_MAKING_TYPES.includes(makingType)) {
    errors.push('Making Charge Type must be "per_gram" or "fixed".');
  } else {
    data.making_charge_type = makingType;
  }

  const wastage = Number(payload.wastage_percentage);
  if (!Number.isFinite(wastage) || wastage < 0 || wastage > 100) {
    errors.push('Wastage Percentage must be between 0 and 100.');
  } else {
    data.wastage_percentage = roundCurrency(wastage);
  }

  const tax =
    payload.tax_percentage === undefined || payload.tax_percentage === ''
      ? 3
      : Number(payload.tax_percentage);
  if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
    errors.push('Tax Percentage must be between 0 and 100.');
  } else {
    data.tax_percentage = roundCurrency(tax);
  }

  const stone =
    payload.stone_charge === undefined ||
    payload.stone_charge === null ||
    payload.stone_charge === ''
      ? 0
      : Number(payload.stone_charge);
  if (!Number.isFinite(stone) || stone < 0) {
    errors.push('Stone Charge must be a valid number >= 0.');
  } else {
    data.stone_charge = roundCurrency(stone);
  }

  const additional =
    payload.additional_charge === undefined ||
    payload.additional_charge === null ||
    payload.additional_charge === ''
      ? 0
      : Number(payload.additional_charge);
  if (!Number.isFinite(additional) || additional < 0) {
    errors.push('Additional Charge must be a valid number >= 0.');
  } else {
    data.additional_charge = roundCurrency(additional);
  }

  data.description = String(payload.description ?? '').trim().slice(0, 500);

  if (payload.is_active === undefined) {
    data.is_active = 1;
  } else if (
    payload.is_active === true ||
    payload.is_active === 1 ||
    payload.is_active === '1' ||
    payload.is_active === 'true'
  ) {
    data.is_active = 1;
  } else if (
    payload.is_active === false ||
    payload.is_active === 0 ||
    payload.is_active === '0' ||
    payload.is_active === 'false'
  ) {
    data.is_active = 0;
  } else {
    errors.push('Product Status (is_active) must be active or inactive.');
  }

  return {
    valid: errors.length === 0,
    errors,
    data,
  };
}

function validateCategoryPayload(payload) {
  const errors = [];
  const name = String(payload.name ?? '').trim();
  const idPrefix = String(payload.id_prefix ?? '').trim().toUpperCase();
  const description = String(payload.description ?? '').trim().slice(0, 300);

  if (!name) errors.push('Category Name is required.');
  else if (name.length > 60) errors.push('Category Name must be 60 characters or fewer.');

  if (!idPrefix) errors.push('Category ID Prefix is required.');
  else if (!/^[A-Z0-9]{2,6}$/.test(idPrefix)) {
    errors.push('Category ID Prefix must be 2-6 uppercase letters or digits (e.g. NCK, BNG).');
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const is_active =
    payload.is_active === false || payload.is_active === 0 || payload.is_active === 'false'
      ? 0
      : 1;

  return {
    valid: errors.length === 0,
    errors,
    data: {
      name,
      slug: slug || idPrefix.toLowerCase(),
      id_prefix: idPrefix,
      description,
      is_active,
    },
  };
}

module.exports = {
  VALID_PURITIES,
  VALID_MAKING_TYPES,
  roundCurrency,
  calculateJewelleryCost,
  validateProductPayload,
  validateCategoryPayload,
};
