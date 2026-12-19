import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'}),p=await browser.newPage({viewport:{width:1366,height:844}}),errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,240))});
try{
 await p.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/freeroam',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#roam output',{timeout:60000});
 await p.check('#fr-unlimited');await p.fill('#fr-speed','250');await p.click('#fr-set');
 await p.waitForFunction(()=>document.querySelector('#roam output').textContent.includes('250 km/jam'));
 await p.uncheck('#fr-npc');await p.check('#fr-green');await p.click('#fr-orbit');
 await p.selectOption('#fr-line','2');await p.selectOption('#fr-stop',{label:'Jatinegara'});await p.selectOption('#fr-track','-2');await p.click('#fr-go');
 await p.waitForFunction(()=>document.querySelector('#roam output').textContent.includes('· Jatinegara'));
 await p.click('#fr-reverse');await p.click('#fr-map');await p.waitForSelector('#atlas[open]');await p.click('#atlas-close');
 await p.selectOption('#fr-line','0');await p.fill('#fr-z','28277');await p.click('#fr-go');await p.click('#fr-next');await p.click('#fr-set');
 await p.waitForFunction(()=>document.querySelector('#roam output').textContent.startsWith('Nambo'));
 console.log(await p.innerText('#roam output'));assert.deepEqual(errors,[]);
}finally{await browser.close()}
