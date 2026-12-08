// 宣告光源、樹物件陣列、路燈燈泡陣列與天氣粒子物件
let hemiLightRef = null;
let dirLightRef = null;
let createdTrees = [];
let lampBulbs = [];
let weatherPoints = null;
let currentWeatherType = 'sunny';

// 宣告遊樂設施動畫物件陣列（摩天輪、旋轉木馬、互動遊樂區）
let amusementRides = [];
let ridePlayPhase = 0;

// 宣告玩家角色物件、移動目標點、落點光圈與走路動畫相位
let playerEntity = null;
let playerTargetPos = null;
let targetMarker = null;
let playerWalkPhase = 0;

// 定義五座方形平台的可行走矩形區域（含四座原有平台 + 第五座遊樂園平台，留邊距避免踩空）
const WALKABLE_PLATFORMS = [
  { minX: -16.4, maxX: -5.6, minZ: -16.4, maxZ: -5.6, cx: -11, cz: -11 }, // 左後方平台（平台 1）
  { minX: 5.6, maxX: 16.4, minZ: -16.4, maxZ: -5.6, cx: 11, cz: -11 },   // 右後方平台（平台 2）
  { minX: 5.6, maxX: 16.4, minZ: 5.6, maxZ: 16.4, cx: 11, cz: 11 },      // 右前方平台（平台 3）
  { minX: -16.4, maxX: -5.6, minZ: 5.6, maxZ: 16.4, cx: -11, cz: 11 },    // 左前方平台（平台 4）
  { minX: 22.6, maxX: 35.4, minZ: -6.4, maxZ: 6.4, cx: 29, cz: 0 }        // 右側遊樂園平台（平台 5，14x14）
];

// 定義五座橋梁的可行走通道矩形區域（遊樂園橋從右側橋中點 (11, 0) 連接到遊樂園平台 (22.6, 0)）
const WALKABLE_BRIDGES = [
  { minX: -6.2, maxX: 6.2, minZ: -12.1, maxZ: -9.9, cx: 0, cz: -11 },   // 後方橋：連接平台 1 與平台 2
  { minX: 9.9, maxX: 12.1, minZ: -6.2, maxZ: 6.2, cx: 11, cz: 0 },      // 右側橋：連接平台 2 與平台 3（中點 (11, 0) 為分岔點）
  { minX: -6.2, maxX: 6.2, minZ: 9.9, maxZ: 12.1, cx: 0, cz: 11 },      // 前方橋：連接平台 3 與平台 4
  { minX: -12.1, maxX: -9.9, minZ: -6.2, maxZ: 6.2, cx: -11, cz: 0 },   // 左側橋：連接平台 4 與平台 1
  { minX: 11.0, maxX: 22.8, minZ: -1.2, maxZ: 1.2, cx: 16.9, cz: 0 }    // 遊樂園橋：從右側橋 (11, 0) 連接到遊樂園平台 (22.6, 0)
];

// 定義遊樂設施互動點座標（供人物前往玩樂）
const AMUSEMENT_SPOTS = [
  new THREE.Vector3(26.5, 0, -2.5), // 摩天輪前互動點
  new THREE.Vector3(29.0, 0, 3.2),  // 旋轉木馬旁互動點
  new THREE.Vector3(32.0, 0, -2.0)  // 彈跳氣墊旁互動點
];

// 判斷座標 (x, z) 是否在任一平台或橋梁的可行走區域內
function isPointWalkable(x, z) {
  // 檢查是否落在任一方形平台內
  for (let i = 0; i < WALKABLE_PLATFORMS.length; i++) {
    const p = WALKABLE_PLATFORMS[i];
    if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) {
      return true;
    }
  }
  // 檢查是否落在任一座橋梁通道內
  for (let i = 0; i < WALKABLE_BRIDGES.length; i++) {
    const b = WALKABLE_BRIDGES[i];
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return true;
    }
  }
  // 都不在平台與橋梁內，視為河面或危險邊緣
  return false;
}

// 將任意座標 (x, z) 吸附或限制到最近的可行走平台/橋梁上，絕不落入河中
function clampToWalkableArea(x, z) {
  // 若本身就在可行走區域內，直接回傳原座標
  if (isPointWalkable(x, z)) {
    return { x: x, z: z };
  }

  let bestX = WALKABLE_PLATFORMS[0].cx;
  let bestZ = WALKABLE_PLATFORMS[0].cz;
  let minDistSq = Infinity;

  // 計算到五座平台矩形最近點的距離，找出最近的一座平台
  for (let i = 0; i < WALKABLE_PLATFORMS.length; i++) {
    const p = WALKABLE_PLATFORMS[i];
    const clampedX = Math.max(p.minX, Math.min(p.maxX, x));
    const clampedZ = Math.max(p.minZ, Math.min(p.maxZ, z));
    const dx = x - clampedX;
    const dz = z - clampedZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      bestX = clampedX;
      bestZ = clampedZ;
    }
  }

  // 計算到五座橋梁矩形最近點的距離，若橋梁更近則吸附到橋梁上
  for (let i = 0; i < WALKABLE_BRIDGES.length; i++) {
    const b = WALKABLE_BRIDGES[i];
    const clampedX = Math.max(b.minX, Math.min(b.maxX, x));
    const clampedZ = Math.max(b.minZ, Math.min(b.maxZ, z));
    const dx = x - clampedX;
    const dz = z - clampedZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      bestX = clampedX;
      bestZ = clampedZ;
    }
  }

  return { x: bestX, z: bestZ };
}

// 建立整個 3D 世界的主函式
function buildWorld() {
  // 1. 建立環境燈光與產生柔和陰影的太陽光
  setupLights();
  // 2. 建立淡藍色的水面底板
  createWater();
  // 3. 建立五座側面帶有黃黑斜條紋的方形浮動平台（含遊樂園平台）
  createPlatforms();
  // 4. 建立連接各平台與分岔橋梁的黃色欄杆橋（交接處不設欄杆）
  createBridges();
  // 5. 在遊樂園平台上建構低多邊形遊樂設施
  createAmusementPark();
  // 6. 在平台上放置低多邊形的樹（綠色與紫色樹冠）、長椅與路燈
  populateProps();
  // 7. 建立會沿著指定起點與終點移動（含前往遊樂園玩樂）的路人與騎腳踏車的人
  createTravelers();
  // 8. 建立可自訂外觀與點選移動的玩家角色及目標落點標記
  createPlayerCharacter();
}

// 設定場景燈光與陰影
function setupLights() {
  // 建立半球光（天空淡藍光、地面微黃反射光、強度 0.65）讓暗部不會死黑
  hemiLightRef = new THREE.HemisphereLight(0xffffff, 0xb0d0e8, 0.65);
  // 將半球光加入場景
  scene.add(hemiLightRef);

  // 建立平行光模擬太陽光（或月光），用來投射柔和陰影
  dirLightRef = new THREE.DirectionalLight(0xfff5e4, 0.85);
  // 設定光源初始位置在右上方斜射
  dirLightRef.position.set(28, 42, 24);
  // 開啟此光源的陰影投射功能
  dirLightRef.castShadow = true;
  // 設定陰影貼圖的解析度為 2048x2048，讓陰影邊緣細膩不鋸齒
  dirLightRef.shadow.mapSize.width = 2048;
  dirLightRef.shadow.mapSize.height = 2048;
  // 擴大陰影相機的可視範圍邊界（d = 52），確保五座平台都在陰影計算範圍內
  const d = 52;
  dirLightRef.shadow.camera.left = -d;
  dirLightRef.shadow.camera.right = d;
  dirLightRef.shadow.camera.top = d;
  dirLightRef.shadow.camera.bottom = -d;
  // 設定陰影偏移量，防止模型表面產生條紋狀陰影瑕疵（Shadow Acne）
  dirLightRef.shadow.bias = -0.0005;
  // 將平行光加入場景
  scene.add(dirLightRef);
}

