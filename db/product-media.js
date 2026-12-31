const { query, withTx } = require('./pool');
const { assertUuid, err, clean } = require('./merchant-data');

function imageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
async function addProductMedia(wsId, productId, body = {}) {
  assertUuid(productId);
  const encoded = String(body.base64 || '');
  const bytes = Buffer.from(encoded, 'base64');
  const mime = imageType(bytes);
  if (!mime || bytes.length > 2 * 1024 * 1024) throw err(400, 'invalid image or size');
  return withTx(async client => {
    const product = await client.query('SELECT id FROM products WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [wsId, productId]);
    if (!product.rowCount) throw err(404, 'product not found');
    const media = await client.query('INSERT INTO product_media(workspace_id,product_id,mime,content_base64) VALUES ($1,$2,$3,$4) RETURNING id',
      [wsId, productId, mime, bytes.toString('base64')]);
    const url = '/media/products/' + media.rows[0].id;
    const image = await client.query(`INSERT INTO product_images(workspace_id,product_id,url,alt,sort)
      SELECT $1,$2,$3,$4,COALESCE(MAX(sort),-1)+1 FROM product_images WHERE workspace_id=$1 AND product_id=$2 RETURNING *`,
      [wsId, productId, url, clean(body.alt, 160)]);
    return image.rows[0];
  });
}
async function getProductMedia(id) {
  const r = await query('SELECT mime,content_base64 FROM product_media WHERE id=$1', [id]);
  return r.rows[0] || null;
}
module.exports = { addProductMedia, getProductMedia };
