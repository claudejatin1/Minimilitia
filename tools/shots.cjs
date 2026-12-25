// node tools/shots.cjs out.jpg "q=high&t=day" "x,y,z,tx,ty,tz" ...   (needs `npx vite --port 5199`)
const { chromium } = require('playwright'); const { execSync } = require('child_process');
(async () => { const [out, qs, ...v] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.on('console', (m) => ['error', 'warning', 'log'].includes(m.type()) && !/GPU stall|\[vite\]/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('PAGEERR', e.message, (e.stack || '').slice(0, 500)));
  await p.goto(`http://localhost:5199/${process.env.PAGE || "bench"}.html?` + qs); await p.waitForFunction('window.ready', null, { timeout: 110000 }); const f = [];
  for (let i = 0; i < v.length; i++) { console.log(await p.evaluate((a) => shot(...a.split(',').map(Number)), v[i])); await p.screenshot({ path: `/tmp/s${i}.jpg`, type: 'jpeg', quality: 88 }); f.push(`/tmp/s${i}.jpg`); }
  await b.close(); execSync(`montage ${f.join(' ')} -tile 2x -geometry 960x540+3+3 ${out}`); })();
