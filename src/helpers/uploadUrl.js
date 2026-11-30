// URL absoluta con el host de producción (APP_URL), nunca el del request. Sin APP_URL cae a ruta relativa.
async function uploadedFileUrl(filename) {
  const rel = `/uploads/${filename}`;
  const impl = require('./notifications.impl');
  const base = await impl.getAppBaseUrl();
  return impl.toAbsoluteAssetUrl(rel, base) || rel;
}

module.exports = { uploadedFileUrl };