// 建立淡藍色水面
function createWater() {
  // 建立一個寬廣的平面幾何體作為水面（寬 360、長 360）
  const waterGeo = new THREE.PlaneGeometry(360, 360);
  // 建立帶有一點光澤感的淡藍色標準材質
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7bdff2, // 柔和的淡藍色
    roughness: 0.25, // 較低的粗糙度產生微弱水面反光
    metalness: 0.1   // 微弱金屬感提升水波質感
  });
  // 組合幾何體與材質建立水面網格
  const water = new THREE.Mesh(waterGeo, waterMat);
  // 將平面繞 X 軸旋轉 -90 度使其水平躺平
  water.rotation.x = -Math.PI / 2;
  // 設定水面高度在 Y = -0.6，讓平台看起來浮在水面上
  water.position.y = -0.6;
  // 允許水面接收上方平台與橋梁投射下來的陰影
  water.receiveShadow = true;
  // 將水面加入場景
  scene.add(water);
}

// 動態繪製「黃黑斜條紋」貼圖的輔助函式
function createHazardTexture() {
  // 在記憶體中建立一個 128x128 的 2D Canvas 畫布
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  // 取得 2D 繪圖上下文
  const ctx = canvas.getContext('2d');

  // 先將整個畫布填滿亮黃色
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 128);

  // 設定黑色畫筆繪製斜線條紋
  ctx.fillStyle = '#1e293b';
  // 使用迴圈畫出重複的 45 度黑色平行四邊形斜紋
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 112, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }

  // 將 Canvas 轉換為 Three.js 的貼圖物件
  const texture = new THREE.CanvasTexture(canvas);
  // 設定貼圖在水平與垂直方向皆可重複平鋪
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // 設定水平方向重複 6 次，讓長條側面上的斜紋比例勻稱
  texture.repeat.set(6, 1);
  // 回傳製作完成的貼圖
  return texture;
}

// 建立五座浮在水面上的方形平台（含右側遊樂園平台）
function createPlatforms() {
  // 取得黃黑斜條紋貼圖
  const stripeTex = createHazardTexture();
  // 建立平台側面的黃黑斜條紋材質
  const sideMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 });
  // 建立一般平台頂面的淺灰白色地面材質
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
  // 建立遊樂園平台頂面的繽紛粉嫩鵝黃/奶油地面材質
  const parkTopMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.75 });
  // 建立平台底面的深灰色材質
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x334155 });

  // 一般平台六面材質：[右, 左, 上(頂面), 下(底面), 前, 後]
  const standardMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
  // 遊樂園平台六面材質
  const parkMaterials = [sideMat, sideMat, parkTopMat, bottomMat, sideMat, sideMat];

  // 定義五座方形平台的位置與尺寸（頂面統一對齊 Y = 0）
  const platformConfigs = [
    { x: -11, z: -11, size: 12, mats: standardMaterials }, // 左後方平台（平台 1）
    { x: 11, z: -11, size: 12, mats: standardMaterials },  // 右後方平台（平台 2）
    { x: 11, z: 11, size: 12, mats: standardMaterials },   // 右前方平台（平台 3）
    { x: -11, z: 11, size: 12, mats: standardMaterials },  // 左前方平台（平台 4）
    { x: 29, z: 0, size: 14, mats: parkMaterials }         // 右側遊樂園方形平台（平台 5）
  ];

  // 逐一建立五座平台
  platformConfigs.forEach(cfg => {
    // 建立長方體幾何體（寬 size、厚 1.2、深 size）
    const geo = new THREE.BoxGeometry(cfg.size, 1.2, cfg.size);
    // 套用六面材質建立平台網格
    const mesh = new THREE.Mesh(geo, cfg.mats);
    // 設定平台座標，Y 設為 -0.6 加上厚度 1.2 的一半，使頂面剛好在 Y = 0
    mesh.position.set(cfg.x, -0.6, cfg.z);
    // 開啟陰影投射（投射到水面上）與陰影接收（接收樹與路燈的陰影）
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // 將平台加入場景
    scene.add(mesh);
  });
}

// 輔助函式：在橋梁群組內建立左右欄杆，並在指定區間留出缺口（用於交接處不放欄杆）
function addBridgeRailingsWithGap(bridgeGroup, width, length, gapStartZ, gapEndZ, railMat) {
  [-width / 2 + 0.12, width / 2 - 0.12].forEach(sideX => {
    // 建立上方水平扶手橫桿分段（避開交接缺口區間）
    const halfLen = length / 2;
    const minZ = -halfLen;
    const maxZ = halfLen;

    // 若沒有交接缺口，建立整條上方橫桿
    if (gapStartZ === null || gapEndZ === null) {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, length), railMat);
      topRail.position.set(sideX, 0.75, 0);
      topRail.castShadow = true;
      bridgeGroup.add(topRail);
    } else {
      // 缺口前段橫桿
      const frontLen = Math.max(0, gapStartZ - minZ);
      if (frontLen > 0.05) {
        const frontRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, frontLen), railMat);
        frontRail.position.set(sideX, 0.75, minZ + frontLen / 2);
        frontRail.castShadow = true;
        bridgeGroup.add(frontRail);
      }
      // 缺口後段橫桿
      const backLen = Math.max(0, maxZ - gapEndZ);
      if (backLen > 0.05) {
        const backRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, backLen), railMat);
        backRail.position.set(sideX, 0.75, gapEndZ + backLen / 2);
        backRail.castShadow = true;
        bridgeGroup.add(backRail);
      }
    }

    // 沿著橋梁長度放置垂直欄杆立柱，跳過交接缺口處的立柱
    const postCount = 6;
    for (let i = 0; i <= postCount; i++) {
      const posZ = -halfLen + (length / postCount) * i;
      if (gapStartZ !== null && gapEndZ !== null && posZ >= gapStartZ - 0.15 && posZ <= gapEndZ + 0.15) {
        continue;
      }
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), railMat);
      post.position.set(sideX, 0.35, posZ);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  });
}

