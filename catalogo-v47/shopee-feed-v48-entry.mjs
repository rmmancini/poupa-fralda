import {createV48Handler} from './shopee-feed-v47.mjs';
Deno.serve(createV48Handler({env:Deno.env,background:p=>EdgeRuntime.waitUntil(p)}));
