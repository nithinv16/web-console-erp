const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testMatch: [
    '**/__tests__/**/*.test.ts',
    '**/__tests__/**/*.test.tsx',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '/.next/',
    '<rootDir>/mobile-app/',
    '<rootDir>/python-ml-service/',
    // Live AWS integration suite: needs real credentials and network (blocked in
    // jest.setup.js), and runs the worker out of memory without them. Opt in with
    // RUN_AWS_INTEGRATION=1 ALLOW_TEST_NETWORK=1.
    ...(process.env.RUN_AWS_INTEGRATION === '1'
      ? []
      : ['<rootDir>/lib/services/aws/__tests__/aws-integration.test.ts']),
  ],
  collectCoverageFrom: [
    'lib/services/**/*.ts',
    'lib/utils/**/*.ts',
    '!lib/services/**/*.d.ts',
    '!lib/utils/**/*.d.ts',
    '!lib/services/__tests__/**',
    '!lib/utils/__tests__/**',
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
  testEnvironmentOptions: {
    customExportConditions: [''],
  },
}

// pdfkit >= 0.17 and its font stack (fontkit 3, ...) ship ES modules only: compile them
// for the PDF tests instead of skipping node_modules.
const ESM_PACKAGES = ['pdfkit', 'fontkit', 'restructure', 'unicode-properties', 'unicode-trie', 'brotli', 'dfa',
  '@swc/helpers', 'linebreak', 'png-js', '@noble/hashes', '@noble/ciphers', 'fflate']
// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = async () => {
  const config = await createJestConfig(customJestConfig)()
  config.transformIgnorePatterns = [
    `/node_modules/(?!(${ESM_PACKAGES.join('|')})/)`,
    ...(config.transformIgnorePatterns || []).filter((x) => !x.startsWith('/node_modules/')),
  ]
  return config
}
