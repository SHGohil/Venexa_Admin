// Unit-test coverage for the staff app. Same as karma.conf.js, plus a coverage report:
//   npx ng test --watch=false --browsers=ChromeHeadlessCI --code-coverage --karma-config=karma.coverage.conf.js
// `--code-coverage` makes the builder instrument src/ (istanbul); this reporter (already a devDependency) writes the
// figures to coverage/ (index.html, cobertura-coverage.xml, json-summary) and a one-line summary to the console.
const base = require('./karma.conf.js');

module.exports = function (config) {
  base(config);
  config.set({
    plugins: [...config.plugins, require('karma-coverage-istanbul-reporter')],
    reporters: ['progress', 'coverage-istanbul'],
    coverageIstanbulReporter: {
      dir: require('path').join(__dirname, 'coverage'),
      reports: ['html', 'cobertura', 'json-summary', 'text-summary'],
      fixWebpackSourcePaths: true,
    },
  });
};
