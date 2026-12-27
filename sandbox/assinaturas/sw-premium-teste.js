const ROOT="/poupa-fralda/assinaturas-v39/";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{let kind;try{kind=event.data.json().kind}catch{return;}if(!["premium-test","premium-notice-test"].includes(kind))return;const test=kind==="premium-test";event.waitUntil(self.registration.showNotification("Poupa Fralda · TESTE",{body:test?"Notificação de teste recebida.":"Há um novo aviso no painel de testes. Abra para conferir.",icon:ROOT+"brand-icon-192.png",tag:test?"poupa-premium-test":"poupa-premium-notice-test",data:{route:ROOT}}));});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil((async()=>{const url=new URL(ROOT,self.location.origin).href;for(const c of await self.clients.matchAll({type:"window",includeUncontrolled:true})){if(c.url.startsWith(url)){await c.focus();return;}}await self.clients.openWindow(url);})());});
