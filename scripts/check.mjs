// Build step: Curio has nothing to compile. This checks the files Amplify will publish.
import { readFileSync, statSync } from 'node:fs';
const html = readFileSync('public/index.html', 'utf8');
const problems = [];
if (!html.includes('<title>Curio</title>')) problems.push('public/index.html has no Curio title');
if (!html.includes("'/api/p?u='")) problems.push('public/index.html does not call the Curio API');
if (statSync('server.mjs').size < 500) problems.push('server.mjs looks empty');
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Curio check passed: index.html ${(html.length / 1024).toFixed(0)} KB`);
