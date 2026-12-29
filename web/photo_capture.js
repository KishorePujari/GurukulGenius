(function () {
  'use strict';

  function ensureModal() {
    let root = document.getElementById('ggPhotoCaptureModal');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'ggPhotoCaptureModal';
    root.className = 'gg-photo-modal hidden';
    root.innerHTML = `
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
    `;
    document.body.appendChild(root);
    return root;
  }

  function toDataUrlFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image.'));
      img.src = src;
    });
  }

  function setPane(root, mode) {
    const cam = root.querySelector('#ggPhotoCameraPane');
    const file = root.querySelector('#ggPhotoFilePane');
    const camBtn = root.querySelector('#ggPhotoCameraModeBtn');
    const fileBtn = root.querySelector('#ggPhotoFileModeBtn');
    const isCamera = mode === 'camera';
    cam.classList.toggle('hidden', !isCamera);
    file.classList.toggle('hidden', isCamera);
    camBtn.classList.toggle('active', isCamera);
    fileBtn.classList.toggle('active', !isCamera);
  }

  function stopStream(video) {
    const stream = video && video.srcObject ? video.srcObject : null;
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

  function drawEditor(state) {
    const { canvas, ctx, image, scale, offsetX, offsetY } = state;
    const size = 512;
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    if (!image) return;
    const drawW = image.width * scale;
    const drawH = image.height * scale;
    const x = ((size - drawW) / 2) + offsetX;
    const y = ((size - drawH) / 2) + offsetY;
    ctx.drawImage(image, x, y, drawW, drawH);
  }

  function clampPan(state) {
    if (!state.image) return;
    const size = 512;
    const drawW = state.image.width * state.scale;
    const drawH = state.image.height * state.scale;
    const minX = (size - drawW) / 2 - Math.max(0, (drawW - size) / 2);
    const maxX = (size - drawW) / 2 + Math.max(0, (drawW - size) / 2);
    const minY = (size - drawH) / 2 - Math.max(0, (drawH - size) / 2);
    const maxY = (size - drawH) / 2 + Math.max(0, (drawH - size) / 2);
    state.offsetX = Math.max(minX - ((size - drawW) / 2), Math.min(maxX - ((size - drawW) / 2), state.offsetX));
    state.offsetY = Math.max(minY - ((size - drawH) / 2), Math.min(maxY - ((size - drawH) / 2), state.offsetY));
  }

  function resetEditor(state, zoomInput) {
    state.scale = 1;
    state.offsetX = 0;
    state.offsetY = 0;
    if (zoomInput) zoomInput.value = '1';
    drawEditor(state);
  }

  async function setImageIntoEditor(state, src, zoomInput) {
    state.image = await loadImage(src);
    resetEditor(state, zoomInput);
  }

  async function openCapture(options) {
    const opts = options || {};
    const root = ensureModal();
    const titleEl = root.querySelector('#ggPhotoTitle');
    const closeBtn = root.querySelector('#ggPhotoCloseBtn');
    const camModeBtn = root.querySelector('#ggPhotoCameraModeBtn');
    const fileModeBtn = root.querySelector('#ggPhotoFileModeBtn');
    const startCamBtn = root.querySelector('#ggPhotoStartCameraBtn');
    const takeBtn = root.querySelector('#ggPhotoTakeBtn');
    const applyBtn = root.querySelector('#ggPhotoApplyBtn');
    const resetBtn = root.querySelector('#ggPhotoResetBtn');
    const zoomInput = root.querySelector('#ggPhotoZoomInput');
    const fileInput = root.querySelector('#ggPhotoFileInput');
    const video = root.querySelector('#ggPhotoVideo');
    const canvas = root.querySelector('#ggPhotoCanvas');
    const ctx = canvas.getContext('2d');

    const state = {
      canvas,
      ctx,
      image: null,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      dragging: false,
      lastX: 0,
      lastY: 0
    };

    titleEl.textContent = String(opts.title || 'Capture Profile Photo');
    root.classList.remove('hidden');
    setPane(root, opts.mode === 'file' ? 'file' : 'camera');
    fileInput.value = '';
    resetEditor(state, zoomInput);

    const onPointerDown = (event) => {
      if (!state.image) return;
      state.dragging = true;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event) => {
      if (!state.dragging) return;
      const dx = event.clientX - state.lastX;
      const dy = event.clientY - state.lastY;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      state.offsetX += dx;
      state.offsetY += dy;
      clampPan(state);
      drawEditor(state);
    };
    const onPointerUp = (event) => {
      state.dragging = false;
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (_err) {
        // ignore
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    const teardown = () => {
      stopStream(video);
      root.classList.add('hidden');
      closeBtn.onclick = null;
      camModeBtn.onclick = null;
      fileModeBtn.onclick = null;
      startCamBtn.onclick = null;
      takeBtn.onclick = null;
      applyBtn.onclick = null;
      resetBtn.onclick = null;
      zoomInput.oninput = null;
      fileInput.onchange = null;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
    };

    closeBtn.onclick = teardown;
    camModeBtn.onclick = () => setPane(root, 'camera');
    fileModeBtn.onclick = () => setPane(root, 'file');
    startCamBtn.onclick = async () => {
      try {
        stopStream(video);
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        video.srcObject = stream;
      } catch (_err) {
        window.alert('Unable to open camera. Please use Gallery/File option.');
      }
    };
    takeBtn.onclick = async () => {
      if (!video.videoWidth || !video.videoHeight) return;
      const tmp = document.createElement('canvas');
      tmp.width = video.videoWidth;
      tmp.height = video.videoHeight;
      const tctx = tmp.getContext('2d');
      tctx.drawImage(video, 0, 0);
      await setImageIntoEditor(state, tmp.toDataURL('image/jpeg', 0.95), zoomInput);
    };
    fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      if (!file) return;
      const src = await toDataUrlFromFile(file);
      await setImageIntoEditor(state, src, zoomInput);
    };
    zoomInput.oninput = () => {
      const prev = state.scale || 1;
      const next = Math.max(0.35, Math.min(6, Number(zoomInput.value || 1)));
      const ratio = next / prev;
      state.scale = next;
      state.offsetX *= ratio;
      state.offsetY *= ratio;
      clampPan(state);
      drawEditor(state);
    };
    resetBtn.onclick = () => resetEditor(state, zoomInput);
    applyBtn.onclick = async () => {
      if (!state.image) return window.alert('Capture or pick a photo first.');
      const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
      if (onDone) {
        let dataUrl=canvas.toDataURL('image/jpeg',0.86);
        for(const quality of [0.78,0.70]){
          if(dataUrl.length<109200)break;
          dataUrl=canvas.toDataURL('image/jpeg',quality);
        }
        await onDone({
          dataUrl,
          mimeType: 'image/jpeg',
          fileName: 'profile-photo'
        });
      }
      teardown();
    };
  }

  window.GGPhotoCapture = {
    open: openCapture
  };
})();
