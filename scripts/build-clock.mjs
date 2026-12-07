import esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["lib/clock-seoul.mjs"],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "ClockSeoul",
  outfile: "assets/clock-seoul.min.js",
  legalComments: "none",
  target: ["es2020"],
});