'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');

module.exports=async function updates(browser,fixture) {
  const page=await browser.newPage({viewport:{width:259,height:515}});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Chromium in the test runner lacks R7 Desktop's local file transport.
  await page.addInitScript(()=>{
    window.reads=[];
    window.XMLHttpRequest=class {
      open(method,url) {
        const path=new URL('updates/',location.href).href;
        if(method!=='GET'||!url.startsWith(path)) throw Error('Unexpected update URL');
        this.key=url.slice(path.length);
      }
      send() {
        reads.push(this.key);
        const data=sessionStorage.getItem(this.key);
        if(!data) return this.onerror();
        this.status=200;
        this.response=Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer;
        this.onload();
      }
    };
  });
  const click=id=>page.click('#'+id);
  const demo=page.locator('[data-id=demo]');
  const extra=page.locator('[data-id=extra]');
  async function ready() {
    await page.waitForFunction(()=>!!state && !pending);
  }
  async function reload() {
    await page.reload();
    await ready();
  }
  async function install(id) {
    await page.setInputFiles('#file',await fixture(id));
    await click('confirm');
    await ready();
  }
  async function stage(id,pkg) {
    await page.evaluate(([key,bytes])=>sessionStorage.setItem(key,bytes),[id+'.plugin',pkg.buffer.toString('base64')]);
  }
  const version=()=>demo.locator('small').textContent();
  const act=(card,name)=>card.getByRole('button',{name,exact:true}).click();
  await page.goto(pathToFileURL('dist/hub/index.html').href);
  await ready();
  await stage('demo',await fixture('demo','1.10.0'));
  await reload();
  assert.equal(await page.locator('.card').count(),0);
  await install('demo');
  await install('extra');
  await click('manage');
  await act(extra,'Выше');
  await ready();
  await act(demo,'Отключить');
  await ready();
  await stage('extra',{buffer:Buffer.from('bad')});
  await reload();
  assert.equal(await version(),'v1.10.0');
  assert.equal(await demo.locator('.open').isDisabled(),true);
  assert.equal(await page.locator('.card').first().getAttribute('data-id'),'extra');
  assert.equal(await extra.locator('small').textContent(),'v1.0.0');
  assert.match(await page.textContent('#status'),/Сохранена текущая версия/);
  await stage('demo',await fixture('demo','1.9.9'));
  await reload();
  assert.equal(await version(),'v1.10.0');
  await stage('demo',await fixture('extra','2.0.0'));
  await reload();
  assert.equal(await version(),'v1.10.0');
  await stage('demo',await fixture('demo','2.0.0','editor'));
  await reload();
  assert.equal(await version(),'v1.10.0');
  assert.match(await page.textContent('#status'),/изменение доступа/);
  await click('manage');
  await act(demo,'Включить');
  await ready();
  await act(demo,'Отключить автообновление');
  await ready();
  await stage('demo',await fixture('demo','2.0.0'));
  await reload();
  assert.equal(await version(),'v1.10.0');
  assert.deepEqual(await page.evaluate(()=>reads),['extra.plugin']);
  await click('manage');
  await act(demo,'Включить автообновление');
  await ready();
  await click('manage');
  await demo.locator('.open').click();
  const child=page.frameLocator('iframe');
  await child.locator('button').click();
  assert.equal(await version(),'v2.0.0');
  await stage('demo',await fixture('demo','3.0.0'));
  await click('back');
  await demo.locator('.open').click();
  await child.getByText('42').waitFor();
  assert.equal(await version(),'v2.0.0');
  await click('close');
  await demo.locator('.open').click();
  await child.getByText('hello').waitFor();
  assert.equal(await version(),'v3.0.0');
  await page.evaluate(()=>sessionStorage.clear());
  await reload();
  assert.equal(await version(),'v3.0.0');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('OK: local upgrades, preference, access, identity, order, version, bad files, offline, active session');
};
