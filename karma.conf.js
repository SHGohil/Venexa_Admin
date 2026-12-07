// Karma configuration for `ng test` (the @angular/build:karma builder finds every src/**/*.spec.ts itself).
// `ng test --watch=false --browsers=ChromeHeadlessCI` is the one-shot run used by CI (G-12 / R-35).
module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
    ],
    client: {
      clearContext: false // leave Jasmine Spec Runner output visible in browser
    },
    reporters: ['progress', 'kjhtml'],
    port: 9876,
    colors: true,
    logLevel: config.LOG_INFO,
    autoWatch: true,
    browsers: ['Chrome'],
    customLaunchers: {
      // CI containers run as root without a sandbox
      ChromeHeadlessCI: { base: 'ChromeHeadless', flags: ['--no-sandbox'] },
    },
    singleRun: false,
    restartOnFileChange: true
  });
};
