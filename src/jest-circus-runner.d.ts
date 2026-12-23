// jest-circus publishes `./runner` without type declarations. It is a CommonJS
// module whose `default` export is the runner; imported from an ES module, the
// default import is the whole module.
declare module "jest-circus/runner" {
  const module: {
    default: (
      ...args: unknown[]
    ) => Promise<import("./jest-channel").FileResult>;
  };
  export default module;
}
