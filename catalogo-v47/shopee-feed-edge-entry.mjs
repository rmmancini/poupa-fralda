import {createHandler} from './shopee-feed-edge.mjs';
Deno.serve(createHandler({env:Deno.env}));
