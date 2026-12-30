import {build} from "esbuild";
import {readFileSync} from "node:fs";

const {dependencies}=JSON.parse(readFileSync("package.json","utf8"));
const alias=Object.fromEntries(["postgres","zod"].map(name=>[name,`npm:${name}@${dependencies[name]}`]));
await build({
  entryPoints:["supabase/functions/game/index.ts"],
  bundle:true,platform:"neutral",target:"es2022",format:"esm",
  alias,external:["npm:*"],outfile:"dist/edge/game/index.js"
});
