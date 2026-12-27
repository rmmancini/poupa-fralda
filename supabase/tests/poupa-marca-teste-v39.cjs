const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path");
const dir="sandbox/assinaturas",html=fs.readFileSync(path.join(dir,"index.html"),"utf8"),manifest=JSON.parse(fs.readFileSync(path.join(dir,"manifest-premium-teste.webmanifest"),"utf8")),sw=fs.readFileSync(path.join(dir,"sw-premium-teste.js"),"utf8");
const sizes={"brand-icon-180.png":[180,180],"brand-icon-192.png":[192,192],"brand-icon-512.png":[512,512],"brand-icon-1024.png":[1024,1024],"brand-wordmark.png":[720,125],"brand-logo.png":[1050,670]};
for(const [name,[w,h]] of Object.entries(sizes)){const b=fs.readFileSync(path.join(dir,name));assert.equal(b.subarray(0,8).toString("hex"),"89504e470d0a1a0a");assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),h);}
assert.match(html,/<header class="brand-header">/);
assert.match(html,/class="brand-wordmark" src="\.\/brand-wordmark\.png" alt="Poupa Fralda"/);
assert.match(html,/rel="apple-touch-icon" sizes="180x180" href="\.\/brand-icon-180\.png"/);
assert.match(html,/rel="icon" type="image\/png" sizes="192x192" href="\.\/brand-icon-192\.png"/);
assert.equal(manifest.scope,"./");assert.equal(manifest.start_url,"./");assert.equal(manifest.theme_color,"#B52E59");assert.equal(manifest.background_color,"#F8FAF9");assert.deepEqual(manifest.icons.map(i=>i.src),["./brand-icon-192.png","./brand-icon-512.png"]);
assert.match(sw,/ROOT="\/poupa-fralda\/assinaturas-v39\/"/);assert.match(sw,/icon:ROOT\+"brand-icon-192\.png"/);
console.log("PASS: approved brand assets, dimensions, accessible header, mobile installation and isolated push route");