// 建立連接各平台與分岔橋梁的黃色欄杆橋
function createBridges() {
  // 建立橋面木板/石板材質
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  // 建立醒目的黃色欄杆材質
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

  // 定義橋梁起點與終點：第 5 座「遊樂園橋」從右側橋中點 (11, 0, 0) 連接到遊樂園平台邊緣 (22.6, 0, 0)
  const bridgeLinks = [
    { start: new THREE.Vector3(-5, 0, -11), end: new THREE.Vector3(5, 0, -11) },   // 後方橋（idx 0）：連接平台1與平台2
    { start: new THREE.Vector3(11, 0, -5), end: new THREE.Vector3(11, 0, 5) },     // 右側橋（idx 1）：連接平台2與平台3
    { start: new THREE.Vector3(5, 0, 11), end: new THREE.Vector3(-5, 0, 11) },     // 前方橋（idx 2）：連接平台3與平台4
    { start: new THREE.Vector3(-11, 0, 5), end: new THREE.Vector3(-11, 0, -5) },   // 左側橋（idx 3）：連接平台4與平台1
    { start: new THREE.Vector3(11, 0, 0), end: new THREE.Vector3(22.6, 0, 0) }     // 遊樂園橋（idx 4）：連接到右側橋中點 (11, 0, 0)
  ];

  // 逐一建構每座橋梁
  bridgeLinks.forEach((link, linkIdx) => {
    // 建立一個群組容納橋面與兩側欄杆
    const bridgeGroup = new THREE.Group();
    // 計算起點到終點的距離作為橋梁長度
    const length = link.start.distanceTo(link.end);
    // 設定橋梁寬度（遊樂園橋為 2.2）
    const width = linkIdx === 4 ? 2.2 : 2.6;

    // 建立橋面長方體幾何體
    const deckGeo = new THREE.BoxGeometry(width, 0.25, length);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    // 橋面微幅高於平台表面 (Y = -0.05) 避免閃爍並可接收陰影
    deck.position.y = -0.05;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridgeGroup.add(deck);

    // 決定交接點欄杆缺口區間（右側橋中點 z=0 附近、遊樂園橋起點 -length/2 附近不放欄杆）
    let gapStartZ = null;
    let gapEndZ = null;
    if (linkIdx === 1) {
      // 右側橋中心 (11, 0, 0) 留出寬度約 2.3 的交接缺口
      gapStartZ = -1.15;
      gapEndZ = 1.15;
    } else if (linkIdx === 4) {
      // 遊樂園橋起點端（local Z 靠近 -length/2）留出交接缺口
      gapStartZ = -length / 2;
      gapEndZ = -length / 2 + 1.3;
    }

    // 建立左右兩側欄杆並避開交接點
    addBridgeRailingsWithGap(bridgeGroup, width, length, gapStartZ, gapEndZ, railMat);

    // 計算起點與終點的中點座標，將橋梁放置於此
    const midPoint = new THREE.Vector3().addVectors(link.start, link.end).multiplyScalar(0.5);
    bridgeGroup.position.copy(midPoint);
    // 讓橋梁的 Z 軸方向對準終點方向
    bridgeGroup.lookAt(link.end);
    // 將整座橋梁加入場景
    scene.add(bridgeGroup);
  });
}

// 在遊樂園平台（中心 29, 0）建構摩天輪、旋轉木馬與彈跳氣墊設施
function createAmusementPark() {
  // --- 1. 低多邊形摩天輪（位於 x: 26.5, z: -4.2） ---
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.set(26.5, 0, -4.2);

  const supportMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5, flatShading: true });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4, flatShading: true });
  const cabinColors = [0xfacc15, 0xa855f7, 0x4ade80, 0xfb923c];

  // 左右兩側 A 字支撐柱方塊
  [-0.85, 0.85].forEach(zOff => {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), supportMat);
    legA.position.set(-0.9, 1.7, zOff);
    legA.rotation.z = -0.25;
    legA.castShadow = true;
    ferrisGroup.add(legA);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), supportMat);
    legB.position.set(0.9, 1.7, zOff);
    legB.rotation.z = 0.25;
    legB.castShadow = true;
    ferrisGroup.add(legB);
  });

  // 摩天輪轉動輪組（圓心高度 Y = 3.2）
  const rotor = new THREE.Group();
  rotor.position.set(0, 3.2, 0);

  // 中心軸圓柱
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.0, 10), supportMat);
  axle.rotation.x = Math.PI / 2;
  rotor.add(axle);

  // 輪圈圓環與 8 根輻條 + 8 個吊廂方塊
  const radius = 2.2;
  const spokeCount = 8;
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const sx = Math.cos(angle) * radius;
    const sy = Math.sin(angle) * radius;

    // 輻條方塊
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.08, 0.08), wheelMat);
    spoke.rotation.z = angle;
    spoke.castShadow = true;
    rotor.add(spoke);

    // 吊廂方塊
    const cabinMat = new THREE.MeshStandardMaterial({
      color: cabinColors[i % cabinColors.length],
      flatShading: true
    });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), cabinMat);
    cabin.position.set(sx, sy, 0);
    cabin.castShadow = true;
    rotor.add(cabin);
  }

  ferrisGroup.add(rotor);
  scene.add(ferrisGroup);
  amusementRides.push({ type: 'ferris', rotor: rotor });

  // --- 2. 低多邊形旋轉木馬（位於 x: 29.0, z: 3.5） ---
  const carouselGroup = new THREE.Group();
  carouselGroup.position.set(29.0, 0, 3.5);

  // 圓柱底座平台
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.2, 0.25, 16),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
  );
  baseDisc.position.y = 0.125;
  baseDisc.receiveShadow = true;
  baseDisc.castShadow = true;
  carouselGroup.add(baseDisc);

  // 旋轉頂棚與木馬群組
  const spinner = new THREE.Group();
  spinner.position.y = 0.25;

  // 中央柱子圓柱
  const centerPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.4, 2.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4 })
  );
  centerPole.position.y = 1.1;
  centerPole.castShadow = true;
  spinner.add(centerPole);

  // 圓錐形彩色帳篷頂
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.3, 1.0, 16),
    new THREE.MeshStandardMaterial({ color: 0xef4444, flatShading: true })
  );
  roof.position.y = 2.65;
  roof.castShadow = true;
  spinner.add(roof);

  // 環繞旋轉木馬的 4 匹低多邊形小馬（方塊身體 + 球體頭）
  const horses = [];
  for (let h = 0; h < 4; h++) {
    const a = (h / 4) * Math.PI * 2;
    const horseHolder = new THREE.Group();
    horseHolder.position.set(Math.cos(a) * 1.45, 0.5, Math.sin(a) * 1.45);
    horseHolder.rotation.y = -a + Math.PI / 2;

    const horseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
    const hBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.55), horseMat);
    hBody.position.y = 0.25;
    hBody.castShadow = true;
    horseHolder.add(hBody);

    const hHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), horseMat);
    hHead.position.set(0, 0.48, 0.28);
    hHead.castShadow = true;
    horseHolder.add(hHead);

    spinner.add(horseHolder);
    horses.push(horseHolder);
  }

  carouselGroup.add(spinner);
  scene.add(carouselGroup);
  amusementRides.push({ type: 'carousel', spinner: spinner, horses: horses });

  // --- 3. 彈跳氣墊設施（位於 x: 32.2, z: -2.2） ---
  const bounceGroup = new THREE.Group();
  bounceGroup.position.set(32.2, 0, -2.2);

  const bouncePad = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.45, 2.6),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.4, flatShading: true })
  );
  bouncePad.position.y = 0.225;
  bouncePad.castShadow = true;
  bouncePad.receiveShadow = true;
  bounceGroup.add(bouncePad);

  // 四角彩色氣柱方塊
  const pillarColors = [0x38bdf8, 0xfacc15, 0x4ade80, 0xf472b6];
  const corners = [
    [-1.15, -1.15],
    [1.15, -1.15],
    [1.15, 1.15],
    [-1.15, 1.15]
  ];
  corners.forEach((c, idx) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.3, 0.32),
      new THREE.MeshStandardMaterial({ color: pillarColors[idx], flatShading: true })
    );
    pillar.position.set(c[0], 0.85, c[1]);
    pillar.castShadow = true;
    bounceGroup.add(pillar);
  });

  scene.add(bounceGroup);
  amusementRides.push({ type: 'bouncer', pad: bouncePad });
}

