// Public screens do not load the authenticated shell.
(()=>{
  let style,theme;
  try{
    style=localStorage.getItem('gg_ui_mode');
    theme=localStorage.getItem('gg_theme_mode');
  }catch{ /* Private browsing can disable storage. */ }
  const body=document.body;
  body.dataset.uiMode=style==='neo'?'neo':'accessible';
  body.dataset.theme=theme==='dark'||(!theme&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('.msg:not([role])').forEach(el=>el.setAttribute('role','status'));
  });
})();
