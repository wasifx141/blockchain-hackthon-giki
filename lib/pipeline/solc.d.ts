/**
 * Minimal typings for the `solc` package used by the compile pipeline.
 */
declare module "solc" {
  export type SolcImportResult =
    | { contents: string }
    | { error: string };

  export type SolcCompileCallback = {
    import?: (path: string) => SolcImportResult;
  };

  export type SolcModule = {
    version: () => string;
    compile: (
      input: string,
      callback?: SolcCompileCallback,
    ) => string;
  };

  const solc: SolcModule;
  export default solc;
}
