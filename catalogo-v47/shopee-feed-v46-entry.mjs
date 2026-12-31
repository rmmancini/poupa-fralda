import {createV46Handler} from './shopee-feed-v46.mjs';
Deno.serve(createV46Handler({env:Deno.env}));
