(()=>{
'use strict';
const $=id=>document.getElementById(id);
const brand=document.body.dataset.brand;
const base='https://braconnier-auth.sebastien-025.workers.dev';
let path=[], entries=[], busy=false;
const bytes=n=>n>=1e9?(n/1e9).toFixed(2)+' Go':n>=1e6?(n/1e6).toFixed(2)+' Mo':n>=1000?Math.ceil(n/1000)+' Ko':n+' o';
function askAdmin(title){
 const dialog=$('adminDialog'),input=$('adminSecret');
 $('adminTitle').textContent=title;
 dialog.returnValue='';input.value='';
 $('cancelAdmin').onclick=()=>dialog.close();
 return new Promise(resolve=>{
  dialog.onclose=()=>{
   const value=dialog.returnValue==='ok'?input.value:null;
   input.value='';dialog.onclose=null;resolve(value);
  };
  dialog.showModal();
 });
}
async function api(url,method='GET',body,admin){
 const token=localStorage.getItem('braconnier_portal_token_v3');
 if(!token){location.replace('index.html');throw Error('Connexion requise')}
 const r=await fetch(base+url,{method,headers:{...(admin?{'X-Admin-Password':admin}:{}),Authorization:'Bearer '+token,'X-Enseigne':brand,'Content-Type':'application/octet-stream'},body,cache:'no-store'});
 if(r.status===401) location.replace('index.html');
 if(!r.ok) throw Object.assign(Error((await r.json().catch(()=>({}))).error||'Opération impossible'),{status:r.status});
 return r;
}
function endpoint(parts,folder=false){
 return '/cloud?'+new URLSearchParams({path:parts.join('/'),folder:folder?'1':'0'});
}
async function run(fn){
 if(busy)return;
 busy=true;
 $('status').textContent='Chargement…';
 $('drop').inert=true;
 const buttons=document.querySelectorAll('main .tools button,#reload');
 buttons.forEach(b=>b.disabled=true);
 try{$('status').textContent=(await fn())||''}
 catch(e){$('status').textContent=e.message}
 finally{busy=false;$('drop').inert=false;buttons.forEach(b=>b.disabled=false)}
}
function element(parent,tag,text,cls='',action){
 const el=document.createElement(tag);
 el.className=cls;el.textContent=text;
 if(action)el.onclick=()=>run(action);
 parent.append(el);
 return el;
}
async function load(next=path){
 const data=await (await api(endpoint(next,true))).json();
 if(!Array.isArray(data.dirs)||!Array.isArray(data.files))throw Error('Cloud indisponible');
 path=next;
 $('newDir').textContent=path.length?'＋ Nouveau dossier':'🔒 Nouveau dossier';
 $('crumbs').replaceChildren();
 ['Cloud',...path].forEach((part,i)=>{
  if(i)element($('crumbs'),'span','›');
  element($('crumbs'),'button',part,'',()=>load(path.slice(0,i)));
 });
 entries=[...data.dirs.map(name=>({name,folder:true})),...data.files]
 .sort((a,b)=>Number(!!b.folder)-Number(!!a.folder)||a.name.localeCompare(b.name,'fr',{numeric:true}));
 $('search').value='';render();
}
function render(){
 const list=$('items');list.replaceChildren();
 const q=$('search').value.toLowerCase().trim();
 for(const {name,folder,size,date} of entries){
  if(!name.toLowerCase().includes(q))continue;
  const next=[...path,name],url=endpoint(next,folder);
  const row=element(list,'div','','row');
  element(row,'span',folder?'Dossier':(name.includes('.')&&name.split('.').pop().slice(0,6).toUpperCase()||'Fichier'),folder?'tag folder':'tag');
  const download=async()=>{
   const ticket=await (await api(url+'&action=ticket','POST')).json();
   const a=document.createElement('a');
   a.href=base+url+'&'+new URLSearchParams({...ticket,brand,action:'download'});
   a.download=name;a.referrerPolicy='no-referrer';
   document.body.append(a);a.click();a.remove();
  };
  element(row,'button',name,'name',folder?()=>load(next):download);
  if(!folder){
   element(row,'small',bytes(size)+' · '+new Date(date).toLocaleDateString('fr-BE'));
   element(row,'button','Télécharger','',download);
  }
  element(row,'button',folder&&!path.length?'🔒 Supprimer':'Supprimer','delete',async()=>{
   if(!confirm('Supprimer définitivement « '+name+' » pour toute l’équipe ?'))return;
   const protectedDir=folder&&!path.length;
   const secret=protectedDir?await askAdmin('Supprimer « '+name+' »'):null;
   if(protectedDir&&!secret)return;
   await api(url,'DELETE',undefined,secret);await load();usage();
  });
 }
 if(!list.children.length)element(list,'div',q?'Aucun résultat dans ce dossier.':'Ce dossier est vide. Ajoutez un fichier ou créez un dossier.','empty');
}
async function usage(){
 try{const u=await (await api('/files/storage')).json();
 $('usage').textContent='Stockage partagé · '+bytes(u.usedBytes)+' sur 9,5 Go'}
 catch{$('usage').textContent=''}
}
$('newDir').onclick=()=>run(async()=>{
 const name=prompt('Nom du nouveau dossier')?.trim();
 if(!name)return;
 if(/[\\/]/.test(name))throw Error('Les barres obliques sont interdites.');
 const secret=path.length?null:await askAdmin('Créer « '+name+' »');
 if(!path.length&&!secret)return;
 await api(endpoint([...path,name],true),'PUT',undefined,secret);await load();
});
async function sendFile(file,url,label){
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function retry(fn,onlyBusy=false){
  for(let i=0;;i++){
   try{return await fn()}
   catch(e){
    if(i===4 || (e.status!==429 && (onlyBusy || (e.status && e.status<500))))throw e;
    $('status').textContent=label+' · Nouvelle tentative '+(i+1);
    await wait(800*2**i);
   }
  }
 }
 if(file.size<=16777216)return retry(()=>api(url,'PUT',file),true);
 const total=file.size;
 const {chunk,...session}=await (await api(url+'&action=start&total='+total,'POST')).json();
 const target=url+'&'+new URLSearchParams({...session,total});
 const parts=[];
 try{
  for(let offset=0;offset<total;offset+=chunk){
   const block=file.slice(offset,offset+chunk);
   const part=await retry(async()=> (await api(target+'&action=part&n='+(parts.length+1),'PUT',block)).json());
   parts.push(part);
   $('status').textContent=label+' · '+Math.floor((offset+block.size)/total*100)+' %';
  }
  $('status').textContent=label+' · Finalisation…';
  await retry(()=>api(target+'&action=finish','POST',JSON.stringify(parts)));
 }catch(e){
  await api(target+'&action=cancel','DELETE').catch(()=>{});
  throw e;
 }
}

function upload(files){
 if(!files.length)return;
 run(async()=>{
  const errors=[];let i=0;
  for(const file of files){
   $('status').textContent='Envoi '+(++i)+' / '+files.length+' · '+file.name;
   try{
    await sendFile(file,endpoint([...path,file.name]),$('status').textContent);
   }catch(e){errors.push(file.name+' — '+e.message)}
  }
  await load();usage();
  return [i-errors.length+' fichier(s) ajouté(s).',...errors].join('\n');
 });
}
$('add').onclick=()=>$('pick').click();
$('pick').onchange=e=>{upload([...e.target.files]);e.target.value=''};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('drag')};
$('drop').ondragleave=()=>$('drop').classList.remove('drag');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');upload([...e.dataTransfer.files])};
$('reload').onclick=()=>run(()=>{usage();return load()});
$('search').oninput=render;
$('reload').click();
})();
