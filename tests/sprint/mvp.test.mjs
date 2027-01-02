import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import {parseHTML} from 'linkedom';
for (const [role, promo, signup] of [
 ['owner', false], ['paid', false], ['free', false], ['guest', false], ['guest', true], ['free', true], ['guest', false, true],
]) test(`full MVP boots for ${role}${promo ? ' through the promo link' : signup ? ' through the free trial link' : ''}`, async () => {
 const root=path.resolve(new URL('../..',import.meta.url).pathname);const {window,document}=parseHTML(fs.readFileSync(root+'/studio.html','utf8'));
 const saved=new Map();const store={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};const requests=[];const user={id:'test-user',last_sign_in_at:'test'};const session=role==='guest'?null:{user,access_token:'fixture'};
 const access={allowed:true,owner:role==='owner',paid:role==='paid',plan:role==='paid'?'paid':'trial',background_remaining:role==='paid'?500:0,copy_remaining:role==='paid'?null:0,creative_remaining:role==='paid'?25:0,items_remaining:0,current_period_end:'2026-12-12',subscription_status:'active'};
 let signOutFails=true;const routes=[];
 const signups=[];
 const startUrl = promo
  ? 'https://fixture.invalid/studio.html?promo=1&tab=upgrade&source=promo-tiktok-20261230&utm_campaign=jacket-edit&next=https://example.org'
  : `https://fixture.invalid/studio.html?tab=upgrade${signup ? '&intent=signup' : ''}`;
 if (signup) saved.set('dressupSeshPendingAuthAction', 'subscribe');
 if (promo && role === 'guest') saved.set('dressupSeshPromoSeen', '1');
 const c={auth:{signOut:async()=>({error:signOutFails?new Error('offline'):null}),getSession:async()=>({data:{session}}),onAuthStateChange(){},getUser:async()=>({data:{user}}),signUp:async info=>{signups.push(info);return {data:{session:null}};}},rpc:async()=>({data:{dismissed:true}})};
 window.location=new URL(startUrl);window.location.replace=url=>routes.push(url);window.scrollTo=()=>{};window.DRESSUP_CONFIG={supabaseUrl:'https://fixture.invalid',supabasePublishableKey:'fixture',smsLoginEnabled:true};window.DRESSUP_SUPABASE=c;window.localStorage=store;window.sessionStorage=store;
 window.DRESSUP_TURNSTILE={create:()=>({enabled:false,getToken(){},reset(){}})};window.matchMedia=()=>({matches:false});
 for(const d of document.querySelectorAll('dialog')){Object.defineProperty(d,'open',{get:()=>d.hasAttribute('open')});d.showModal=()=>d.setAttribute('open','');d.close=()=>d.removeAttribute('open');}
 const no=()=>{};const context=vm.createContext({window,document,console,AbortController,structuredClone,URL,URLSearchParams,Blob,File,FormData,Response,crypto,localStorage:store,sessionStorage:store,location:window.location,history:{replaceState(_state,_title,url){window.location.href=url.href;}},navigator:{userAgent:'test'},matchMedia:window.matchMedia,performance,setTimeout:()=>1,clearTimeout:no,setInterval:()=>1,clearInterval:no,CustomEvent:window.CustomEvent,Event:window.Event,Image:window.Image,fetch:async(url,init)=>{requests.push({url,init});
 if(String(url).startsWith('/listing-upgrade'))return new Response(fs.readFileSync(root+url.split('?')[0]));
 if(String(url).includes('/create-listing'))return Response.json({access});
 if(String(url).includes('/listing-upgrade'))return Response.json({access:{tier:role==='paid'?'member':'free',remaining:role==='paid'?25:3,limit:role==='paid'?25:3,allowed:true,free_copy_remaining:10,trial_active:false,resets_at:'2026-12-01'},drafts:[]});
 return Response.json({jobs:[]});
 }});
 const modules=new Map();async function load(file){file=file.split("?")[0];if(modules.has(file))return modules.get(file);const m=new vm.SourceTextModule(fs.readFileSync(file,'utf8')+(file.endsWith('/app.js')?'\nexport {monthlyCopyId,state,render,renderCreativeResults};':''),{context,identifier:file,importModuleDynamically:async(s,ref)=>{const n=await load(path.resolve(path.dirname(ref.identifier),s));if(n.status==='linked')await n.evaluate();return n;}});modules.set(file,m);await m.link((s,ref)=>load(path.resolve(path.dirname(ref.identifier),s)));return m;}
 const app=await load(root+'/app.js');await app.evaluate();

 if (signup) {
  assert.equal(document.getElementById('auth-dialog').open, true);
  assert.equal(document.getElementById('auth-submit').textContent, 'CREATE FREE ACCOUNT');
  assert.equal(saved.has('dressupSeshPendingAuthAction'), false);
  assert.equal(requests.length, 0);
  return;
 }

 if (promo) {
  const element = id => document.getElementById(id);
  assert.equal(element('studio-promo-tools').hidden, false);
  if (role === 'guest') {
   assert.equal(document.body.classList.contains('studio-promo-guest'), true);
   assert.equal(element('studio-promo-dialog').open, true);
   assert.equal(element('auth-dialog').open, false);
   assert.match(element('studio-promo-lead').textContent, /10 listing copies and 3 Listing Upgrades each month.*optional three-item trial/i);
   assert.match(element('upgrade-panel').textContent, /Sign in/);
   element('studio-promo-explore').click();
   assert.equal(element('studio-promo-dialog').open, false);
   const listingTab = document.querySelector('[data-tab=listing]');
   listingTab.click();
   assert.equal(element('studio-promo-samples').hidden, false);
   assert.equal(document.querySelector('[data-promo-sample=listing]').hidden, false);
   assert.equal(document.querySelector('[data-promo-sample=photos]').hidden, true);
   element('empty-listing').click();
   assert.equal(listingTab.classList.contains('active'), true, 'guest auth keeps the selected tool');
   assert.equal(element('auth-dialog').open, true);
   assert.equal(element('auth-submit').textContent, 'CREATE FREE ACCOUNT');
   assert.equal(document.querySelector('#phone-login [data-new]').checked, true);
   element('auth-email').value = 'test@example.invalid';
   element('auth-password').value = 'StudioGuest!123';
   element('auth-form').dispatchEvent(new window.Event('submit',{cancelable:true}));
   await new Promise(resolve => setTimeout(resolve, 0));
   assert.equal(signups.length, 1);
   assert.deepEqual(JSON.parse(JSON.stringify(signups[0].options.data)), { studio_promo_source: 'promo-tiktok-20261230' });
   const callback = new URL(signups[0].options.emailRedirectTo);
   assert.equal(callback.pathname, '/studio.html');
   assert.deepEqual(Object.fromEntries(callback.searchParams), {
    tab:'listing', promo:'1', source:'promo-tiktok-20261230', utm_campaign:'jacket-edit'
   });
   assert.match(element('auth-message').textContent, /Confirmation sent/);
   assert.equal(requests.length, 0, 'guests browse without calling a Studio tool');
   return;
  }
  assert.equal(document.body.classList.contains('studio-promo-guest'), false);
  assert.equal(element('studio-promo-dialog').open, false);
  assert.equal(element('studio-promo-signup').hidden, true);
  assert.equal(element('studio-promo-samples').hidden, true);
 }
 if(role==='owner'){
 const quick=document.querySelector('#mvp-quick-save');assert.ok(quick);assert.equal(quick.hidden,false);assert.equal(quick.disabled,true);
 const {state,render,renderCreativeResults}=app.namespace;
 state.creativeResults.push({blob:new Blob(['image'],{type:'image/png'}),filename:'creative.png',url:'blob:fixture',type:'ghost',label:'Ghost mannequin',sequence:1,id:'creative-1'});
 renderCreativeResults();assert.equal(quick.disabled,false,'creative completion enables Quick Save');
 state.creativeResults=[];render();assert.equal(quick.disabled,true,'clearing disables Quick Save');
 state.photos.push({id:'p1',file:new File(['image'],'original.jpg',{type:'image/jpeg'}),preview:'blob:original',status:'ready'});
 render();assert.equal(quick.disabled,false,'upload enables Quick Save');
 state.session=null;render();assert.equal(quick.hidden,true,'sign-out hides Quick Save');return;
 }
 assert.ok(document.querySelector('#auth-email'));assert.ok(document.querySelector('#phone-login [data-phone]'));assert.equal(document.body.classList.contains('studio-locked'),role==='guest');if(role==='guest'){assert.equal(document.querySelector('studio-upgrade'),null);assert.ok(document.querySelector('#auth-dialog').hasAttribute('open'));return;}if(role==='paid')assert.match(document.querySelector('#usage-pill').textContent,/Unlimited/);if(role==='free'){assert.match(document.querySelector('[data-tab=listing] small').textContent,/10 left this month/);assert.equal(document.querySelector('#trial-start').hidden,false);}assert.equal(document.querySelector('#upgrade-panel').classList.contains('hidden'),false);assert.ok(document.querySelector('studio-upgrade').shadowRoot.querySelector('#import-form'));assert.ok(document.querySelector('#billing-manage'));assert.ok(document.querySelector('#billing-phone [data-phone]'));const id=await app.namespace.monthlyCopyId();assert.equal(await app.namespace.monthlyCopyId(),id);const creations=requests.filter(r=>r.init?.body);assert.equal(creations.length,1);assert.equal(JSON.parse(creations[0].init.body).kind,'free_copy');assert.equal(creations[0].init.headers['Content-Type'],'application/json');if(role==='paid'){document.querySelector('#auth-button').click();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(routes.length,0);assert.match(document.querySelector('#auth-message').textContent,/Sign-out could not finish/);signOutFails=false;document.querySelector('#auth-button').click();await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(routes,['/?view=landing']);assert.equal(document.querySelector('studio-upgrade'),null);}
});
