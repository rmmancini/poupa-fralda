const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=n=>fs.readFileSync(path.join(root,n),'utf8');
const html=read('index.html'), sw=read('sw-prod.js');
const manifest=JSON.parse(read('manifest.webmanifest'));
const app='https://example.invalid/poupa-fralda/';
const revision='brand-v391-r1';
function harness(){
  const handlers={}, notifications=[], opened=[];
  let skip=0, closed=0, focused=0;
  const clients={matchAll:async()=>[],openWindow:async url=>opened.push(url)};
  const self={location:{href:app+'sw-prod.js'},addEventListener:(name,fn)=>handlers[name]=fn,
    skipWaiting:async()=>{skip++},registration:{showNotification:async(title,options)=>notifications.push({title,options})},clients};
  vm.runInNewContext(sw,{self,URL});
  const event=async(name,data={})=>{
    const pending=[];
    handlers[name]({...data,waitUntil:p=>pending.push(p)});
    await Promise.all(pending);
  };
  return {handlers,notifications,opened,clients,event,stats:()=>({skip,closed,focused}),
    notification:()=>({close:()=>closed++}),window:()=>({url:app,focus:async()=>focused++})};
}
test('manifest, apple touch icon and favicon use versioned copies of approved assets',()=>{
  assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');
  assert.match(html,/manifest\.webmanifest\?v=brand-v391-r1/);
  assert.match(html,/href="\.\/brand-icon-v391-180\.png"/);
  assert.match(html,/href="\.\/brand-icon-v391-192\.png"/);
  const expected={180:'e5165f8510e0c5612ed63522392802a42535f7d7',192:'c666c94163a99255dafcd44280d20a99d13f8f2c',512:'144dbf871053ba177761224af9827f7b333be415'};
  for(const size of [180,192,512]){
    const data=fs.readFileSync(path.join(root,'brand-icon-v391-'+size+'.png'));
    assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);
    assert.equal(crypto.createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),expected[size]);
  }
  assert.deepEqual(manifest.icons.map(i=>i.src),['brand-icon-v391-192.png','brand-icon-v391-512.png']);
});
test('actual backend test payload uses versioned icon and fixed safe text/url',async()=>{
  const h=harness();
  await h.event('push',{data:{json:()=>({test:true,icon:'old.png',url:'https://example.org/',body:'external'})}});
  assert.equal(h.notifications.length,1);
  const {title,options}=h.notifications[0];
  assert.equal(title,'Poupa Fralda — Teste');
  assert.equal(options.icon,app+'brand-icon-v391-192.png');
  assert.equal(options.body,'Notificação de teste. Nenhum dado pessoal enviado.');
  assert.equal(options.data.url,app);
  assert.equal(options.tag,'poupa-fralda-push-prod');
});
test('malformed, absent and non-test payloads do not notify',async()=>{
  const h=harness();
  for(const value of [null,{}, {test:false}, {test:'true'},{kind:'price-target-test'}])
    await h.event('push',{data:{json:()=>value}});
  await h.event('push',{data:{json:()=>{throw Error('invalid')}}});
  await h.event('push');
  assert.equal(h.notifications.length,0);
});
test('worker skips waiting and reports matching revision without cache interception',async()=>{
  const h=harness(); await h.event('install');assert.equal(h.stats().skip,1);
  let response;await h.event('message',{data:{type:'push-brand-revision'},ports:[{postMessage:v=>response=v}]});
  assert.equal(response.revision,revision);
  assert.equal(h.handlers.fetch,undefined);
  assert.doesNotMatch(sw,/caches\.|\.unregister\(|\.unsubscribe\(/);
});
test('notification tap closes and focuses existing official URL or opens it',async()=>{
  const h=harness();h.clients.matchAll=async()=>[h.window()];
  await h.event('notificationclick',{notification:h.notification()});
  assert.equal(h.stats().focused,1);assert.equal(h.opened.length,0);
  h.clients.matchAll=async()=>[{url:app+'teste.html'}];
  await h.event('notificationclick',{notification:h.notification()});
  assert.deepEqual(h.opened,[app]);assert.equal(h.stats().closed,2);
});
test('client accepts only matching activated worker; registration remains unchanged',async()=>{
  const fragment=html.slice(html.indexOf('var pushBrandRevision='),html.indexOf('function pushOwner()'));
  const ctx={URL,location:{href:app},MessageChannel:class{
    constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:v=>this.port1.onmessage({data:v})};}
  },setTimeout,clearTimeout};
  vm.createContext(ctx);vm.runInContext(fragment,ctx);
  const worker=rev=>({state:'activated',postMessage:(_,ports)=>ports[0].postMessage({revision:rev})});
  assert.equal(await ctx.pushWorkerRevision(worker('brand-v39-r94')),false);
  assert.equal(await ctx.pushWorkerRevision({state:'installing'}),false);
  const h=harness();
  const actualWorker={state:'activated',postMessage:(data,ports)=>h.handlers.message({data,ports})};
  let registrationArgs,updates=0;
  const reg={scope:app,active:actualWorker,update:async()=>updates++};
  ctx.navigator={serviceWorker:{register:async(...args)=>(registrationArgs=args,reg)}};
  assert.equal(await ctx.pushWorker(),reg);assert.equal(updates,1);
  assert.equal(registrationArgs[0],'./sw-prod.js');
  assert.equal(registrationArgs[1].scope,'./');
  assert.equal(registrationArgs[1].updateViaCache,'none');
  assert.match(html,/reg=await pushWorker\(\);if\(!mesmaSessao\(ep,uid\)\)return;\s*sub=await reg.pushManager.getSubscription\(\);if\(!sub\)throw Error\([^\n]+\);\s*await pushApi\("test",null,ep,uid\)/);
});
