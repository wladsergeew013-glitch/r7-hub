const assert = require('node:assert/strict');
const path = require('node:path');
const { cartridge, vga } = require('./samples');

// Simulate the read-only worksheet geometry used by R7 desktop. No network.
module.exports = async function checkSheet(browser) {
  const page = await browser.newPage({viewport:{width:1250,height:780}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://sheet.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:`
      <div id="editor_sdk" style="position:relative;margin-left:270px">
        <canvas id="ws-canvas" width="880" height="600"></canvas>
      </div>
      <iframe style="position:absolute;inset:0" width="259" height="600" src="/arcade/index.html"></iframe>
      <script>
        const cell = {col:1,row:1};
        const state = {id:7,zoom:1,scroll:0};
        const view = {model:{getSelection:()=>({activeCell:cell})},cellsLeft:30,cellsTop:20,
          getCellCoord:(c,r)=>({_x:30+c*70,_y:20+r*20-state.scroll})};
        window.Asc = {editor:{wb:{getWorksheet:()=>view},asc_getZoom:()=>state.zoom,
          asc_getActiveWorksheetId:()=>state.id}};
      </script>`});
    if (url.pathname === '/v1/plugins.js') return route.fulfill({
      contentType:'text/javascript',body:'window.Asc={plugin:{info:{editorType:"cell"}}};'
    });
    if (!/^\/arcade\/[\w@.-]+$/.test(url.pathname)) return route.abort();
    return route.fulfill({path:path.join('dist',url.pathname)});
  });
  await page.goto('https://sheet.test/');
  const plugin = page.frameLocator('iframe');
  const panel = plugin.locator('#dock');
  const output = page.locator('[data-r7-arcade]');
  const tab = name=>plugin.locator('[data-tab='+name+']').click();
  const attach = (name,buffer)=>plugin.locator('#files').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
  const screenWidth = w=>page.waitForFunction(value=>document.querySelector('[data-r7-arcade]')?.style.width===value+'px',w);
  await tab('game');
  await plugin.locator('#play').click();
  await panel.waitFor();
  assert.equal(await plugin.locator('#address').textContent(),'B2');
  assert.deepEqual(await output.evaluate(el=>[el.style.left,el.style.top]),['100px','40px']);
  await plugin.locator('[data-width="480"]').click();
  await screenWidth(480);
  await page.evaluate(()=>{state.zoom=1.5;state.scroll=30});
  await screenWidth(720);
  assert.equal(await output.evaluate(el=>el.style.clipPath.startsWith('inset(10px')),true);
  await page.evaluate(()=>state.id=8);
  await output.waitFor({state:'hidden'});
  await page.evaluate(()=>{state.id=7;state.zoom=1;state.scroll=0});
  await output.waitFor();
  await page.mouse.click(313,160);
  assert.equal(await plugin.locator('#end').textContent(),'Продолжить');
  await page.evaluate(()=>{cell.col=2;cell.row=4});
  await plugin.locator('#move').click();
  assert.equal(await plugin.locator('#address').textContent(),'C5');
  await output.click();
  assert.equal(await plugin.locator('#end').textContent(),'Пауза');
  await plugin.locator('#panel').click();
  assert.equal(await output.count(),0);
  await plugin.locator('#showOnSheet').click();
  await output.waitFor();
  await tab('nes');
  assert.equal(await output.count(),0);
  await attach('COLOR.nes',cartridge());
  await output.waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-r7-arcade]').getContext('2d').getImageData(80,80,1,1).data[0]>100);
  await plugin.locator('#end').click();
  assert.equal(await output.count(),0);
  await tab('dos');
  await attach('TEST.COM',vga());
  await output.waitFor();
  const waitColor = channel=>page.waitForFunction(n=>{
    const c=document.querySelector('[data-r7-arcade]');
    const pixel=c.getContext('2d').getImageData(80,80,1,1).data;
    return pixel[n]>100 && pixel[1-n]<80;
  },channel);
  await waitColor(0);
  await output.click();
  await page.keyboard.press('Enter',{delay:120});
  await waitColor(1);
  await page.locator('iframe').evaluate(el=>el.remove());
  await output.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('OK: live sheet, zoom, scrolling, move, focus, pause, NES, DOS, cleanup');
};
