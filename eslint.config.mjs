// @ts-check
import expoConfig from 'eslint-config-expo/flat.js';
import prettier from 'eslint-config-prettier';
import { config, configs } from 'typescript-eslint';

export default config(
  { ignores: ['android/**', 'ios/**', '.expo/**', 'dist/**', 'coverage/**', '.claude/**', 'expo-env.d.ts'] },
  // Spec rule 3: no disabled lint rules — inline eslint-disable comments are ignored.
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' } },
  expoConfig,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [configs.strictTypeChecked, configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  prettier,
);