// 每幀更新遊樂設施動畫（摩天輪轉動、旋轉木馬旋轉與木馬起伏、彈跳氣墊呼吸）
function updateAmusementRides() {
  ridePlayPhase += 0.04;

  amusementRides.forEach(ride => {
    if (ride.type === 'ferris' && ride.rotor) {
      ride.rotor.rotation.z += 0.008;
    } else if (ride.type === 'carousel' && ride.spinner) {
      ride.spinner.rotation.y += 0.018;
      if (ride.horses) {
        ride.horses.forEach((h, idx) => {
          h.position.y = 0.45 + Math.sin(ridePlayPhase * 2 + idx * 1.5) * 0.14;
        });
      }
    } else if (ride.type === 'bouncer' && ride.pad) {
      ride.pad.scale.y = 1 + Math.sin(ridePlayPhase * 2.5) * 0.06;
    }
  });
}

// 建立低多邊形樹木（圓柱樹幹 + 三顆大小不同的綠色或紫色多面體球）
function createLowPolyTree(x, z, isPurple = false) {
  // 建立樹的群組容器
  const tree = new THREE.Group();

  // 建立圓柱體樹幹幾何體（頂部半徑 0.2、底部半徑 0.3、高度 1.6、6 邊形低多邊形風格）
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6);
  // 建立棕色樹幹材質
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78553a, flatShading: true });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  // 將樹幹底部對齊地面 Y = 0
  trunk.position.y = 0.8;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // 預設綠色或紫色多面體配色
  const baseColors = isPurple
    ? [0xc084fc, 0xa855f7, 0xd8b4fe]
    : [0x4ade80, 0x22c55e, 0x86efac];

  // 定義三顆大小不同、位置錯落的二十面體球（IcosahedronGeometry 呈現低多邊形切面）
  const foliageSpecs = [
    { r: 1.15, x: 0, y: 2.1, z: 0 },     // 中央主樹冠（最大）
    { r: 0.85, x: 0.55, y: 1.75, z: 0.35 }, // 右前側樹冠（中型）
    { r: 0.7, x: -0.5, y: 2.45, z: -0.3 }  // 左上方樹冠（較小）
  ];

  // 儲存這棵樹的三顆葉片網格與原始屬性，供季節與天氣動態調整
  const leaves = [];
  foliageSpecs.forEach((spec, idx) => {
    // 使用二十面體幾何體（細分度 0）產生明顯的低多邊形三角面
    const leafGeo = new THREE.IcosahedronGeometry(spec.r, 0);
    // 開啟 flatShading 讓每個多邊形面呈現清晰的折光效果
    const leafMat = new THREE.MeshStandardMaterial({ color: baseColors[idx], flatShading: true });
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    // 設定每顆球體的相對位置
    leaf.position.set(spec.x, spec.y, spec.z);
    // 隨機旋轉角度讓每棵樹看起來更自然
    leaf.rotation.set(Math.random(), Math.random(), Math.random());
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    tree.add(leaf);
    leaves.push({ mesh: leaf, baseRadius: spec.r });
  });

  // 設定整棵樹在平台上的世界座標
  tree.position.set(x, 0, z);
  // 將樹加入場景並記錄到 createdTrees 陣列
  scene.add(tree);
  createdTrees.push({ group: tree, leaves, isPurple });
}

// 建立長椅（使用方塊拼出椅面、椅背與椅腳）
function createBench(x, z, rotationY = 0) {
  // 建立長椅群組
  const bench = new THREE.Group();
  // 木頭椅面材質
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
  // 深色金屬椅腳材質
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });

  // 建立長椅坐墊方塊
  const seatGeo = new THREE.BoxGeometry(1.8, 0.12, 0.65);
  const seat = new THREE.Mesh(seatGeo, woodMat);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  bench.add(seat);

  // 建立長椅椅背方塊
  const backGeo = new THREE.BoxGeometry(1.8, 0.5, 0.12);
  const back = new THREE.Mesh(backGeo, woodMat);
  back.position.set(0, 0.75, -0.28);
  // 讓椅背微幅向後傾斜更符合人體工學
  back.rotation.x = -0.15;
  back.castShadow = true;
  bench.add(back);

  // 建立左右兩側的金屬椅腳方塊
  [-0.75, 0.75].forEach(legX => {
    const legGeo = new THREE.BoxGeometry(0.12, 0.45, 0.6);
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(legX, 0.225, 0);
    leg.castShadow = true;
    bench.add(leg);
  });

  // 設定長椅位置與朝向角度
  bench.position.set(x, 0, z);
  bench.rotation.y = rotationY;
  // 將長椅加入場景
  scene.add(bench);
}

// 建立路燈（使用圓柱燈柱、方塊底座與球體發光燈泡）
function createStreetLamp(x, z) {
  // 建立路燈群組
  const lamp = new THREE.Group();
  // 深灰金屬燈柱材質
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  // 溫暖黃色自發光燈罩材質
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,     // 自發光顏色
    emissiveIntensity: 0.8  // 發光強度
  });

  // 建立方塊底座
  const baseGeo = new THREE.BoxGeometry(0.45, 0.25, 0.45);
  const base = new THREE.Mesh(baseGeo, poleMat);
  base.position.y = 0.125;
  base.castShadow = true;
  lamp.add(base);

  // 建立細長圓柱燈柱
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.8, 8);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 1.4;
  pole.castShadow = true;
  lamp.add(pole);

  // 建立頂部球體燈泡
  const bulbGeo = new THREE.SphereGeometry(0.26, 12, 12);
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.position.y = 2.95;
  lamp.add(bulb);

  // 記錄燈泡材質，以便日落或夜晚自動點亮增強發光強度
  lampBulbs.push(bulbMat);

  // 設定路燈位置
  lamp.position.set(x, 0, z);
  // 將路燈加入場景
  scene.add(lamp);
}

// 在五座方形平台上配置所有的樹、長椅與路燈（避開通行路線與遊樂設施）
function populateProps() {
  // --- 1. 左後方平台 (中心 -11, -11) ---
  createLowPolyTree(-14.5, -14.5, false);
  createLowPolyTree(-14.5, -8.5, true);
  createLowPolyTree(-8.5, -14.5, false);
  createBench(-13.8, -12.0, Math.PI / 2);
  createStreetLamp(-7.2, -7.2);

  // --- 2. 右後方平台 (中心 11, -11) ---
  createLowPolyTree(14.5, -14.5, true);
  createLowPolyTree(14.5, -8.5, false);
  createLowPolyTree(8.5, -14.5, true);
  createBench(11.0, -14.5, 0);
  createStreetLamp(7.2, -7.2);

  // --- 3. 右前方平台 (中心 11, 11) ---
  createLowPolyTree(14.5, 14.5, false);
  createLowPolyTree(14.5, 8.5, true);
  createLowPolyTree(8.5, 14.5, false);
  createBench(14.5, 11.5, -Math.PI / 2);
  createStreetLamp(7.2, 7.2);

  // --- 4. 左前方平台 (中心 -11, 11) ---
  createLowPolyTree(-14.5, 14.5, true);
  createLowPolyTree(-14.5, 8.5, false);
  createLowPolyTree(-8.5, 14.5, true);
  createBench(-11.0, 14.5, Math.PI);
  createStreetLamp(-7.2, 7.2);

  // --- 5. 右側遊樂園平台 (中心 29, 0) ---
  createLowPolyTree(23.8, -5.2, false);
  createLowPolyTree(34.2, 5.2, true);
  createBench(29.0, -5.2, 0);
  createStreetLamp(23.8, 5.2);
  createStreetLamp(34.2, -5.2);
}

