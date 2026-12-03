const DATASET_COLUMNS = [
  'jewellery_code',
  'jewellery_name',
  'category',
  'subcategory',
  'purity',
  'making_charge',
  'making_charge_type',
  'wastage_percentage',
  'tax_percentage',
  'stone_charge',
  'additional_charge',
  'description',
  'image_url',
  'image_source',
  'is_active',
];

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function productsToCsv(products) {
  const header = DATASET_COLUMNS.join(',');
  const lines = products.map((p) =>
    DATASET_COLUMNS.map((col) => {
      if (col === 'is_active') return p.is_active ? 'true' : 'false';
      return escapeCsvCell(p[col] ?? '');
    }).join(',')
  );
  // Prepend UTF-8 BOM for seamless Excel opening
  return '\uFEFF' + [header, ...lines].join('\r\n');
}

function escapeXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) workbook.
 */
function productsToExcelXml(products) {
  const numericCols = new Set([
    'making_charge',
    'wastage_percentage',
    'tax_percentage',
    'stone_charge',
    'additional_charge',
  ]);

  const headerCells = DATASET_COLUMNS.map(
    (col) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(col)}</Data></Cell>`
  ).join('');

  const rowsXml = products
    .map((p) => {
      const cells = DATASET_COLUMNS.map((col) => {
        const raw = col === 'is_active' ? (p.is_active ? 'true' : 'false') : p[col] ?? '';
        if (numericCols.has(col) && Number.isFinite(Number(raw))) {
          return `<Cell><Data ss:Type="Number">${Number(raw)}</Data></Cell>`;
        }
        return `<Cell><Data ss:Type="String">${escapeXml(raw)}</Data></Cell>`;
      }).join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#231B12"/>
   <Interior ss:Color="#F6EBD4" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Jewellery_Master_Dataset">
  <Table>
   <Row>${headerCells}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;
}

/**
 * Parses RFC-4180 CSV (or TSV) text into an array of row objects keyed by header names.
 */
function parseCsvText(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentVal += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentVal += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentVal);
      currentVal = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentVal);
      rows.push(currentRow);
      currentRow = [];
      currentVal = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentVal);
      rows.push(currentRow);
      currentRow = [];
      currentVal = '';
    } else {
      currentVal += ch;
    }
  }

  if (currentVal.length > 0 || currentRow.length > 0) {
    currentRow.push(currentVal);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (nonEmptyRows.length < 2) return [];

  const headers = nonEmptyRows[0].map((h) => String(h).trim().toLowerCase());
  return nonEmptyRows.slice(1).map((cells) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cells[idx] !== undefined ? String(cells[idx]).trim() : '';
    });
    return obj;
  });
}

/**
 * Parses SpreadsheetML XML (.xls) exported by Excel / this app into row objects.
 */
function parseExcelXml(xmlText) {
  const rowMatches = [...String(xmlText || '').matchAll(/<Row[^>]*>([\s\S]*?)<\/Row>/gi)];
  if (rowMatches.length < 2) return [];

  const extractCells = (rowInner) => {
    const cells = [];
    const cellMatches = [...rowInner.matchAll(/<Cell[^>]*>[\s\S]*?<Data[^>]*>([\s\S]*?)<\/Data>[\s\S]*?<\/Cell>/gi)];
    for (const m of cellMatches) {
      const val = m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"');
      cells.push(val.trim());
    }
    return cells;
  };

  const headers = extractCells(rowMatches[0][1]).map((h) => h.toLowerCase());
  const records = [];
  for (let i = 1; i < rowMatches.length; i++) {
    const vals = extractCells(rowMatches[i][1]);
    if (vals.length === 0) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] !== undefined ? vals[idx] : '';
    });
    records.push(obj);
  }
  return records;
}

function parseDatasetImportContent(content) {
  const trimmed = String(content || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('<?xml') || trimmed.includes('<Workbook')) {
    return parseExcelXml(trimmed);
  }
  return parseCsvText(trimmed);
}

module.exports = {
  DATASET_COLUMNS,
  productsToCsv,
  productsToExcelXml,
  parseCsvText,
  parseExcelXml,
  parseDatasetImportContent,
};
