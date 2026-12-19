import * as THREE from 'three';

// ★スマホ画面にエラーや進行状況を表示するデバッグ用コード
// const debugBox = document.createElement('div');
// debugBox.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999;background:rgba(0,0,0,0.8);color:#0f0;padding:8px;font-size:12px;max-width:90%;word-break:break-all;';
// document.body.appendChild(debugBox);
// const logScreen = (msg) => { debugBox.innerHTML += msg + '<br>'; };
// window.onerror = (msg, url, line) => logScreen(`ERR: ${msg} (${line})`);
// window.onunhandledrejection = (e) => logScreen(`PROMISE ERR: ${e.reason}`);
// logScreen(window.XR8 ? 'XR8: 読み込みOK' : 'XR8: 未読み込み（xr.jsのパスを確認）');

// テスト環境の切り替えスイッチ
// true: PCモニター画面（縦置き）を正面から読み取る時用
// false: テーブルの上にカードを平置きして遊ぶ時用
const IS_MONITOR_TEST = true;

let currentHp = 100;
const maxHp = 100;
let targetName = 'monster-card';
let cardImageUrl = '';               // JSONからカード画像のパスを自動取得
const attackBtn = document.getElementById('attack-btn');

// 高解像度（512x160）でくっきり見やすいHPパネルを描画する共通関数
function drawHpCanvas() {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // 1. 不透明の濃い背景パネル＋明るい枠線
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(8, 8, w - 16, h - 16);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#38bdf8';
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // 2. HPゲージバーの背景（グレー）
  const barX = 32;
  const barY = 96;
  const barW = w - 64;
  const barH = 34;
  ctx.fillStyle = '#334155';
  ctx.fillRect(barX, barY, barW, barH);

  // 3. 残りHPに応じた色のゲージ（緑 ➝ 黄 ➝ 赤）
  const ratio = Math.max(0, hp / maxHp);
  if (ratio > 0.5) {
    ctx.fillStyle = '#22c55e';
  } else if (ratio > 0.2) {
    ctx.fillStyle = '#eab308';
  } else {
    ctx.fillStyle = '#ef4444';
  }
  ctx.fillRect(barX, barY, barW * ratio, barH);

  // 4. くっきり読みやすい白文字（黒フチ付）
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#000000';
  ctx.strokeText(`HP: ${hp} / ${maxHp}`, w / 2, 54);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`HP: ${hp} / ${maxHp}`, w / 2, 54);
}

// HPテキストを画像化して３D空間に表示する関数
function createHpSprite(hp) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  drawHpCanvas(canvas, hp);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,       // 他のオブジェクトに隠れず常に手前にくっきり表示 
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.95, 0.3, 1);
  
  if (IS_MONITOR_TEST) {
    // PCモニター正面読み取り時：立ち上がったカードの真上（Y方向）に配置
    sprite.position.set(0, 0.56, 0.22);
  } else {
    // テーブル平置き時：斜めに起きたカードの頭上（Z方向）に配置
    sprite.position.set(0, 0.15, 0.82);
  }

  return { sprite, canvas, texture };
}

const cardTrackingModule = () => {
  let cardGroup;
  let hpObj;
  let standingCardMesh;
  let damageTimer = 0;

  // 環境に合わせ基準位置・角度の設定
  const baseTiltX = IS_MONITOR_TEST ? -0.15 : Math.PI / 3;
  const basePosY = IS_MONITOR_TEST ? 0.0 : -0.05;
  const basePosZ = IS_MONITOR_TEST ? 0.18 : 0.35;

  return {
    name: 'card-tracking',
    onStart: () => {
      const { scene, camera, renderer } = XR8.Threejs.xrScene();

      // ★警告対策で入れた設定はそのまま維持
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.autoClear = false;

      scene.add(new THREE.AmbientLight(0xffffff, 1.5));

      cardGroup = new THREE.Group();
      cardGroup.visible = false;
      scene.add(cardGroup);

      if (cardImageUrl) {
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(cardImageUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          const aspect = texture.image.width / texture.image.height;

          const height = 0.75;
          const width = height * aspect;

          const geometry = new THREE.PlaneGeometry(width, height);
          const material = new THREE.MeshBasicMaterial({
            map: texture,
            side: THREE.DoubleSide,
            transparent: true,
          });

          standingCardMesh = new THREE.Mesh(geometry, material);
          standingCardMesh.position.set(0, basePosY, basePosZ);
          standingCardMesh.rotation.x = baseTiltX;
          cardGroup.add(standingCardMesh);
        });
      }

      hpObj = createHpSprite(currentHp);
      cardGroup.add(hpObj.sprite);

      // 攻撃ボタンのイベント
      attackBtn.addEventListener('click', () => {
        currentHp = Math.max(0, currentHp - 20);
        // ★ 初期描画と同じ高コントラスト関数で再描画
        drawHpCanvas(hpObj.canvas, currentHp);
        hpObj.texture.needsUpdate = true;

        damageTimer = 0.35;
      });

      camera.position.set(0, 2, 2);
    },

    onUpdate: () => {
      if (!standingCardMesh || !cardGroup.visible) return;
      const time = performance.now() * 0.004;

      if (damageTimer > 0) {
        damageTimer -= 0.016;
        standingCardMesh.position.x = Math.sin(performance.now() * 0.06) * 0.08;
        standingCardMesh.rotation.x = baseTiltX - 0.3;
        standingCardMesh.material.color.setHex(0xff5555);
      } else {
        standingCardMesh.position.x = 0;
        if (IS_MONITOR_TEST) {
          // PCモニター時は上下（Y軸）にふわっと浮遊
          standingCardMesh.position.y = basePosY + Math.sin(time) * 0.025;
          standingCardMesh.position.z = basePosZ;
        } else {
          // テーブル置き時は高さ（Z軸）にふわっと浮遊
          standingCardMesh.position.y = basePosY;
          standingCardMesh.position.z = basePosZ + Math.sin(time) * 0.025;
        }
        standingCardMesh.rotation.x = baseTiltX;
        standingCardMesh.material.color.setHex(0xffffff);
      }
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

    if (targetData.resources && targetData.resources.originalImage) {
      const origName = targetData.resources.originalImage.split('/').pop();
      cardImageUrl = `./targets/${origName}`;
    } else {
      cardImageUrl = targetData.imagePath;
    }

    XR8.XrController.configure({
      imageTargetData: [targetData],
      disableWorldTracking: false,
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
      webgl2: true,
      allowedDevices: XR8.XrConfig.device().ANY,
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