// 建立低多邊形行人模型（方塊身體 + 球體頭部 + 雙腳 + 可替換上衣/外套）
function createPedestrianMesh(shirtColor) {
  // 建立行人角色群組
  const person = new THREE.Group();
  // 衣服材質（存入 userData 以便隨季節/天氣更換穿著顏色）
  const bodyMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
  // 膚色頭部材質
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
  // 深色褲子材質
  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155 });

  // 建立方塊軀幹
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.25), bodyMat);
  torso.position.y = 0.65;
  torso.castShadow = true;
  person.add(torso);

  // 建立保暖外套/圍巾配件（天冷或下雨時顯示）
  const coatLayer = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.58, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 })
  );
  coatLayer.position.y = 0.66;
  coatLayer.visible = false;
  coatLayer.castShadow = true;
  person.add(coatLayer);

  // 建立球體頭部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), headMat);
  head.position.y = 1.12;
  head.castShadow = true;
  person.add(head);

  // 建立左腳方塊（存入 userData 以便走路動畫擺動）
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.16), legMat);
  leftLeg.position.set(-0.1, 0.2, 0);
  leftLeg.castShadow = true;
  person.add(leftLeg);

  // 建立右腳方塊
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.16), legMat);
  rightLeg.position.set(0.1, 0.2, 0);
  rightLeg.castShadow = true;
  person.add(rightLeg);

  // 將左右腳、上衣材質與保暖外套層存入 userData
  person.userData = { leftLeg, rightLeg, bodyMat, coatLayer };
  return person;
}

// 建立低多邊形腳踏車與騎士模型（圓柱車輪 + 方塊車架 + 騎士）
function createCyclistMesh(frameColor, shirtColor) {
  // 建立腳踏車與騎士群組
  const cyclist = new THREE.Group();
  // 車輪輪胎材質
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
  // 車架顏色材質
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor });
  // 騎士上衣材質
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor });
  // 騎士頭部材質
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a });

  // 建立扁平圓柱體作為前輪與後輪（旋轉 Z 軸 90 度使其直立）
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  // 後輪位置
  const backWheel = new THREE.Mesh(wheelGeo, wheelMat);
  backWheel.position.set(0, 0.28, -0.45);
  backWheel.castShadow = true;
  cyclist.add(backWheel);

  // 前輪位置
  const frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
  frontWheel.position.set(0, 0.28, 0.45);
  frontWheel.castShadow = true;
  cyclist.add(frontWheel);

  // 車身主樑方塊
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.9), frameMat);
  frame.position.set(0, 0.42, 0);
  frame.castShadow = true;
  cyclist.add(frame);

  // 龍頭把手方塊
  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), wheelMat);
  handlebar.position.set(0, 0.72, 0.38);
  cyclist.add(handlebar);

  // 騎士方塊身體（微向前傾）
  const riderBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.24), shirtMat);
  riderBody.position.set(0, 0.78, -0.08);
  riderBody.rotation.x = 0.25;
  riderBody.castShadow = true;
  cyclist.add(riderBody);

  // 騎士球體頭部
  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), headMat);
  riderHead.position.set(0, 1.2, 0.02);
  riderHead.castShadow = true;
  cyclist.add(riderHead);

  cyclist.userData = { shirtMat };
  return cyclist;
}

// 初始化所有會從起點移動到終點（含經由右側橋與遊樂園橋前往遊樂園玩）的路人與騎腳踏車的人
function createTravelers() {
  // 定義多條嚴格位於平台與橋梁上的點對點移動路徑（不會經過水面）
  const routes = [
    {
      // 騎腳踏車者 1：從平台1出發，經過後方橋梁騎到平台2
      mesh: createCyclistMesh(0xef4444, 0x3b82f6),
      start: new THREE.Vector3(-11, 0, -11),
      end: new THREE.Vector3(11, 0, -11),
      speed: 0.065,
      isCyclist: true,
      playsAtRides: false
    },
    {
      // 騎腳踏車者 2：從平台3出發，經過前方橋梁騎到平台4
      mesh: createCyclistMesh(0x10b981, 0xf97316),
      start: new THREE.Vector3(11, 0, 11),
      end: new THREE.Vector3(-11, 0, 11),
      speed: 0.06,
      isCyclist: true,
      playsAtRides: false
    },
    {
      // 走路路人 1：從右側橋中點 (11, 0) 走上遊樂園橋到遊樂園平台玩旋轉木馬
      mesh: createPedestrianMesh(0xec4899),
      start: new THREE.Vector3(11, 0, 0),
      end: new THREE.Vector3(29.0, 0, 3.2),
      speed: 0.035,
      isCyclist: false,
      playsAtRides: true
    },
    {
      // 走路路人 2：從平台2出發，沿右側橋走到中點 (11, 0) 轉入遊樂園橋去玩摩天輪
      mesh: createPedestrianMesh(0x8b5cf6),
      start: new THREE.Vector3(11, 0, -5),
      end: new THREE.Vector3(26.5, 0, -2.5),
      speed: 0.032,
      isCyclist: false,
      playsAtRides: true
    }
  ];

  // 將每個移動角色加入場景並記錄移動狀態資料
  routes.forEach(r => {
    // 確保起點與終點都落在可行走區域內
    const safeStart = clampToWalkableArea(r.start.x, r.start.z);
    const safeEnd = clampToWalkableArea(r.end.x, r.end.z);
    r.start.set(safeStart.x, 0, safeStart.z);
    r.end.set(safeEnd.x, 0, safeEnd.z);

    // 設定初始位置在起點
    r.mesh.position.copy(r.start);
    // 讓角色面向終點方向
    r.mesh.lookAt(r.end);
    // 加入場景
    scene.add(r.mesh);
    // 推入全域 travelers 陣列，加上往返方向狀態 forward 與玩樂計時
    travelers.push({
      mesh: r.mesh,
      start: r.start,
      end: r.end,
      speed: r.speed,
      isCyclist: r.isCyclist,
      playsAtRides: r.playsAtRides,
      forward: true,
      playTimer: 0,
      walkPhase: Math.random() * Math.PI * 2
    });
  });
}

// 每幀更新所有路人與騎士的座標、玩樂動作與動畫
function updateTravelers() {
  // 遍歷陣列中的每一位移動者
  travelers.forEach(t => {
    // 若路人正在遊樂設施旁玩樂，先原地開心跳躍一段時間再折返
    if (t.playTimer > 0) {
      t.playTimer--;
      t.walkPhase += 0.25;
      if (!t.isCyclist && t.mesh.userData.leftLeg) {
        t.mesh.userData.leftLeg.rotation.x = Math.sin(t.walkPhase) * 0.4;
        t.mesh.userData.rightLeg.rotation.x = -Math.sin(t.walkPhase) * 0.4;
        t.mesh.position.y = Math.abs(Math.sin(t.walkPhase)) * 0.14;
      }
      return;
    }

    // 根據目前是去程或回程決定目標點
    const target = t.forward ? t.end : t.start;
    // 計算當前位置指向目標點的方向向量
    const dir = new THREE.Vector3().subVectors(target, t.mesh.position);
    // 計算距離目標點還剩多遠
    const dist = dir.length();

    // 如果已經抵達目標點附近（小於單步移動距離）
    if (dist <= t.speed) {
      // 對齊目標點座標
      t.mesh.position.copy(target);
      // 若是前往遊樂園玩樂的路人且剛抵達終點，觸發玩樂跳躍計時
      if (t.playsAtRides && t.forward) {
        t.playTimer = 90;
      }
      // 反轉移動方向（準備折返走到另一端）
      t.forward = !t.forward;
      // 決定下一個新目標點並讓角色轉身朝向新目標
      const nextTarget = t.forward ? t.end : t.start;
      t.mesh.lookAt(nextTarget);
    } else {
      // 將方向向量單位化並乘上移動速度
      dir.normalize().multiplyScalar(t.speed);
      // 更新角色的世界座標並確保留在可行走平台/橋梁上
      const nextX = t.mesh.position.x + dir.x;
      const nextZ = t.mesh.position.z + dir.z;
      const safePos = clampToWalkableArea(nextX, nextZ);
      t.mesh.position.x = safePos.x;
      t.mesh.position.z = safePos.z;
    }

    // 累加動畫相位時間
    t.walkPhase += t.isCyclist ? 0.25 : 0.15;

    if (t.isCyclist) {
      // 騎腳踏車時車身產生細微的上下震動感
      t.mesh.position.y = Math.abs(Math.sin(t.walkPhase)) * 0.02;
    } else {
      // 走路路人擺動雙腳並產生微幅上下起伏
      const swing = Math.sin(t.walkPhase) * 0.5;
      t.mesh.userData.leftLeg.rotation.x = swing;
      t.mesh.userData.rightLeg.rotation.x = -swing;
      t.mesh.position.y = Math.abs(Math.sin(t.walkPhase)) * 0.04;
    }
  });
}

