// Scan locally. A decoded value is data, never a link or an instruction.
window.storeScan=function(label,apply,root=document.getElementById('books')){
  const box=document.createElement('dialog');
  box.setAttribute('aria-label',label);
  box.innerHTML='<form><h3></h3><video muted playsinline hidden style="width:100%;max-height:40vh"></video>'+
    '<p role="status">Scan a barcode or QR code, or enter its value below.</p>'+
    '<label>Code<input maxlength="80" required autofocus autocomplete="off"></label>'+
    '<div class="line"><button class="pill" type="button">Cancel</button>'+
    '<button class="pill" type="button">Camera</button><button class="pill">Use code</button></div></form>';
  root.append(box);
  const [cancel,camera]=box.querySelectorAll('button');
  const video=box.querySelector('video'),input=box.querySelector('input'),message=box.querySelector('p');
  box.querySelector('h3').textContent=label;
  let stream;
  function stop(){
    stream?.getTracks().forEach(t=>t.stop());
    stream=null;video.srcObject=null;video.hidden=true;
  }
  box.onclose=()=>{stop();box.remove();};
  cancel.onclick=()=>box.close();
  box.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const code=input.value.trim();
    const valid=root.id==='libRoot'?/^[^\x00-\x1f]{1,64}$/:/^[A-Za-z0-9._/-]{1,80}$/;
    if(!valid.test(code)){message.textContent='Enter a valid barcode.';return;}
    box.close();apply(code);
  };
  camera.onclick=async()=>{
    camera.disabled=true;
    try{
      const detector=new BarcodeDetector();
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
      if(!box.open){stop();return;}
      video.srcObject=stream;video.hidden=false;await video.play();
      while(box.open&&stream){
        const [hit]=await detector.detect(video);
        if(hit?.rawValue){
          input.value=hit.rawValue;message.textContent='Check the scanned code before using it.';break;
        }
        await new Promise(resolve=>setTimeout(resolve,180));
      }
    }catch{message.textContent='Camera unavailable. Use a handheld scanner or enter the code.';}
    finally{stop();camera.disabled=false;}
  };
  box.showModal();
};
