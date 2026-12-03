// Plain neutral tile shown while a design has no photograph (no generated artwork).
function escapeXml(s) {
  return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function placeholderSvg(product) {
  const code = escapeXml(product.jewellery_code);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="No photo for ${code}">
<rect width="400" height="400" fill="#f4f1ec"/>
<text x="200" y="195" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#8a8378">Photo not added yet</text>
<text x="200" y="225" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#aaa397">${code}</text>
</svg>`;
}

module.exports = { placeholderSvg };
