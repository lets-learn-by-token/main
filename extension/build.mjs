// 확장을 dist/ 로 빌드한다. 크롬에서는 dist/ 를 "압축해제된 확장 프로그램"으로 로드한다.
import * as esbuild from "esbuild";
import { cpSync, rmSync } from "node:fs";

const watch = process.argv.includes("--watch");

rmSync("dist", { recursive: true, force: true });
cpSync("static", "dist", { recursive: true });

const options = {
  entryPoints: ["src/background.js", "src/quiz.js", "src/options.js"],
  outdir: "dist",
  bundle: true,
  format: "esm",
  target: "chrome120",
  sourcemap: true,
  minify: true,
  logLevel: "info",
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
