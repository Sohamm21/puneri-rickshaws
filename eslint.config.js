import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error'
    }
  },
  { files: ['tests/**/*.js'], languageOptions: { globals: globals.node } },
  { files: ['client/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['server/**/*.js', 'tools/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node }
  },
  {
    files: [
      'tools/film/page/**/*.js',
      'tools/film/repairs/**/*.js',
      'tools/film/people/**/*.js'
    ],
    languageOptions: { globals: globals.browser }
  }
];
