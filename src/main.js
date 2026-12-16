import * as THREE from 'three';

// ★スマホ画面にエラーや進行状況を表示するデバッグ用コード
const debugBox = document.createElement('div');
debugBox.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999;background:rgba(0,0,0,0.8);color:#0f0;padding:8px;font-size:12px;max-width:90%;word-break:break-all;';
document.body.appendChild(debugBox);
const logScreen = (msg) => { debugBox.innerHTML += msg + '<br>'; };
window.onerror = (msg, url, line) => logScreen(`ERR: ${msg} (${line})`);
window.onunhandledrejection = (e) => logScreen(`PROMISE ERR: ${e.reason}`);
logScreen(window.XR8 ? 'XR8: 読み込みOK' : 'XR8: 未読み込み（xr.jsのパスを確認）');



let currentHp = 100;
let targetName = 'monster-card';
const attackBtn = document.getElementById('attack-btn');

function createHpSprite(hp) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.font = 'bold 36px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`HP: ${hp}`, 128, 32);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.2, 0.3, 1);
  sprite.position.set(0, 0.9, 0);
  return { sprite, canvas, texture };
}

const cardTrackingModule = () => {
  let cardGroup;
  let hpObj;

  return {
    name: 'card-tracking',
    onStart: () => {
      const { scene, camera, renderer } = XR8.Threejs.xrScene();

      // ★警告対策で入れた設定はそのまま維持
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.autoClear = false;

      scene.add(new THREE.AmbientLight(0xffffff, 1.2));
      const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
      dirLight.position.set(1, 3, 2);
      scene.add(dirLight);

      cardGroup = new THREE.Group();
      cardGroup.visible = false;
      scene.add(cardGroup);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.6, 0.6),
        new THREE.MeshStandardMaterial({ color: 0xe74c3c })
      );
      box.position.set(0, 0.3, 0);
      cardGroup.add(box);

      hpObj = createHpSprite(currentHp);
      cardGroup.add(hpObj.sprite);

      attackBtn.addEventListener('click', () => {
        currentHp = Math.max(0, currentHp - 20);
        const ctx = hpObj.canvas.getContext('2d');
        ctx.clearRect(0, 0, 256, 64);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, 256, 64);
        ctx.fillText(`HP: ${currentHp}`, 128, 32);
        hpObj.texture.needsUpdate = true;
      });

      camera.position.set(0, 2, 2);
    },

    listeners: [
      {
        event: 'reality.imagefound',
        process: ({ detail }) => {
          if (detail.name !== targetName) return;
          cardGroup.visible = true;
          cardGroup.position.copy(detail.position);
          cardGroup.quaternion.copy(detail.rotation);
          cardGroup.scale.set(detail.scale, detail.scale, detail.scale);
        },
      },
      {
        event: 'reality.imageupdated',
        process: ({ detail }) => {
          if (detail.name !== targetName) return;
          cardGroup.position.copy(detail.position);
          cardGroup.quaternion.copy(detail.rotation);
          cardGroup.scale.set(detail.scale, detail.scale, detail.scale);
        },
      },
    ],
  };
};

const onxrloaded = async () => {
  try {
    window.THREE = THREE;

    const res = await fetch('./targets/monster-card.json');
    const targetData = await res.json();

    const fileName = targetData.imagePath.split('/').pop();
    targetData.imagePath = `./targets/${fileName}`;
    targetName = targetData.name;

    XR8.XrController.configure({
      imageTargetData: [targetData],
      disableWorldTracking: false, // ★スマホ実機用：SLAMを有効化
    });

    XR8.addCameraPipelineModules([
      XR8.GlTextureRenderer.pipelineModule(),
      XR8.Threejs.pipelineModule(),
      XR8.XrController.pipelineModule(),
      cardTrackingModule(),
    ]);

    const canvas = document.getElementById('camerafeed');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    XR8.run({
      canvas,
      webgl2: true, // ★警告対策で入れた設定はそのまま維持
      allowedDevices: XR8.XrConfig.device().ANY,
      // ★PC用のFRONTカメラ指定は削除済み
    });
  } catch (err) {
    console.error('起動エラー:', err);
  }
};

if (window.XR8) {
  onxrloaded();
} else {
  window.addEventListener('xrloaded', onxrloaded);
}
