const { default: JSDOMEnvironment } = require('@jest/environment-jsdom-abstract');
const jsdom = require('jsdom');

// Supply jsdom directly so its HTML parser can be patched independently of Jest.
module.exports = class RouterEnvironment extends JSDOMEnvironment {
  constructor(config, context) {
    super(config, context, jsdom);
  }

  async setup() {
    await super.setup();
    // React Router uses these browser APIs during navigation. jsdom lacks them.
    Object.assign(this.global, { TextEncoder, TextDecoder, Request, Response, Headers });
  }
};
