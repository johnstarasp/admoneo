// Config plugin entry. The plugin is plain TypeScript (plugin/src/index.ts); Expo's own
// config loader (@expo/require-utils, used by @expo/config to load plugins) transpiles it,
// so there is no separate build step or committed build output.
const path = require('path');
const { loadModuleSync } = require('@expo/require-utils');

module.exports = loadModuleSync(path.join(__dirname, 'plugin', 'src', 'index.ts')).default;
