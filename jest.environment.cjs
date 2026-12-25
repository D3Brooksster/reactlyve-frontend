const { TestEnvironment } = require('jest-environment-jsdom');

module.exports = class RouterEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    // React Router uses these browser APIs during navigation. jsdom lacks them.
    Object.assign(this.global, { TextEncoder, TextDecoder, Request, Response, Headers });
  }
};
