(()=>{
 if(!(/iPad|iPhone|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)))return;
 let modulePromise,current;
 function load(){
  if(window.ZXingBrowser?.BrowserMultiFormatReader)return Promise.resolve();
  if(!modulePromise)modulePromise=new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="https://unpkg.com/@zxing/browser@0.1.5/umd/zxing-browser.min.js";
   script.onload=()=>window.ZXingBrowser?.BrowserMultiFormatReader?resolve():reject(Error("ZXing indisponible"));
   script.onerror=()=>reject(Error("Chargement de ZXing impossible"));
   document.head.append(script);
  }).catch(error=>{modulePromise=null;throw error});
  return modulePromise;
 }
 function release(session){
  session.controls?.stop();
  session.stream?.getTracks().forEach(track=>track.stop());
  if(session.video.srcObject===session.stream)session.video.srcObject=null;
 }
 function stop(){
  const old=current;current=null;
  if(old)release(old);
 }
 async function start(host,onCode,onStream,onMiss){
  stop();
  const video=host.tagName==="VIDEO"?host:document.createElement("video");
  if(video!==host){
   host.replaceChildren(video);
   video.style.cssText="display:block;width:100%;height:100%;object-fit:cover";
  }
  video.setAttribute("playsinline","");
  video.autoplay=true;video.muted=true;
  const session=current={video};
  try{
   await load();
   if(current!==session)return false;
   session.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});
   if(current!==session){release(session);return false}
   onStream?.(session.stream);
   const reader=new ZXingBrowser.BrowserMultiFormatReader();
   session.controls=await reader.decodeFromStream(session.stream,video,result=>{
    if(current!==session)return;
    if(result)onCode(result.getText());
    else onMiss?.();
   });
   if(current!==session){release(session);return false}
   return true;
  }catch(error){
   if(current!==session)return false;
   stop();throw error;
  }
 }
 window.iosBarcode={start,stop};
 window.addEventListener("pagehide",stop);
})();
