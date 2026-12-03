const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['src/theme/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#([0-9a-fA-F]{3,8})$/]',
          message: 'Use theme tokens',
        },
        {
          selector: 'Literal[value=/^rgba?\\(/]',
          message: 'Use theme tokens',
        },
        {
          selector: "Property[key.name='fontFamily']",
          message: 'Use typography tokens',
        },
      ],
    },
  },
]);
