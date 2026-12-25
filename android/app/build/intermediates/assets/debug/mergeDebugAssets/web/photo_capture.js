(function(){"use strict";function L(){let t=document.getElementById("ggPhotoCaptureModal");return t||(t=document.createElement("div"),t.id="ggPhotoCaptureModal",t.className="gg-photo-modal hidden",t.innerHTML=`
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
    `,document.body.appendChild(t),t)}function q(t){return new Promise((o,e)=>{const a=new FileReader;a.onload=()=>o(String(a.result||"")),a.onerror=()=>e(new Error("Failed to read image file.")),a.readAsDataURL(t)})}function X(t){return new Promise((o,e)=>{const a=new Image;a.onload=()=>o(a),a.onerror=()=>e(new Error("Failed to load image.")),a.src=t})}function w(t,o){const e=t.querySelector("#ggPhotoCameraPane"),a=t.querySelector("#ggPhotoFilePane"),r=t.querySelector("#ggPhotoCameraModeBtn"),d=t.querySelector("#ggPhotoFileModeBtn"),c=o==="camera";e.classList.toggle("hidden",!c),a.classList.toggle("hidden",c),r.classList.toggle("active",c),d.classList.toggle("active",!c)}function B(t){const o=t&&t.srcObject?t.srcObject:null;o&&(o.getTracks().forEach(e=>e.stop()),t.srcObject=null)}function b(t){const{canvas:o,ctx:e,image:a,scale:r,offsetX:d,offsetY:c}=t,s=512;if(o.width=s,o.height=s,e.fillStyle="#ffffff",e.fillRect(0,0,s,s),!a)return;const m=a.width*r,f=a.height*r,v=(s-m)/2+d,g=(s-f)/2+c;e.drawImage(a,v,g,m,f)}function M(t){if(!t.image)return;const o=512,e=t.image.width*t.scale,a=t.image.height*t.scale,r=(o-e)/2-Math.max(0,(e-o)/2),d=(o-e)/2+Math.max(0,(e-o)/2),c=(o-a)/2-Math.max(0,(a-o)/2),s=(o-a)/2+Math.max(0,(a-o)/2);t.offsetX=Math.max(r-(o-e)/2,Math.min(d-(o-e)/2,t.offsetX)),t.offsetY=Math.max(c-(o-a)/2,Math.min(s-(o-a)/2,t.offsetY))}function C(t,o){t.scale=1,t.offsetX=0,t.offsetY=0,o&&(o.value="1"),b(t)}async function S(t,o,e){t.image=await X(o),C(t,e)}async function Y(t){const o=t||{},e=L(),a=e.querySelector("#ggPhotoTitle"),r=e.querySelector("#ggPhotoCloseBtn"),d=e.querySelector("#ggPhotoCameraModeBtn"),c=e.querySelector("#ggPhotoFileModeBtn"),s=e.querySelector("#ggPhotoStartCameraBtn"),m=e.querySelector("#ggPhotoTakeBtn"),f=e.querySelector("#ggPhotoApplyBtn"),v=e.querySelector("#ggPhotoResetBtn"),g=e.querySelector("#ggPhotoZoomInput"),h=e.querySelector("#ggPhotoFileInput"),u=e.querySelector("#ggPhotoVideo"),l=e.querySelector("#ggPhotoCanvas"),F=l.getContext("2d"),i={canvas:l,ctx:F,image:null,scale:1,offsetX:0,offsetY:0,dragging:!1,lastX:0,lastY:0};a.textContent=String(o.title||"Capture Profile Photo"),e.classList.remove("hidden"),w(e,o.mode==="file"?"file":"camera"),h.value="",C(i,g);const k=n=>{i.image&&(i.dragging=!0,i.lastX=n.clientX,i.lastY=n.clientY,l.setPointerCapture(n.pointerId))},x=n=>{if(!i.dragging)return;const p=n.clientX-i.lastX,y=n.clientY-i.lastY;i.lastX=n.clientX,i.lastY=n.clientY,i.offsetX+=p,i.offsetY+=y,M(i),b(i)},P=n=>{i.dragging=!1;try{l.releasePointerCapture(n.pointerId)}catch{}};l.addEventListener("pointerdown",k),l.addEventListener("pointermove",x),l.addEventListener("pointerup",P),l.addEventListener("pointercancel",P);const E=()=>{B(u),e.classList.add("hidden"),r.onclick=null,d.onclick=null,c.onclick=null,s.onclick=null,m.onclick=null,f.onclick=null,v.onclick=null,g.oninput=null,h.onchange=null,l.removeEventListener("pointerdown",k),l.removeEventListener("pointermove",x),l.removeEventListener("pointerup",P),l.removeEventListener("pointercancel",P)};r.onclick=E,d.onclick=()=>w(e,"camera"),c.onclick=()=>w(e,"file"),s.onclick=async()=>{try{B(u);const n=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:!1});u.srcObject=n}catch{window.alert("Unable to open camera. Please use Gallery/File option.")}},m.onclick=async()=>{if(!u.videoWidth||!u.videoHeight)return;const n=document.createElement("canvas");n.width=u.videoWidth,n.height=u.videoHeight,n.getContext("2d").drawImage(u,0,0),await S(i,n.toDataURL("image/jpeg",.95),g)},h.onchange=async()=>{const n=h.files&&h.files[0]?h.files[0]:null;if(!n)return;const p=await q(n);await S(i,p,g)},g.oninput=()=>{const n=i.scale||1,p=Math.max(.35,Math.min(6,Number(g.value||1))),y=p/n;i.scale=p,i.offsetX*=y,i.offsetY*=y,M(i),b(i)},v.onclick=()=>C(i,g),f.onclick=async()=>{if(!i.image)return window.alert("Capture or pick a photo first.");const n=typeof o.onDone=="function"?o.onDone:null;n&&await n({dataUrl:l.toDataURL("image/jpeg",.93),mimeType:"image/jpeg",fileName:"profile-photo"}),E()}}window.GGPhotoCapture={open:Y}})();
