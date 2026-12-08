// 只许用 pnpm publish 发：npm publish 不认 publishConfig.exports，会把指向 src/*.ts 的 exports 原样发出去，
// 而包里只有 dist（files 字段），别人装上就是坏的
if (!process.env.npm_config_user_agent?.startsWith("pnpm/")) {
  console.error("vuerre: publish with `pnpm publish`. npm ignores publishConfig.exports and would ship a broken package.");
  process.exit(1);
}
