(function(){"use strict";function E(){let t=document.getElementById("ggPhotoCaptureModal");return t||(t=document.createElement("div"),t.id="ggPhotoCaptureModal",t.className="gg-photo-modal hidden",t.innerHTML=`
      <div class="gg-photo-card" role="dialog" aria-modal="true" aria-labelledby="ggPhotoTitle">
        <div class="gg-photo-head">
          <h3 id="ggPhotoTitle">Capture Profile Photo</h3>
          <button id="ggPhotoCloseBtn" type="button" class="pill">Close</button>
        </div>
        <p class="msg">Guidance: look straight, good light, neutral background if possible. Capture/upload, then move and zoom to keep face inside the oval guide.</p>
        <div class="gg-photo-source-bar">
          <button id="ggPhotoCameraModeBtn" type="button" class="pill">Camera</button>
          <button id="ggPhotoFileModeBtn" type="button" class="pill">Gallery / File</button>
        </div>
        <div id="ggPhotoCameraPane" class="gg-photo-pane">
          <div class="gg-photo-camera-wrap">
            <video id="ggPhotoVideo" autoplay playsinline></video>
            <div class="gg-photo-face-guide"></div>
          </div>
          <div class="gg-photo-actions">
            <button id="ggPhotoStartCameraBtn" type="button" class="pill">Start Camera</button>
            <button id="ggPhotoTakeBtn" type="button" class="pill">Capture</button>
          </div>
        </div>
        <div id="ggPhotoFilePane" class="gg-photo-pane hidden">
          <input id="ggPhotoFileInput" type="file" accept="image/png,image/jpeg,image/webp" />
        </div>
        <div class="gg-photo-preview-wrap">
          <canvas id="ggPhotoCanvas" width="512" height="512"></canvas>
          <div class="gg-photo-face-guide gg-photo-face-guide-preview"></div>
        </div>
        <div class="gg-photo-actions">
          <label class="gg-photo-zoom-label">Zoom <input id="ggPhotoZoomInput" type="range" min="0.35" max="6" step="0.01" value="1" /></label>
          <button id="ggPhotoResetBtn" type="button" class="pill">Reset</button>
          <button id="ggPhotoApplyBtn" type="button" class="pill">Use Photo</button>
        </div>
      </div>
    `,document.body.appendChild(t),t)}function q(t){return new Promise((o,e)=>{const a=new FileReader;a.onload=()=>o(String(a.result||"")),a.onerror=()=>e(new Error("Failed to read image file.")),a.readAsDataURL(t)})}function X(t){return new Promise((o,e)=>{const a=new Image;a.onload=()=>o(a),a.onerror=()=>e(new Error("Failed to load image.")),a.src=t})}function w(t,o){const e=t.querySelector("#ggPhotoCameraPane"),a=t.querySelector("#ggPhotoFilePane"),g=t.querySelector("#ggPhotoCameraModeBtn"),u=t.querySelector("#ggPhotoFileModeBtn"),r=o==="camera";e.classList.toggle("hidden",!r),a.classList.toggle("hidden",r),g.classList.toggle("active",r),u.classList.toggle("active",!r)}function B(t){const o=t&&t.srcObject?t.srcObject:null;o&&(o.getTracks().forEach(e=>e.stop()),t.srcObject=null)}function b(t){const{canvas:o,ctx:e,image:a,scale:g,offsetX:u,offsetY:r}=t,s=512;if(o.width=s,o.height=s,e.fillStyle="#ffffff",e.fillRect(0,0,s,s),!a)return;const f=a.width*g,v=a.height*g,P=(s-f)/2+u,d=(s-v)/2+r;e.drawImage(a,P,d,f,v)}function M(t){if(!t.image)return;const o=512,e=t.image.width*t.scale,a=t.image.height*t.scale,g=(o-e)/2-Math.max(0,(e-o)/2),u=(o-e)/2+Math.max(0,(e-o)/2),r=(o-a)/2-Math.max(0,(a-o)/2),s=(o-a)/2+Math.max(0,(a-o)/2);t.offsetX=Math.max(g-(o-e)/2,Math.min(u-(o-e)/2,t.offsetX)),t.offsetY=Math.max(r-(o-a)/2,Math.min(s-(o-a)/2,t.offsetY))}function C(t,o){t.scale=1,t.offsetX=0,t.offsetY=0,o&&(o.value="1"),b(t)}async function k(t,o,e){t.image=await X(o),C(t,e)}async function Y(t){const o=t||{},e=E(),a=e.querySelector("#ggPhotoTitle"),g=e.querySelector("#ggPhotoCloseBtn"),u=e.querySelector("#ggPhotoCameraModeBtn"),r=e.querySelector("#ggPhotoFileModeBtn"),s=e.querySelector("#ggPhotoStartCameraBtn"),f=e.querySelector("#ggPhotoTakeBtn"),v=e.querySelector("#ggPhotoApplyBtn"),P=e.querySelector("#ggPhotoResetBtn"),d=e.querySelector("#ggPhotoZoomInput"),h=e.querySelector("#ggPhotoFileInput"),p=e.querySelector("#ggPhotoVideo"),l=e.querySelector("#ggPhotoCanvas"),F=l.getContext("2d"),i={canvas:l,ctx:F,image:null,scale:1,offsetX:0,offsetY:0,dragging:!1,lastX:0,lastY:0};a.textContent=String(o.title||"Capture Profile Photo"),e.classList.remove("hidden"),w(e,o.mode==="file"?"file":"camera"),h.value="",C(i,d);const S=n=>{i.image&&(i.dragging=!0,i.lastX=n.clientX,i.lastY=n.clientY,l.setPointerCapture(n.pointerId))},x=n=>{if(!i.dragging)return;const c=n.clientX-i.lastX,m=n.clientY-i.lastY;i.lastX=n.clientX,i.lastY=n.clientY,i.offsetX+=c,i.offsetY+=m,M(i),b(i)},y=n=>{i.dragging=!1;try{l.releasePointerCapture(n.pointerId)}catch{}};l.addEventListener("pointerdown",S),l.addEventListener("pointermove",x),l.addEventListener("pointerup",y),l.addEventListener("pointercancel",y);const L=()=>{B(p),e.classList.add("hidden"),g.onclick=null,u.onclick=null,r.onclick=null,s.onclick=null,f.onclick=null,v.onclick=null,P.onclick=null,d.oninput=null,h.onchange=null,l.removeEventListener("pointerdown",S),l.removeEventListener("pointermove",x),l.removeEventListener("pointerup",y),l.removeEventListener("pointercancel",y)};g.onclick=L,u.onclick=()=>w(e,"camera"),r.onclick=()=>w(e,"file"),s.onclick=async()=>{try{B(p);const n=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:!1});p.srcObject=n}catch{window.alert("Unable to open camera. Please use Gallery/File option.")}},f.onclick=async()=>{if(!p.videoWidth||!p.videoHeight)return;const n=document.createElement("canvas");n.width=p.videoWidth,n.height=p.videoHeight,n.getContext("2d").drawImage(p,0,0),await k(i,n.toDataURL("image/jpeg",.95),d)},h.onchange=async()=>{const n=h.files&&h.files[0]?h.files[0]:null;if(!n)return;const c=await q(n);await k(i,c,d)},d.oninput=()=>{const n=i.scale||1,c=Math.max(.35,Math.min(6,Number(d.value||1))),m=c/n;i.scale=c,i.offsetX*=m,i.offsetY*=m,M(i),b(i)},P.onclick=()=>C(i,d),v.onclick=async()=>{if(!i.image)return window.alert("Capture or pick a photo first.");const n=typeof o.onDone=="function"?o.onDone:null;if(n){let c=l.toDataURL("image/jpeg",.86);for(const m of[.78,.7]){if(c.length<109200)break;c=l.toDataURL("image/jpeg",m)}await n({dataUrl:c,mimeType:"image/jpeg",fileName:"profile-photo"})}L()}}window.GGPhotoCapture={open:Y}})();
