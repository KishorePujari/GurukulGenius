(function(){
  function tabs(tab){
    const shell=window.GGShell,manager=shell.canOpen('manage_circulars');
    const items=[['received','Received','circulars_feed']];
    if(manager)items.push(['sent','Sent'],['drafts','Drafts'],['approval','Approval'],['scheduled','Scheduled'],['reports','Reports','circular_compliance']);
    const nav=document.createElement('nav');
    nav.className='dash-card circular-tabs';
    nav.setAttribute('aria-label','Circulars');
    for(const [key,label,page] of items){
      const link=document.createElement('a');
      link.href='./'+(page||'manage_circulars')+'.html?tab='+key;
      link.textContent=label;
      link.className='pill';
      if(tab===key)link.setAttribute('aria-current','page');
      nav.append(link);
    }
    if(manager&&tab==='received'){
      const add=document.createElement('a');
      add.className='pill primary';add.href='./manage_circulars.html?new=1';add.textContent='New circular';nav.append(add);
    }
    document.getElementById('pageContent')?.prepend(nav);
  }
  function observe(host,read){
    if(!window.IntersectionObserver)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const node=entry.target;
        clearTimeout(node.readTimer);
        if(entry.isIntersecting)node.readTimer=setTimeout(()=>{
          if(document.hidden||!node.isConnected)return;
          observer.unobserve(node);
          read(node.dataset.circular).catch(()=>{});
        },900);
      }
    });
    for(const node of host.querySelectorAll('[data-circular]'))observer.observe(node);
    return observer;
  }
  async function draft(host,school,fields){
    const selection=window.GGShell.savedScreen?.();
    const scope=selection?.transport?.scope;
    const store=await window.GGSync?.vault('draft:circular:'+(scope||school));
    if(!store)return;
    const old=await store.read(),msg=document.createElement('small');
    let timer,used=!old;
    if(!host.isConnected)return;
    let pending=Promise.resolve();
    const restore=document.createElement('button');
    restore.className='pill';restore.type='button';restore.textContent='Restore private draft';restore.hidden=!old;
    restore.onclick=()=>{
      for(const field of fields)field.value=old.fields[field.id]||'';
      used=true;restore.remove();msg.textContent='Review recipients and reattach files before publishing.';
    };
    host.append(restore,msg);
    const save=()=>{clearTimeout(timer);if(!used||!fields.some(f=>f.value))return;
      timer=setTimeout(()=>{pending=pending.then(async()=>{
        try{await store.save({syncedAt:Date.now(),fields:Object.fromEntries(fields.map(f=>[f.id,f.value]))},604800000);
          msg.textContent='Title and message saved privately.';}
        catch{msg.textContent='Unable to save this draft.';}
      });},800);};
    for(const field of fields)field.addEventListener('input',save);
    return async clear=>{clearTimeout(timer);for(const f of fields)f.removeEventListener('input',save);await pending;if(clear&&used)await store.remove();};
  }
  window.CircularTools={tabs,observe,draft};
})();
