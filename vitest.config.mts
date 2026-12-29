import { createRequire } from 'module';
import { dirname, join } from 'path';
import { defineConfig, type Plugin } from 'vitest/config';

const _require = createRequire(import.meta.url);

// textlint-rule-terminology's exports map only exposes ./out/index.js, so
// vite:resolve fails before user plugins get a chance to intercept. enforce:
// 'pre' puts this plugin ahead of vite:resolve so the deep-import error never
// fires. The id may arrive with or without the ?raw query, so strip it first.
const terminologyTermsPlugin: Plugin = {
  name: 'terminology-terms',
  enforce: 'pre',
  resolveId(id) {
    const [base, query] = id.split('?') as [string, string | undefined];
    if (base === 'textlint-rule-terminology/terms.jsonc') {
      const resolved = join(
        dirname(_require.resolve('textlint-rule-terminology')),
        '..',
        'terms.jsonc',
      );
      return query !== undefined ? `${resolved}?${query}` : resolved;
    }
  },
};

export default defineConfig({
  plugins: [terminologyTermsPlugin],
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/fixtures/**',
      'src/__tests__/distribution/**',
    ],
    setupFiles: ['src/__tests__/setup.ts'],
    testTimeout: 30000,
    alias: {
      '^marked$': 'marked/lib/marked.umd.js',
    },
  },
});