// 建立頭頂暱稱文字 Sprite 精靈物件
function createNicknameSprite(nickname) {
  // 建立離屏 2D Canvas 繪製暱稱牌
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  // 繪製圓角半透明深色底牌
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 10, 224, 44, 16);
  ctx.fill();

  // 繪製白色置中暱稱文字
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nickname, 128, 33);

  // 轉換為 Three.js 貼圖與 Sprite 精靈
  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(spriteMat);
  // 設定頭頂標籤的縮放大小與高度位置
  sprite.scale.set(2.2, 0.55, 1);
  sprite.position.set(0, 1.72, 0);
  return sprite;
}

// 建立隨行小寵物模型（低多邊形身體 + 頭部 + 耳朵 + 尾巴）
function createPetMesh() {
  // 建立寵物群組
  const pet = new THREE.Group();
  // 寵物毛色材質（暖橘色）
  const furMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, flatShading: true });
  // 寵物耳朵/尾巴深色材質
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, flatShading: true });

  // 寵物方塊身體
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.36), furMat);
  body.position.set(0, 0.16, 0);
  body.castShadow = true;
  pet.add(body);

  // 寵物球體頭部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), furMat);
  head.position.set(0, 0.32, 0.16);
  head.castShadow = true;
  pet.add(head);

  // 左右尖耳朵方塊
  [-0.09, 0.09].forEach(earX => {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.07), accentMat);
    ear.position.set(earX, 0.46, 0.16);
    ear.castShadow = true;
    pet.add(ear);
  });

  // 翹起的小尾巴方塊
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.07), accentMat);
  tail.position.set(0, 0.28, -0.2);
  tail.rotation.x = -0.5;
  tail.castShadow = true;
  pet.add(tail);

  return pet;
}

// 依目前 playerConfig 與季節/天氣組裝玩家角色模型
function buildPlayerMesh() {
  // 建立玩家角色群組
  const group = new THREE.Group();
  // 膚色材質
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
  // 褲子材質
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  // 根據上衣造型設定顏色與額外部件
  let shirtColor = 0x38bdf8; // 預設天空藍 T 恤
  if (playerConfig.shirtStyle === 'hoodie') shirtColor = 0xf472b6; // 衛衣粉紅色
  if (playerConfig.shirtStyle === 'jacket') shirtColor = 0x10b981; // 外套草綠色
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 });

  // 建立方塊軀幹
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.26), shirtMat);
  torso.position.y = 0.66;
  torso.castShadow = true;
  group.add(torso);

  // 若選擇「連帽衛衣」，在背後加上帽子方塊
  if (playerConfig.shirtStyle === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.16), shirtMat);
    hood.position.set(0, 0.92, -0.15);
    hood.castShadow = true;
    group.add(hood);
  }

  // 若選擇「立領外套」，在頸部加上立領環狀方塊
  if (playerConfig.shirtStyle === 'jacket') {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.1, 0.28), shirtMat);
    collar.position.set(0, 0.96, 0);
    collar.castShadow = true;
    group.add(collar);
  }

  // 建立球體頭部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 12), skinMat);
  head.position.y = 1.15;
  head.castShadow = true;
  group.add(head);

  // --- 身上飾品與首飾 ---
  if (playerConfig.accessory === 'necklace') {
    // 金色項鍊首飾
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 });
    const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 16), goldMat);
    necklace.rotation.x = Math.PI / 2;
    necklace.position.set(0, 0.94, 0.02);
    group.add(necklace);
  } else if (playerConfig.accessory === 'scarf') {
    // 粉橘圍巾飾品
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.8 });
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.3), scarfMat);
    scarf.position.set(0, 0.95, 0);
    scarf.castShadow = true;
    group.add(scarf);
  } else if (playerConfig.accessory === 'glasses') {
    // 圓框眼鏡飾品
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    [-0.075, 0.075].forEach(gx => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), frameMat);
      lens.position.set(gx, 1.16, 0.19);
      group.add(lens);
    });
  }

  // --- 包包類型 ---
  if (playerConfig.bagType === 'backpack') {
    // 雙肩後背包（位於背後 -Z 方向）
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.7 });
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), bagMat);
    backpack.position.set(0, 0.68, -0.21);
    backpack.castShadow = true;
    group.add(backpack);
  } else if (playerConfig.bagType === 'crossbody') {
    // 斜背側背包（位於側邊 +X 方向）
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 });
    const crossbody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.24), bagMat);
    crossbody.position.set(0.26, 0.58, 0.02);
    crossbody.castShadow = true;
    group.add(crossbody);
  }

  // 冬季或雨天自動為玩家加上保暖/防雨披肩層
  const weatherOverlay = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.58, 0.32),
    new THREE.MeshStandardMaterial({
      color: envConfig.weather === 'rainy' ? 0x3b82f6 : 0xe11d48,
      roughness: 0.75
    })
  );
  weatherOverlay.position.y = 0.66;
  weatherOverlay.visible = (envConfig.season === 'winter' || envConfig.weather === 'rainy');
  weatherOverlay.castShadow = true;
  group.add(weatherOverlay);

  // 建立左右雙腳方塊
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.16), pantsMat);
  leftLeg.position.set(-0.1, 0.2, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.16), pantsMat);
  rightLeg.position.set(0.1, 0.2, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // 加入頭頂玩家暱稱標籤
  const nicknameSprite = createNicknameSprite(playerConfig.nickname);
  group.add(nicknameSprite);

  // 將左右腳參考存入 userData 供走路動畫擺動
  group.userData = { leftLeg, rightLeg };
  return group;
}

