// Expo's default Metro config (monorepo-aware), plus one resolver fix.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstream ?? context.resolveRequest;
  const result = resolve(context, moduleName, platform);
  // tslib's "import" entry (modules/index.js) default-imports its UMD build, which Metro's interop
  // turns into `undefined` ("Cannot destructure '__extends'"). Its pure-ESM build works everywhere.
  // Needed by pdf-lib (memory book PDFs).
  if (
    moduleName === 'tslib' &&
    result.type === 'sourceFile' &&
    result.filePath.endsWith(path.join('tslib', 'modules', 'index.js'))
  ) {
    return { type: 'sourceFile', filePath: path.join(result.filePath, '..', '..', 'tslib.es6.js') };
  }
  return result;
};

module.exports = config;
