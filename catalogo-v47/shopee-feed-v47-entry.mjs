import {createV47Handler} from './shopee-feed-v47.mjs';
Deno.serve(createV47Handler({env:Deno.env,background:p=>EdgeRuntime.waitUntil(p)}));
