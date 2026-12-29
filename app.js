'use strict';
const $=id=>document.getElementById(id), repo='/repos/IamJericho/Loudmouth-Admin';
let key='',records=[],busy=false;
const msg=s=>$('message').textContent=s;
async function api(path,method='GET',body){
 const r=await fetch('https://api.github.com'+path,{method,headers:{Authorization:'Bearer '+key,Accept:'application/vnd.github+json','Content-Type':'application/json'},redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000),body:body&&JSON.stringify(body)});
 if(!r.ok)throw Error([401,403,404].includes(r.status)?'Access denied. Check the account, repository and Issues permission.':'GitHub returned '+r.status+'. Refresh before trying again.');
 return r.json();
}
function parse(i){
 const labels=i.labels.map(l=>l.name), date=(i.body||'').trim().match(/^### Valid through\s+(LIFETIME|\d{4}-\d{2}-\d{2})$/)?.[1];
 const state=i.state==='closed'?'revoked':labels.includes('suspended')?'suspended':!date||!valid(date)||!labels.includes('active')?'pending':date!=='LIFETIME'&&date<new Date().toISOString().slice(0,10)?'expired':'active';
 return {i,labels,date,state};
}
function valid(d){return d==='LIFETIME'||(/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&d<'9999-12-31'&&d>='1970-01-01');}
async function refresh(){
 const all=[];
 for(let p=1;;p++){
 const list=await api(repo+'/issues?labels=license&state=all&per_page=100&page='+p);
 all.push(...list.filter(i=>!i.pull_request&&i.user.login.toLowerCase()==='iamjericho').map(parse));
 if(list.length<100)break;
 }
 records=all;render();
}
function render(){
 $('total').textContent=records.length;
 for(const s of ['active','suspended','expired'])$(s).textContent=records.filter(r=>r.state===s).length;
 const table=$('rows');table.replaceChildren();
 for(const r of records){
 const {i,date,state}=r;
 if(($('filter').value!=='all'&&$('filter').value!==state)||!(i.title+' #'+i.number).toLowerCase().includes($('search').value.toLowerCase().trim()))continue;
 const row=table.insertRow();row.insertCell().textContent=i.title+' · #'+i.number;
 const badge=document.createElement('span');badge.className='pill '+state;badge.textContent=state;row.insertCell().append(badge);
 row.insertCell().textContent=date||'Needs review';
 const actions=row.insertCell();
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=fn;actions.append(b);}
 if(state!=='revoked'){
 button('Edit',()=>edit(r));
 if(state==='active')button('Suspend',()=>change(r,'Suspend'));
 else if(date&&valid(date)&&(date==='LIFETIME'||date>=new Date().toISOString().slice(0,10)))button('Activate',()=>change(r,'Activate'));
 button('Revoke',()=>change(r,'Revoke'));
 }
 const link=document.createElement('a');link.href='https://github.com'+repo.slice(6)+'/issues/'+i.number;link.textContent='History';link.target='_blank';link.rel='noopener noreferrer';actions.append(link);
 }
 if(!table.rows.length){let c=table.insertRow().insertCell();c.colSpan=4;c.textContent=records.length?'No matching licenses.':'No licenses yet. Create a record to get started.';}
}
async function run(fn){
 if(busy)return;busy=true;msg('Checking GitHub…');
 try{await fn();}catch(e){msg(e.name==='Error'?e.message:'Connection interrupted. Refresh before retrying.');}finally{busy=false;}
}
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{
 key=$('token').value.trim();$('token').value='';
 try{
 if(!key.startsWith('github_pat_'))throw Error('Use a fine-grained GitHub token.');if((await api('/user')).login.toLowerCase()!=='iamjericho')throw Error('Only the repository owner can sign in.');
 await refresh();$('login').hidden=true;$('dashboard').hidden=false;msg('Connected to the private license register.');
 }catch(e){key='';throw e;}
});};
$('logout').onclick=()=>location.reload();
window.addEventListener('pagehide',()=>{key='';records=[];$('dashboard').hidden=true;$('rows').replaceChildren();$('token').value='';});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
$('filter').onchange=render;$('search').oninput=render;
$('refresh').onclick=()=>run(async()=>{await refresh();msg('Register refreshed.');});
let current;
function edit(r){
 current=r;$('ref').value=r?.i.title||'LM-';$('date').value=r?.date==='LIFETIME'?'':r?.date||'';
 $('forever').checked=r?.date==='LIFETIME';$('forever').onchange();
 $('heading').textContent=r?'Edit license #'+r.i.number:'Create pending license';
 $('editor').showModal();
}
$('create').onclick=()=>edit(null);
$('forever').onchange=()=>{$('date').disabled=$('forever').checked;};
$('cancel').onclick=()=>$('editor').close();
async function save(r,patch){
 let path=repo+'/issues';
 if(r){
 path+='/'+r.i.number;
 const latest=await api(path);
 if(latest.updated_at!==r.i.updated_at)throw Error('This record changed. Refresh before editing.');
 }
 await api(path,r?'PATCH':'POST',patch);msg('Saved. Refreshing…');await refresh();msg('Saved to the private register.');
}
$('form').onsubmit=e=>{
 e.preventDefault();if(busy)return;
 const d=$('forever').checked?'LIFETIME':$('date').value;
 if(!valid(d))return;
 const data={title:$('ref').value.trim(),body:'### Valid through\n\n'+d};
 if(!current)data.labels=['license'];
 const r=current;$('editor').close();run(()=>save(r,data));
};
function change(r,action){
 if(!confirm(action+' '+r.i.title+' (#'+r.i.number+')?'))return;
 const labels=r.labels.filter(l=>!['active','suspended'].includes(l));
 if(action!=='Revoke')labels.push(action==='Activate'?'active':'suspended');
 run(()=>save(r,action==='Revoke'?{state:'closed',labels}:{labels}));
}
