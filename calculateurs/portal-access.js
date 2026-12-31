(()=>{
 const key='braconnier_portal_token_v3';
 const home=new URL('../index.html',document.currentScript.src).href;
 const root=document.documentElement;
 const back=()=>{
  root.style.visibility='hidden';
  if(window.top===window.self) location.replace(home);
  else window.top.location.replace(home);
 };
 const check=async()=>{
  root.style.visibility='hidden';
  const token=localStorage.getItem(key);
  if(!token)return back();
  try{
   const r=await fetch('https://braconnier-auth.sebastien-025.workers.dev/auth/check',{
    headers:{Authorization:'Bearer '+token},cache:'no-store'
   });
   if(localStorage.getItem(key)!==token)return;
   if(r.status===401||r.status===403){localStorage.removeItem(key);return back()}
   if(!r.ok||!(await r.json()).ok)throw Error();
   root.style.visibility='';
  }catch{
   const show=()=>{
    const panel=document.createElement('p');
    panel.style.cssText='visibility:visible;position:fixed;inset:0;z-index:2147483647;background:white;color:#243340;padding:24px';
    panel.textContent='Connexion indisponible. ';
    const retry=document.createElement('button');
    retry.textContent='Réessayer';retry.onclick=()=>location.reload();
    panel.append(retry);document.body.append(panel);
   };
   if(document.body)show();else addEventListener('DOMContentLoaded',show,{once:true});
  }
 };
 addEventListener('storage',e=>{if(e.key===key||e.key===null)check()});
 addEventListener('pageshow',e=>{if(e.persisted)check()});
 check();
})();