// 重建玩家角色外觀（保留原本位置與目標點，並同步更新是否攜帶寵物）
function rebuildPlayerAppearance() {
  // 記錄目前位置並確保位於可行走區域內
  const rawPos = playerEntity ? playerEntity.mesh.position : new THREE.Vector3(-11, 0, 11);
  const safePos = clampToWalkableArea(rawPos.x, rawPos.z);
  const currentPos = new THREE.Vector3(safePos.x, 0, safePos.z);
  const currentRotY = playerEntity ? playerEntity.mesh.rotation.y : 0;

  // 移除舊的玩家角色模型
  if (playerEntity && playerEntity.mesh) {
    scene.remove(playerEntity.mesh);
  }
  // 移除舊的寵物模型
  if (playerEntity && playerEntity.petMesh) {
    scene.remove(playerEntity.petMesh);
  }

  // 建立新的玩家模型並還原位置與朝向
  const newMesh = buildPlayerMesh();
  newMesh.position.copy(currentPos);
  newMesh.rotation.y = currentRotY;
  scene.add(newMesh);

  // 若勾選攜帶寵物，建立並加入隨行寵物模型（也限制在可行走區內）
  let newPetMesh = null;
  if (playerConfig.hasPet) {
    newPetMesh = createPetMesh();
    const safePet = clampToWalkableArea(currentPos.x - 0.7, currentPos.z - 0.7);
    newPetMesh.position.set(safePet.x, 0, safePet.z);
    scene.add(newPetMesh);
  }

  // 更新全域玩家實體物件
  playerEntity = {
    mesh: newMesh,
    petMesh: newPetMesh,
    speed: 0.08
  };
}

// 初始化玩家角色與地面點擊目標光圈標記
function createPlayerCharacter() {
  // 建立地面目標點光圈標記（提示玩家點擊後角色要前往的位置）
  const ringGeo = new THREE.RingGeometry(0.25, 0.45, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  targetMarker = new THREE.Mesh(ringGeo, ringMat);
  targetMarker.rotation.x = -Math.PI / 2;
  targetMarker.position.y = 0.03;
  targetMarker.visible = false;
  scene.add(targetMarker);

  // 建立初始玩家角色
  rebuildPlayerAppearance();
}

// 設定玩家移動目標點並顯示落點光圈（若點在河上會自動吸附到最近的可行走平台或橋梁）
function setPlayerTarget(x, z) {
  // 確保目標點不會落在河上
  const safeTarget = clampToWalkableArea(x, z);

  // 設定玩家目標向量
  playerTargetPos = new THREE.Vector3(safeTarget.x, 0, safeTarget.z);

  // 更新並顯示地面落點標記
  if (targetMarker) {
    targetMarker.position.set(safeTarget.x, 0.03, safeTarget.z);
    targetMarker.visible = true;
  }
}

// 檢查玩家是否靠近遊樂設施互動點，若靠近則做出開心玩樂跳躍動作
function isNearAmusementRide(pos) {
  for (let i = 0; i < AMUSEMENT_SPOTS.length; i++) {
    const spot = AMUSEMENT_SPOTS[i];
    const dx = pos.x - spot.x;
    const dz = pos.z - spot.z;
    if (dx * dx + dz * dz < 4.5) {
      return true;
    }
  }
  return false;
}

// 每幀更新玩家角色與隨行寵物的移動與動畫
function updatePlayerMovement() {
  // 同步更新遊樂設施動畫
  updateAmusementRides();

  // 若玩家尚未建立則跳過
  if (!playerEntity || !playerEntity.mesh) return;

  const mesh = playerEntity.mesh;
  const speed = playerEntity.speed;
  let isMoving = false;

  // 若有設定移動目標點，計算並向目標點移動
  if (playerTargetPos) {
    const dir = new THREE.Vector3().subVectors(playerTargetPos, mesh.position);
    dir.y = 0;
    const dist = dir.length();

    if (dist <= speed) {
      // 抵達目標點後對齊並清除目標點與隱藏落點光圈
      const safeEnd = clampToWalkableArea(playerTargetPos.x, playerTargetPos.z);
      mesh.position.x = safeEnd.x;
      mesh.position.z = safeEnd.z;
      playerTargetPos = null;
      if (targetMarker) targetMarker.visible = false;
    } else {
      // 朝目標點方向移動並轉向，且限制每一步都在可行走平台/橋梁上
      dir.normalize();
      const candX = mesh.position.x + dir.x * speed;
      const candZ = mesh.position.z + dir.z * speed;
      const safeStep = clampToWalkableArea(candX, candZ);
      mesh.position.x = safeStep.x;
      mesh.position.z = safeStep.z;

      const lookTarget = new THREE.Vector3(
        playerTargetPos.x,
        mesh.position.y,
        playerTargetPos.z
      );
      mesh.lookAt(lookTarget);
      isMoving = true;
    }
  }

  // 移動時擺動雙腳；停在遊樂設施旁時開心跳躍；靜止時雙腳歸位
  if (isMoving) {
    playerWalkPhase += 0.2;
    const swing = Math.sin(playerWalkPhase) * 0.55;
    mesh.userData.leftLeg.rotation.x = swing;
    mesh.userData.rightLeg.rotation.x = -swing;
    mesh.position.y = Math.abs(Math.sin(playerWalkPhase)) * 0.04;
  } else if (isNearAmusementRide(mesh.position)) {
    playerWalkPhase += 0.22;
    mesh.userData.leftLeg.rotation.x = Math.sin(playerWalkPhase) * 0.35;
    mesh.userData.rightLeg.rotation.x = -Math.sin(playerWalkPhase) * 0.35;
    mesh.position.y = Math.abs(Math.sin(playerWalkPhase)) * 0.16;
  } else {
    mesh.userData.leftLeg.rotation.x = 0;
    mesh.userData.rightLeg.rotation.x = 0;
    mesh.position.y = 0;
  }

  // 若有攜帶寵物，讓寵物跟隨在玩家後方側邊並同步移動（同樣限制在可行走區內）
  if (playerEntity.petMesh && playerConfig.hasPet) {
    const pet = playerEntity.petMesh;
    // 計算玩家後方偏左的跟隨位置
    const backOffset = new THREE.Vector3(-0.75, 0, -0.75).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      mesh.rotation.y
    );
    const rawDesired = mesh.position.clone().add(backOffset);
    const safeDesired = clampToWalkableArea(rawDesired.x, rawDesired.z);
    const desiredPetPos = new THREE.Vector3(safeDesired.x, 0, safeDesired.z);

    const petDir = new THREE.Vector3().subVectors(desiredPetPos, pet.position);
    petDir.y = 0;
    const petDist = petDir.length();

    if (petDist > 0.15) {
      petDir.normalize();
      const candPetX = pet.position.x + petDir.x * Math.min(speed * 0.95, petDist);
      const candPetZ = pet.position.z + petDir.z * Math.min(speed * 0.95, petDist);
      const safePetPos = clampToWalkableArea(candPetX, candPetZ);
      pet.position.x = safePetPos.x;
      pet.position.z = safePetPos.z;
      pet.lookAt(mesh.position.x, mesh.position.y, mesh.position.z);
      pet.position.y = Math.abs(Math.sin(playerWalkPhase * 1.3)) * 0.05;
    } else {
      pet.position.y = 0;
    }
  }
}

