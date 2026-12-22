const assert = require('node:assert/strict');
const path = require('node:path');

// Simulate the read-only worksheet geometry used by R7 desktop. No network.
module.exports = async function checkSheet(browser,fixture,arcade) {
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

  const click = id=>plugin.locator('#'+id).click();
  const width = ()=>page.locator('#left-menu').evaluate(el=>el.offsetWidth);
  await click('foldHub');
  assert.equal(await width(),40);
  await click('restore');
  assert.equal(await width(),300);
  await click('float');
  await click('foldHub');
  await click('restore');
  assert.equal(await width(),40);
  await click('float');
  const select = file=>plugin.locator('#file').setInputFiles(file);
  // The actual desktop header replaces the fallback toolbar.
  const title=page.locator('#current-plugin-header');
  await title.evaluate(header=>{
    header.innerHTML='<label>R7 Hub</label><button id="id-plugin-close">×</button>';
  });
  const control=name=>title.getByRole('button',{name,exact:true}).click();
  const close=()=>page.locator('#id-plugin-close').click();
  await select(await fixture('demo'));
  await click('confirm');
  await plugin.locator('.open').click();
  const demo = plugin.frameLocator('iframe');
  await demo.locator('button').click();
  assert.equal(await title.locator('label').textContent(),'demo');
  assert.equal(await plugin.locator('#bar').isVisible(),false);
  await control('В окно');
  await control('Свернуть');
  assert.equal(await width(),40);
  await click('restore');
  await demo.getByText('42').waitFor();
  await control('В панель');
  await close();
  assert.equal(await title.locator('label').textContent(),'R7 Hub');
  assert.equal(await plugin.locator('#shade').isVisible(),false);
  assert.equal(await plugin.locator('#catalog').isVisible(),true);
  assert.equal(await plugin.locator('iframe').count(),0);
  if (arcade) {
    await select(arcade);
    await click('confirm');
    await plugin.locator('[data-id=r7-arcade] .open').click();
    await demo.locator('[data-tab=game]').click();
    await demo.locator('#play').click();
    const sheet=page.locator('[data-r7-arcade]');
    await sheet.waitFor();
    await demo.locator('#fold').click();
    assert.equal(await width(),40);
    await sheet.waitFor();
    await demo.locator('#fold').click();
    await control('Свернуть');
    assert.equal(await width(),40);
    await sheet.waitFor({state:'hidden'});
    await click('restore');
    await sheet.waitFor();
    assert.equal(await width(),300);
    await demo.locator('#float').click();
    await control('Свернуть');
    await click('restore');
    await demo.locator('#float[aria-pressed=true]').waitFor();
    await close();
    await plugin.locator('#catalog').waitFor();
    assert.equal(await width(),300);
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('OK: minimize and restore catalog, window, plugin, sheet and session');
};
