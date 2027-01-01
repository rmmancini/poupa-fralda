import {createCategoryHandler} from './shopee-category-v49.mjs';
Deno.serve(createCategoryHandler({env:Deno.env}));
