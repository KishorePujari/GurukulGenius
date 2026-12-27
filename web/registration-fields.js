// No local storage: callers submit only active answers to their existing scoped endpoint.
window.GGRegistration=function(root,host,revision,fields,bindings={},initial={},context={}){
  const controls=new Map(),cleanup=[];
  host.replaceChildren();
  for(const f of fields){
    if(!f.label||f.inputType==='document')continue;
    const key=f.fieldKey;
    const bound=bindings[key]||(f.binding&&root.elements?.namedItem(f.binding));
    if(f.binding&&!bound)continue;
    let input=bound,label;
    if(!input){
      const options=f.inputType==='boolean'?['Yes','No']:f.choices;
      input=document.createElement(options?'select':'input');
      if(options)input.append(new Option('Choose...',''),...options.map(v=>new Option(v,v)));
      else{
        input.type=({date:'date',number:'number',email:'email',phone:'tel'})[f.inputType]||'text';
        if(input.type==='number')input.step='any';
        if(input.type==='tel')input.pattern='[0-9]{7,15}';
        input.autocomplete='off';
      }
      input.value=initial[key]??'';
      label=document.createElement('label');
      label.textContent=f.label+(f.required?' *':'');
      label.append(input);host.append(label);
    }else{
      label=input.closest('label');
      const attrs=['required','disabled','min','max','minlength','maxlength'].map(k=>[k,input.getAttribute(k)]);
      const old=label?.firstChild,previous=old?.textContent,display=label?.style.display;
      if(old?.nodeType===3)old.textContent=f.label+(f.required?' *':'');
      cleanup.push(()=>{
        if(old?.nodeType===3)old.textContent=previous;
        if(label)label.style.display=display;
        for(const [k,v] of attrs)v===null?input.removeAttribute(k):input.setAttribute(k,v);
        input.setCustomValidity('');
      });
    }
    input.required=!!f.required;
    for(const k of ['min','max'])if(f[k]!=null)input.setAttribute(k+(input.type==='number'?'':'length'),f[k]);
    controls.set(key,{input,label,bound,f});
  }
  function read(item){
    const v=item.input.value.trim();
    return item.f.inputType==='boolean'&&v==='true'?'Yes':item.f.inputType==='boolean'&&v==='false'?'No':v;
  }
  function active(key){
    const item=controls.get(key);
    if(!item)return Object.hasOwn(context,key);
    const {when,visible}=item.f;
    return visible!==false&&(!when||(active(when.key)&&
      (controls.has(when.key)?read(controls.get(when.key)):context[when.key])===when.equals));
  }
  function refresh(){
    for(const [key,item] of controls){
      const {input,label,f}=item,show=active(key);
      if(label)label.style.display=show?'':'none';
      input.disabled=!show||f.editable===false||(key==='academic.sectionId'&&!!label?.hidden);
      if(!show)input.value='';
      const v=read(item);
      input.setCustomValidity(show&&f.required&&!v?'Complete this field.':'');
    }
  }
  root.addEventListener('input',refresh);refresh();
  return {
    collect(){
      refresh();
      const answers={};
      for(const [k,item] of controls)if(!item.bound&&!item.input.disabled&&read(item))answers[k]=read(item);
      return {revision,answers};
    },
    invalid(){
      refresh();
      for(const item of controls.values())if(!item.input.checkValidity())return item.input;
    },
    destroy(){root.removeEventListener('input',refresh);cleanup.forEach(fn=>fn());host.replaceChildren();}
  };
};
