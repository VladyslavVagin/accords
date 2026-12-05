const testCode = "\\.(test|spec|bench)\\.tsx?$|^tests/";

/** @type {import("dependency-cruiser").IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      comment: "Circular imports make the code hard to follow and test.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-is-pure",
      comment:
        "domain is plain TypeScript: no other layer, no packages (React, Next.js), no Node or browser modules.",
      severity: "error",
      from: { path: "^src/domain/", pathNot: testCode },
      to: { pathNot: "^src/domain/" },
    },
    {
      name: "shared-only-domain-and-zod",
      comment: "shared may import only domain and zod.",
      severity: "error",
      from: { path: "^src/shared/", pathNot: testCode },
      to: { pathNot: "^(src/shared/|src/domain/|node_modules/zod/)" },
    },
    {
      name: "server-not-client-or-ui",
      comment: "server code never imports browser code or React.",
      severity: "error",
      from: { path: "^src/server/" },
      to: { path: "^(src/client/|src/ui/|node_modules/(react|react-dom)/)" },
    },
    {
      name: "client-and-ui-not-server",
      comment:
        "Browser code never imports server code: the GitHub token must not reach the phone.",
      severity: "error",
      from: { path: "^src/(client|ui)/" },
      to: { path: "^src/server/" },
    },
    {
      name: "client-not-ui",
      comment: "client is below ui: ui uses client, never the other way.",
      severity: "error",
      from: { path: "^src/client/" },
      to: { path: "^src/ui/" },
    },
    {
      name: "no-test-code-in-app",
      comment: "App code never imports test files or anything in tests/.",
      severity: "error",
      from: { pathNot: testCode },
      to: { path: testCode },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
