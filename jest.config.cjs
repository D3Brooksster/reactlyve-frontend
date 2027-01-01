module.exports = {
  preset: 'ts-jest',
  // Server tests under scripts/ use node:test via npm run test:routing.
  roots: ['<rootDir>/src'],
  testEnvironment: '<rootDir>/jest.environment.cjs',
  // Allow for cold jsdom startup and first-render work on slower CI runners.
  testTimeout: 20_000,
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', {
      tsconfig: 'tsconfig.app.json', // Point to the config with actual compiler options
      babelConfig: false, // Do not use babel if ts-jest is handling transpilation
    }],
    '^.+\\.(js|jsx)$': ['babel-jest', {
      presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
    }],
  },
  // uuid 14 ships ES modules. Keep the other installed packages untransformed.
  transformIgnorePatterns: ['node_modules/(?!uuid/)'],
  setupFilesAfterEnv: ['@testing-library/jest-dom'],
  moduleNameMapper: {
    // Mock CSS imports (if you import CSS files directly in your components)
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    // Mock image imports
    '\\.(jpg|jpeg|png|gif|webp|svg)$': '<rootDir>/__mocks__/fileMock.js',
  },
  // Automatically clear mock calls, instances and results before every test
  clearMocks: true,
};
