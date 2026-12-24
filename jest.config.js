// @ts-check
/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts'],
  collectCoverageFrom: ['nodes/**/*.ts'],
  // json-summary is not on by default; CI reads it to put the numbers in
  // the run summary, so a claim about coverage can be checked against a run.
  coverageReporters: ['text', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: {
      branches: 30,
      functions: 30,
      lines: 30,
      statements: 30
    }
  },
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: 'tsconfig.json',
    }],
    '^.+\\.js$': './scripts/jest-esm-transform.js',
  },
  // Packages under linkedom that ship ES modules only.
  transformIgnorePatterns: [
    '/node_modules/(?!(boolbase|css-select|css-what|cssomnom|dom-serializer|domelementtype|domhandler|domutils|entities|nth-check)/)',
  ],
  setupFilesAfterEnv: ['./nodes/DuckDuckGo/__tests__/jest.setup.ts']
};