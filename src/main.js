import * as THREE from 'three';
import { texture } from 'three/tsl';

// ★スマホ画面にエラーや進行状況を表示するデバッグ用コード
// const debugBox = document.createElement('div');
// debugBox.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999;background:rgba(0,0,0,0.8);color:#0f0;padding:8px;font-size:12px;max-width:90%;word-break:break-all;';
// document.body.appendChild(debugBox);
// const logScreen = (msg) => { debugBox.innerHTML += msg + '<br>'; };
// window.onerror = (msg, url, line) => logScreen(`ERR: ${msg} (${line})`);
// window.onunhandledrejection = (e) => logScreen(`PROMISE ERR: ${e.reason}`);
// logScreen(window.XR8 ? 'XR8: 読み込みOK' : 'XR8: 未読み込み（xr.jsのパスを確認）');



let currentHp = 100;
let targetName = 'monster-card';
let carImageUrl = '';               // JSONからカード画像のパスを自動取得
const attackBtn = document.getElementById('attack-btn');

// HPテキストを画像化して３D空間に表示する関数
function createHpSprite(hp) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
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
  sprite.position.set(0, 1.55, 0);    // 立ち上がったカードの頭上に配置
  return { sprite, canvas, texture };
}

const cardTrackingModule = () => {
  let cardGroup;
  let hpObj;
  let standingCardMesh;
  let isDamaged = false;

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

      // マーカーのカード画像を読み込んで、カードの上に立ち上げる
      const textureLoader = new THREE.TextureLoader();
      textureLoader.load(cardImageUrl, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;

        // 画像の縦横比を保ったまま、高さ1.2のパネルを作成
        const aspect = texture.image.width / texture.image.height;
        const heigth = 1.2;
        const width = heigth * aspect;

        const geometry = new THREE.PlaneGeometry(width, heigth);
        // 裏側から見ても絵が消えないように DoubleSide を指定
        const material = new THREE.MeshBasicMaterial({
          map: texture,
          side: THREE.DoubleSide,
          transparent: true,
        });

        standingCardMesh = new THREE.Mesh(geometry, material);
        // カードの盤面(Y=0)から底辺が浮かないように高さの半分だけ上に配置
        standingCardMesh.position.set(0, height / 2 + 0.05, 0);
        cardGroup.add(standingCardMesh);
      });

      // HP表示スプライト
      hpObj = createHpSprite(currentHp);
      cardGroup.add(hpObj.sprite);
      
      // 攻撃ボタンのイベント
      attackBtn.addEventListener('click', () => {
        currentHp = Math.max(0, currentHp - 20);
        const ctx = hpObj.canvas.getContext('2d');
        ctx.clearRect(0, 0, 256, 64);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillRect(0, 0, 256, 64);
        ctx.fillText(`HP: ${currentHp}`, 128, 32);
        hpObj.texture.needsUpdate = true;

        // ダメージ演出（一瞬後ろに傾く）
        isDamaged = true;
        setTimeout(() => {
          isDamaged = false;
        }, 200);
      });

      camera.position.set(0, 2, 2);
    },

    // 毎フレームのアニメーション更新（ふわっと浮遊＋ダメージ揺れ）
    onUpDate: () => {
      if (!standingCardMesh || !cardGroup.visible) return;
      const time = performance.now() * 0.003;
      // 0.65を中心に上下に少し浮遊させる
      standingCardMesh.position.y = 0.65 + Math.sin(time) * 0.04;
      // ダメージ時は後ろに傾け、通常時はまっすぐ立つ
      standingCardMesh.rotation.x = isDamaged ? -0.35 : 0;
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

    // JSONに含まれる元画像(_original.jpg等)のパスを立ち上げ表示用に取得
    if (targetData.resources && targetData.resources.originalImage) {
      const origName = targetData.resources.originalImage.split('/').pop();
      cardImageUrl = `./targets/${origName}`;
    } else {
      carImageUrl = targetData.imagePath;     // 見つからない場合は認識用画像を代用
    }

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
