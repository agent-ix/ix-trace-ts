// jest-circus publishes `./runner` without type declarations. From 30 it is a
// CommonJS module whose `default` export is the runner; before that, the runner
// itself. Imported from an ES module, the default import is the whole module.
declare module "jest-circus/runner" {
  type Runner = (
    ...args: unknown[]
  ) => Promise<import("./jest-channel").FileResult>;
  const module: Runner | { default: Runner };
  export default module;
}

declare module "jest-circus/package.json" {
  const manifest: { version: string };
  export default manifest;
}
