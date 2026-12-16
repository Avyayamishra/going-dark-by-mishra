import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'src/cases/__tests__/**/*.test.ts'],
    environment: 'node',
  },
});
