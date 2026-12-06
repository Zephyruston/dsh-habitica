import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const uncoveredLocationsReporter = fileURLToPath(
  new URL('./scripts/coverage-uncovered-locations.cjs', import.meta.url),
)

export default defineConfig({
  test: {
    reporters: ['dot'],
    projects: [
      {
        test: {
          name: 'host',
          include: ['tests/host/**/*.spec.ts', 'tests/shared/**/*.spec.ts', 'tests/compat/**/*.spec.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'client',
          include: ['tests/client/**/*.spec.ts'],
          environment: 'jsdom',
          pool: 'vmThreads',
          setupFiles: ['tests/client/setup.ts'],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      reporter: ['text', uncoveredLocationsReporter],
      thresholds: {
        perFile: true,
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
      skipFull: true,
    },
  },
})
