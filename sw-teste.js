// Service worker exclusivo do ambiente de testes. Sem cache ou interceptação.
const TEST_URL=new URL("./teste.html",self.location.href).href;
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>event.waitUntil(self.registration.showNotification("Poupa Fralda — Teste",{body:"Notificação de teste. Nenhum dado pessoal enviado.",icon:new URL("./icon-192.png",self.location.href).href,tag:"poupa-fralda-push-teste",data:{url:TEST_URL}})));
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=windows.find(c=>{const u=new URL(c.url),t=new URL(TEST_URL);return u.origin===t.origin&&u.pathname===t.pathname;});if(existing)return existing.focus();return self.clients.openWindow(TEST_URL);})());});
