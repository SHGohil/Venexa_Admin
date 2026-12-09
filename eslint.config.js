// @ts-check
const eslint = require("@eslint/js");
const tseslint = require("typescript-eslint");
const angular = require("angular-eslint");

/**
 * Replaces the tslint + codelyzer setup that used to live in tslint.json.
 * Both were deprecated, and codelyzer bundled @angular/core@9 as a dependency,
 * which kept a decade-old Angular in the tree and with it a set of XSS
 * advisories that had nothing to do with the app's own Angular version.
 *
 * The rule set is deliberately close to the recommended defaults.
 */
module.exports = tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**"
    ]
  },
  {
    files: ["**/*.ts"],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...angular.configs.tsRecommended
    ],
    processor: angular.processInlineTemplates,
    rules: {
      "@angular-eslint/directive-selector": [
        "error",
        { type: "attribute", prefix: "app", style: "camelCase" }
      ],
      "@angular-eslint/component-selector": [
        "error",
        { type: "element", prefix: "app", style: "kebab-case" }
      ],
      // This codebase predates strict typing conventions; these would otherwise
      // report thousands of pre-existing violations and drown out new ones.
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      // Two migrations still to do, reported as warnings so that lint can gate on errors. Every component is pinned to
      // ChangeDetectionStrategy.Eager (Angular 22 made OnPush the default); moving one to OnPush changes when its screen redraws
      // and needs that screen checked by hand. The NgModule-declared components move to standalone as a separate piece of work.
      "@angular-eslint/prefer-on-push-component-change-detection": "warn",
      "@angular-eslint/prefer-standalone": "warn",
      // SweetAlert2 renders `title` and `html` as HTML. A customer name from the public enquiry form put into a title ran as
      // script in a staff member's browser. Put data in `titleText` or `text`, which are plain text.
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Swal'] > ObjectExpression > Property[key.name=/^(title|html)$/][value.type=/^(Identifier|MemberExpression|CallExpression|ConditionalExpression|BinaryExpression|LogicalExpression)$/]",
          message: "SweetAlert2 renders title and html as HTML: put data in titleText or text instead."
        },
        {
          selector: "CallExpression[callee.object.name='Swal'] > ObjectExpression > Property[key.name=/^(title|html)$/][value.type='TemplateLiteral'][value.expressions.length>0]",
          message: "SweetAlert2 renders title and html as HTML: put data in titleText or text instead."
        }
      ]
    }
  },
  {
    files: ["**/*.html"],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility
    ],
    rules: {
      // `x != null` is the deliberate "neither null nor undefined" check for optional API fields; any other loose comparison is refused.
      "@angular-eslint/template/eqeqeq": ["error", { allowNullOrUndefined: true }]
    }
  }
);
