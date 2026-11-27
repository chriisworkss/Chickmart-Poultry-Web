import tseslint from 'typescript-eslint';
export default [
  {
    ignores: [
      'dist/**',
      'legacy/**',
      '.cf/**',
      '.cloudflare/**',
      '.runtime/**',
      'playwright-report/**',
    ],
  },
  ...tseslint.configs.recommended,
];
