import next from '@next/eslint-plugin-next';
import tseslint from 'typescript-eslint';

const serverPackages = [
  '@flowforge/database',
  '@flowforge/queue',
  '@flowforge/integrations',
  '@flowforge/engine',
];
function restrict(files, packages) {
  return {
    files,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                ...packages,
                ...packages.map((name) => name + '/**'),
                '**/apps/**',
                '**/packages/**',
              ],
              message:
                'Use a permitted workspace package through its public exports.',
            },
          ],
        },
      ],
    },
  };
}
export default [
  {
    ignores: [
      '**/.next/**',
      '**/dist/**',
      '**/next-env.d.ts',
      '.tools/**',
      'packages/database/src/generated/**',
      '**/coverage/**',
    ],
  },
  ...tseslint.configs.recommended,
  {
    ...next.configs['core-web-vitals'],
    files: ['apps/web/**/*.{ts,tsx}'],
    settings: { next: { rootDir: 'apps/web/' } },
  },
  restrict(['apps/web/**/*.{ts,tsx}'], serverPackages),
  restrict(
    ['packages/engine/**/*.ts'],
    [...serverPackages, 'react', 'express', 'next', 'bullmq'],
  ),
  {
    files: ['**/*.{ts,tsx,mjs}'],
    rules: { 'no-eval': 'error', 'no-new-func': 'error' },
  },
];
