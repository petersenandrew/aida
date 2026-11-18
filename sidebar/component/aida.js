import {mountAidaSidebar} from './aida-sidebar.js';
export {mountAidaSidebar};
/** One entry point for the sidebar plus the host-owned EHR tag and launcher. */
export async function mountAida({panelContainer,tagContainer,launcherContainer,manageLayout=true,...options}){
 const originalLayout=panelContainer.getAttribute('style');
 if(manageLayout)Object.assign(panelContainer.style,{position:'absolute',right:'0',top:'0',bottom:'0',width:'33%',minWidth:'0',zIndex:'10'});
 const sidebar=await mountAidaSidebar(panelContainer,options),base=new URL(options.assetBase||'./',import.meta.url);
 let unsubscribe=()=>{};const pieces=[];
 try{
  const [manifest,css]=await Promise.all([fetch(new URL('reference/asset-manifest.json',base)).then(r=>{if(!r.ok)throw Error('Logo manifest unavailable');return r.json();}),fetch(new URL('chrome.css',base)).then(r=>{if(!r.ok)throw Error('Chrome styles unavailable');return r.text();})]);
  const logo=new URL('assets/ehr-logo-546-2882.png',base).href,close=new URL('assets/'+manifest['542-2804-imgAntDesignCloseOutlined'].file,base).href;
  function create(container,markup){if(!container)return null;const host=document.createElement('span');host.style.display='inline-block';const shadow=host.attachShadow({mode:'open'});const style=document.createElement('style');style.textContent=css;shadow.append(style);const wrapper=document.createElement('span');wrapper.innerHTML=markup;shadow.append(wrapper);container.append(host);pieces.push(host);return {host,shadow};}
  const tag=create(tagContainer,`<span class="aida-ehr-tab selected"><button type="button" class="aida-ehr-open" aria-label="Open AiDA sidebar" aria-pressed="true"><span class="aida-ehr-mark"><img alt="" src="${logo}"></span><span>AiDA</span></button><button type="button" class="aida-ehr-close" aria-label="Close AiDA sidebar"><img alt="" src="${close}"></button></span>`);
  const launcher=create(launcherContainer,`<button type="button" class="aida-ehr-launcher" aria-label="Open AiDA sidebar" title="Open AiDA sidebar"><span class="aida-ehr-launcher-inner"><img src="${logo}" alt=""></span></button>`);
  if(tag){tag.shadow.querySelector('.aida-ehr-open').onclick=()=>sidebar.open();tag.shadow.querySelector('.aida-ehr-close').onclick=()=>sidebar.close();}
  if(launcher)launcher.shadow.querySelector('button').onclick=()=>sidebar.open();
  let width=33;const resize=percent=>{if(!manageLayout)throw Error('The EHR host owns the split-pane width');width=Math.max(33,Math.min(50,percent));panelContainer.style.width=width+'%';handle?.setAttribute('aria-valuenow',String(width));};
  let handle=null;
  if(manageLayout){handle=document.createElement('div');handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label','Sidebar width');handle.setAttribute('aria-orientation','vertical');handle.setAttribute('aria-valuemin','33');handle.setAttribute('aria-valuemax','50');handle.setAttribute('aria-valuenow','33');handle.style.cssText='position:absolute;left:-4px;top:0;bottom:0;width:8px;cursor:ew-resize;touch-action:none;z-index:30';panelContainer.append(handle);pieces.push(handle);handle.onpointerdown=event=>{handle.setPointerCapture(event.pointerId);handle.onpointermove=ev=>{const r=panelContainer.parentElement.getBoundingClientRect();resize((r.right-ev.clientX)/r.width*100);};handle.onpointerup=()=>handle.onpointermove=null;handle.onpointercancel=()=>handle.onpointermove=null;};handle.onkeydown=event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();resize(width+(event.key==='ArrowLeft'?1:-1));};}
  const wasHidden=panelContainer.hidden;
  unsubscribe=sidebar.subscribe(state=>{panelContainer.hidden=!state.open;if(tag){tag.host.style.display=state.open?'inline-block':'none';const tab=tag.shadow.querySelector('.aida-ehr-tab');tab.classList.toggle('selected',state.selected);tab.classList.toggle('has-updates',state.updated);tab.querySelector('.aida-ehr-open').setAttribute('aria-pressed',String(state.selected));}});
  return {...sidebar,resize,destroy(){unsubscribe();pieces.forEach(piece=>piece.remove());sidebar.destroy();panelContainer.hidden=wasHidden;if(originalLayout===null)panelContainer.removeAttribute('style');else panelContainer.setAttribute('style',originalLayout);}};
 }catch(error){unsubscribe();pieces.forEach(piece=>piece.remove());sidebar.destroy();throw error;}
}
