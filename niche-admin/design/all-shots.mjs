import { chromium } from '@playwright/test';
const screens = {orders:'/orders',products:'/products','product-new':'/products/new','product-edit':'/products/product-1',categories:'/categories',media:'/media',customers:'/customers','customer-detail':'/customers/customer-1',suppliers:'/suppliers','supplier-detail':'/suppliers/supplier-1',companies:'/delivery-companies','company-detail':'/delivery-companies/company-1',finance:'/finance',locations:'/locations',reviews:'/reviews',notifications:'/notifications',banners:'/banners',pages:'/pages','page-editor':'/pages/faq',settings:'/settings',system:'/system',login:'/login'};
const [loc='en', w='1440', only] = process.argv.slice(2);
const b = await chromium.launch(); const c = await b.newContext({viewport:{width:+w,height:900}});
await c.addCookies([{name:'admin_rt',value:'mock-refresh',url:'http://localhost:3201'}]);
const p = await c.newPage();
for (const [n,u] of Object.entries(screens)) { if (only && n!==only) continue;
  await p.goto(`http://localhost:3201/${loc}${u}`); await p.waitForTimeout(1200);
  await p.screenshot({path:`design/all/${n}-${loc}-${w}.jpg`,fullPage:true,quality:60,type:'jpeg'}); }
await b.close();
