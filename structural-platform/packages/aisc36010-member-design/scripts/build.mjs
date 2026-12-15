/**
 * Fully bundled runtime delivery. This build uses the checked-in standards
 * modules and the SAME Section Properties bridge as the main web app.
 * Only dist/ is needed by future SAP2000-API clients.
 */
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'../../..');
const frontend=join(root,'frontend/vue');
const require=createRequire(join(frontend,'package.json'));
const esbuild=require('esbuild');
const out=resolve(here,'../dist');
mkdirSync(out,{recursive:true});
await esbuild.build({
 entryPoints:[resolve(here,'../src/index.mjs')],
 outfile:join(out,'index.mjs'),bundle:true,
 platform:'neutral',format:'esm',target:'es2022',
 nodePaths:[join(frontend,'node_modules')],
 legalComments:'none',logLevel:'warning',
});
const sourcePaths=[
 'standards/aisc360-10-verified-hi.mjs',
 'standards/aisc360-10-ih-flexure.mjs',
 'standards/aisc360-10-ih-tension.mjs',
 'standards/aisc360-10-ih-shear.mjs',
 'standards/aisc360-10-ih-shear-formulas.mjs',
 'standards/aisc360-10-ih-compliance.mjs',
 'standards/aisc360-10-ih-report.mjs',
 'standards/aisc360-10-ih-source.mjs',
 'standards/aisc360-10-resistance.ts',
 'standards/aisc360-10-strength-factors.json',
 'section-properties/index.ts',
 'frontend/vue/src/steel-design/hi-section-properties.ts',
 'packages/aisc36010-member-design/src/index.mjs',
 'packages/aisc36010-member-design/src/materials.mjs',
 'packages/aisc36010-member-design/data/materials.reference.aisc36010.json',
];
const sha256=x=>createHash('sha256').update(x).digest('hex');
const inputs=Object.fromEntries(sourcePaths.map(path=>[path,sha256(readFileSync(join(root,path)))]));
const bundle=readFileSync(join(out,'index.mjs'));
const manifest={name:'@geekcalculus/aisc36010-member-design',edition:'ANSI/AISC 360-10',version:'0.1.0-rc.0',
 release_status:'NOT_CERTIFIED_FOR_CONSTRUCTION',bundle_sha256:sha256(bundle),sources_sha256:inputs,
 runtime:'standalone ESM, bundled source, no HTML/DOM, no Laravel or SAP COM'};
writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
process.stdout.write('AISC 360-10 member-design package built: '+join(out,'index.mjs')+'\n');