// 根據時間（0~24 小時）與天氣更新日出日落光影、天空顏色與路燈亮度
function updateSunAndLighting(timeOfDay, weather) {
  if (!dirLightRef || !hemiLightRef) return;

  // 將 0~24 小時映射為太陽/月光運行角度（6:00 日出、12:00 正午、18:00 日落）
  const dayProgress = (timeOfDay - 6) / 24;
  const sunAngle = dayProgress * Math.PI * 2;

  // 計算光源在 3D 空間中的位置，模擬東升西落
  const orbitRadius = 48;
  const lightX = Math.cos(sunAngle) * orbitRadius;
  const lightY = Math.max(-10, Math.sin(sunAngle) * orbitRadius);
  const lightZ = 22;
  dirLightRef.position.set(lightX, lightY, lightZ);

  // 判斷目前是日出/日落暮色時段（5~7.5 或 16.5~19）或夜晚
  const isDawnOrDusk =
    (timeOfDay >= 5 && timeOfDay <= 7.5) ||
    (timeOfDay >= 16.5 && timeOfDay <= 19);
  const isNight = timeOfDay < 5.5 || timeOfDay > 18.5;

  // 決定天空底色、霧氣顏色與光源色調
  let skyHex = 0xdbeeff;
  let dirColorHex = 0xfff5e4;
  let dirIntensity = 0.85;
  let hemiIntensity = 0.65;

  if (isNight) {
    // 夜晚：深藍夜空與柔和月光
    skyHex = 0x1e293b;
    dirColorHex = 0x93c5fd;
    dirIntensity = 0.35;
    hemiIntensity = 0.35;
  } else if (isDawnOrDusk) {
    // 日出／日落：暖橘粉紫暮色天空與暖金斜射光
    skyHex = 0xfdba74;
    dirColorHex = 0xfb923c;
    dirIntensity = 0.75;
    hemiIntensity = 0.55;
  }

  // 若為雨天或多雲，調暗天空與光線強度
  if (weather === 'rainy') {
    skyHex = isNight ? 0x0f172a : 0x64748b;
    dirIntensity *= 0.45;
  } else if (weather === 'cloudy') {
    skyHex = isNight ? 0x1e293b : 0x94a3b8;
    dirIntensity *= 0.65;
  } else if (weather === 'snowy') {
    skyHex = isNight ? 0x1e293b : 0xe2e8f0;
    dirIntensity *= 0.7;
  }

  // 套用天空背景色與霧氣色
  scene.background = new THREE.Color(skyHex);
  if (scene.fog) {
    scene.fog.color.setHex(skyHex);
  }

  // 套用平行光與半球光色調與強度
  dirLightRef.color.setHex(dirColorHex);
  dirLightRef.intensity = dirIntensity;
  hemiLightRef.intensity = hemiIntensity;

  // 日落或夜晚（或雨雪天）自動點亮路燈燈泡
  const shouldLightLamps = isNight || isDawnOrDusk || weather === 'rainy';
  lampBulbs.forEach(bulbMat => {
    bulbMat.emissiveIntensity = shouldLightLamps ? 1.4 : 0.35;
  });
}

// 根據季節與天氣更新平台上的樹木多面體顏色與樹冠大小
function updateTreesBySeasonAndWeather(season, weather) {
  // 定義四季樹冠色票（一般樹與原本的紫色樹）
  const seasonPalettes = {
    spring: {
      normal: [0x86efac, 0x4ade80, 0xf9a8d4], // 春天嫩綠帶點櫻花粉
      purple: [0xd8b4fe, 0xc084fc, 0xf472b6],
      scale: 1.0
    },
    summer: {
      normal: [0x22c55e, 0x16a34a, 0x4ade80], // 夏天濃綠茂密
      purple: [0xa855f7, 0x9333ea, 0xc084fc],
      scale: 1.12
    },
    autumn: {
      normal: [0xf97316, 0xeab308, 0xef4444], // 秋天楓紅與金黃
      purple: [0xc084fc, 0xf59e0b, 0xe879f9],
      scale: 0.95
    },
    winter: {
      normal: [0xe2e8f0, 0xcbd5e1, 0x94a3b8], // 冬天銀白覆雪與冷灰綠
      purple: [0xe9d5ff, 0xcbd5e1, 0xa855f7],
      scale: 0.85
    }
  };

  const palette = seasonPalettes[season] || seasonPalettes.spring;

  // 更新每一棵樹的三顆多面體葉片顏色與縮放比例
  createdTrees.forEach(treeObj => {
    const colors = treeObj.isPurple ? palette.purple : palette.normal;
    treeObj.leaves.forEach((leafItem, idx) => {
      // 若正在下雪，葉片頂部呈現雪白；否則套用季節色票
      const targetHex = weather === 'snowy' ? 0xf8fafc : colors[idx % colors.length];
      leafItem.mesh.material.color.setHex(targetHex);
      leafItem.mesh.scale.setScalar(palette.scale);
    });
  });
}

// 根據季節與天氣調整路人與腳踏車騎士的穿著顏色與保暖外套
function updateTravelerWardrobe(season, weather) {
  const coldOrWet = (season === 'winter' || season === 'autumn' || weather === 'rainy' || weather === 'snowy');

  travelers.forEach(t => {
    if (t.isCyclist) {
      // 騎士上衣依季節/天氣切換色調
      const riderHex = coldOrWet ? 0xf59e0b : 0x3b82f6;
      if (t.mesh.userData && t.mesh.userData.shirtMat) {
        t.mesh.userData.shirtMat.color.setHex(riderHex);
      }
    } else {
      // 走路路人依季節/天氣切換上衣顏色與是否穿上保暖外套層
      const walkHex = coldOrWet ? 0x6366f1 : 0xec4899;
      if (t.mesh.userData && t.mesh.userData.bodyMat) {
        t.mesh.userData.bodyMat.color.setHex(walkHex);
      }
      if (t.mesh.userData && t.mesh.userData.coatLayer) {
        t.mesh.userData.coatLayer.visible = coldOrWet;
      }
    }
  });
}

// 建立或更新雨滴／雪花天氣粒子系統
function rebuildWeatherParticles(weather) {
  // 若已有舊粒子先從場景移除
  if (weatherPoints) {
    scene.remove(weatherPoints);
    weatherPoints = null;
  }

  // 晴天與多雲不需要雨雪粒子
  if (weather !== 'rainy' && weather !== 'snowy') return;

  const count = 450;
  const positions = new Float32Array(count * 3);

  // 隨機散布在各平台上方的空中區域
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 68 + 6;
    positions[i * 3 + 1] = Math.random() * 24 + 1;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: weather === 'rainy' ? 0xbae6fd : 0xffffff,
    size: weather === 'rainy' ? 0.18 : 0.32,
    transparent: true,
    opacity: 0.85
  });

  weatherPoints = new THREE.Points(geo, mat);
  scene.add(weatherPoints);
}

// 每幀更新雨滴或雪花下落動畫
function updateWeatherParticles() {
  if (!weatherPoints) return;

  const posAttr = weatherPoints.geometry.getAttribute('position');
  const isRain = currentWeatherType === 'rainy';
  const fallSpeed = isRain ? 0.35 : 0.08;

  for (let i = 0; i < posAttr.count; i++) {
    let y = posAttr.getY(i) - fallSpeed;
    // 雪花加入左右微幅飄移
    if (!isRain) {
      let x = posAttr.getX(i) + Math.sin(performance.now() * 0.002 + i) * 0.015;
      posAttr.setX(i, x);
    }
    // 落到地面以下時回到上方重新落下
    if (y < 0) {
      y = 24;
    }
    posAttr.setY(i, y);
  }
  posAttr.needsUpdate = true;
}

// 對外提供的主函式：同步更新日出日落光影、植物、人物穿著與天氣粒子
function updateEnvironment(env) {
  currentWeatherType = env.weather;
  // 1. 更新日出日落光源角度、天空顏色與路燈亮度
  updateSunAndLighting(env.timeOfDay, env.weather);
  // 2. 更新植物多面體顏色與季節大小
  updateTreesBySeasonAndWeather(env.season, env.weather);
  // 3. 更新路人與騎士穿著
  updateTravelerWardrobe(env.season, env.weather);
  // 4. 若天氣型別改變，重建雨滴或雪花粒子
  rebuildWeatherParticles(env.weather);
  // 5. 若玩家角色已建立，同步更新玩家防寒/防雨穿著
  if (playerEntity) {
    rebuildPlayerAppearance();
  }
}