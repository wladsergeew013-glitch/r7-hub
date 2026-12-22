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
      <style>#left-menu{position:absolute;inset:0 auto 0 0;width:300px}
      #left-panel-plugins{height:600px;width:259px}#current-plugin-header{height:28px}
      #current-plugin-box{height:100%}#current-plugin-frame{box-sizing:border-box;height:100%;padding-top:28px}#current-plugin-header{position:absolute;width:100%}
      iframe{display:block;width:100%;height:100%;border:0}</style>
      <div id="right-menu" style="position:fixed;right:0;width:0;height:100%"></div>
      <div id="left-menu"><div id="left-panel-plugins"><div id="current-plugin-box">
      <div id="current-plugin-header">R7 Hub</div>
      <div id="current-plugin-frame"><iframe src="/hub/index.html"></iframe></div>
      </div></div></div>
      <script>
        window.Common={NotificationCenter:{trigger:()=>{
          document.querySelector('#editor_sdk').style.marginLeft=document.querySelector('#left-menu').offsetWidth+'px';
        }}};
        const cell = {col:1,row:1};
        const state = {id:7,zoom:1,scroll:0};
        const view = {model:{getSelection:()=>({activeCell:cell})},cellsLeft:30,cellsTop:20,
          getCellCoord:(c,r)=>({_x:30+c*70,_y:20+r*20-state.scroll})};
        window.Asc = {editor:{wb:{getWorksheet:()=>view},asc_getZoom:()=>state.zoom,
          asc_getActiveWorksheetId:()=>state.id}};
      </script>`});
    if (url.pathname === '/v1/plugins.js') return route.fulfill({
      contentType:'text/javascript',body:`window.Asc={plugin:{info:{}}};
        addEventListener('load',()=>{
          Asc.plugin.info.editorType="cell";
          Asc.plugin.init();
        });`
    });
    if (!/^\/hub\/[\w@.-]+$/.test(url.pathname)) return route.abort();
    return route.fulfill({path:path.join('dist',url.pathname)});
  });
  await page.goto('https://sheet.test/');
  const plugin = page.frameLocator('iframe');
  const panel = plugin.locator('#dock');
  const output = page.locator('[data-r7-arcade]');
  const tab = name=>plugin.locator('[data-tab='+name+']').click();
  const attach = (name,buffer)=>plugin.locator('#files').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
  const screenWidth = w=>page.waitForFunction(value=>document.querySelector('[data-r7-arcade]')?.style.width===value+'px',w);
  const click = id=>plugin.locator('#'+id).click();
  const menuWidth = ()=>page.locator('#left-menu').evaluate(el=>el.offsetWidth);
  assert.equal(await plugin.locator('[data-tool=glossary]').isDisabled(),true);
  await click('float');
  assert.equal(await menuWidth(),40);
  await page.reload();
  await plugin.locator('#float[aria-pressed=true]').waitFor();
  await click('showOnSheet');
  assert.equal(await menuWidth(),300);
  await plugin.locator('[data-tool=arcade]').click();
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
  await page.mouse.click(330,160);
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
  const dos = page.frames().find(frame=>frame.url().endsWith('/dos.html'));
  await click('home');
  assert.equal(await plugin.locator('[data-tool=bench]').isDisabled(),true);
  await plugin.locator('[data-tool=arcade]').click();
  await click('fold');
  assert.equal(await menuWidth(),40);
  await waitColor(0);
  await click('fold');
  assert.equal(await menuWidth(),300);
  await click('fold');
  await click('float');
  assert.equal(await plugin.locator('#stop').isVisible(),true);
  assert.equal(await output.count(),0);
  assert.equal(await menuWidth(),40);
  const title = page.locator('#current-plugin-header');
  const box = await title.boundingBox();
  await page.mouse.move(box.x+50,box.y+10);
  await page.mouse.down();
  await page.mouse.move(box.x+110,box.y+50);
  await page.mouse.up();
  assert.equal((await title.boundingBox()).x,box.x+60);
  await page.locator('#right-menu').evaluate(el=>el.style.width='180px');
  await page.setViewportSize({width:720,height:500});
  await page.waitForFunction(()=>document.querySelector("#current-plugin-header").getBoundingClientRect().right<=540);
  await page.setViewportSize({width:1250,height:780});
  await click('panel');
  assert.equal(await menuWidth(),300);
  await click('showOnSheet');
  await waitColor(0);
  assert.equal(dos.isDetached(),false);
  await output.click();
  await page.keyboard.press('Enter',{delay:120});
  await waitColor(1);
  await click('fold');
  await waitColor(1);
  await page.locator('iframe').evaluate(el=>el.remove());
  await output.waitFor({state:'detached'});
  assert.equal(await menuWidth(),300);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('OK: Hub, fold, drag, restore, live sheet, zoom, scrolling, move, focus, pause, NES, DOS, cleanup');
};
