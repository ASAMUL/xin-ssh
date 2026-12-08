// 发布前的构建。workspace 里的应用直接吃 src 下的 .ts（package.json 的 exports），
// 发到 npm 的换成 dist（publishConfig.exports，只有 pnpm publish 认）：别人的打包器大多不编译 node_modules 里的 TS，
// Node 自带的类型擦除也不处理 node_modules 里的文件。
// 先清空 dist：源文件改名或删掉后，旧的产物不会残留在包里
import { cpSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);

rmSync("dist", { recursive: true, force: true });
execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "-p", "tsconfig.build.json"], { stdio: "inherit" });
// CSS 不经过 tsc，原样拷过去
cpSync("src/styles", "dist/styles", { recursive: true });
