// 宣告全域變數儲存 Three.js 的場景、攝影機與渲染器
let scene, camera, renderer;
// 宣告視角大小變數（透過滾輪改變此數值來控制攝影機遠近縮放）
let viewSize = 35;
// 宣告水平旋轉角度（弧度制，初始 45 度配合右上方斜俯視）
let yawAngle = THREE.MathUtils.degToRad(45);
// 宣告垂直仰角（弧度制，初始約 41.25 度，介於 15 度到 50 度之間）
let pitchAngle = 0.72;
// 宣告上一個滑鼠座標（用於計算每幀拖曳旋轉的位移量）
let lastMouseX = 0;
let lastMouseY = 0;
// 宣告是否正在拖曳旋轉視角的布林旗標
let isRotating = false;
// 宣告是否發生過拖曳位移的旗標（用來區分「拖曳旋轉」與「單純點擊移動」）
let hasDragged = false;
// 宣告儲存所有會移動的路人與腳踏車騎士陣列
let travelers = [];

// 宣告環境狀態物件（季節、時間小時數 0~24、天氣）
let envConfig = {
  season: 'spring',  // 季節：'spring' | 'summer' | 'autumn' | 'winter'
  timeOfDay: 10.5,   // 時間（0~24 小時，支援小數，例如 6.5 為日出、18.0 為日落）
  weather: 'sunny'   // 天氣：'sunny' | 'cloudy' | 'rainy' | 'snowy'
};

// 宣告玩家自訂設定狀態物件
let playerConfig = {
  nickname: '旅人小喵',      // 玩家暱稱
  shirtStyle: 'tshirt',     // 上衣造型：'tshirt' | 'hoodie' | 'jacket'
  accessory: 'none',        // 身上飾品與首飾：'none' | 'necklace' | 'scarf' | 'glasses'
  bagType: 'none',          // 包包類型：'none' | 'backpack' | 'crossbody'
  hasPet: true              // 是否帶著寵物：true | false
};

// 宣告光線投射器與滑鼠標準化裝置座標（用於滑鼠點擊偵測 3D 位置）
let raycaster = new THREE.Raycaster();
let pointerNDC = new THREE.Vector2();

// p5.js 的初始化函式，程式開始時執行一次
function setup() {
  // 建立一個不顯示的 p5 2D 畫布（實際畫面交由 Three.js 的 WebGL 渲染）
  noCanvas();

  // 初始化 Three.js 場景物件
  scene = new THREE.Scene();
  // 設定場景背景顏色為柔和的淡天空藍
  scene.background = new THREE.Color(0xdbeeff);
  // 加入淡藍色霧氣效果，增加遠景的空間層次感
  scene.fog = new THREE.FogExp2(0xdbeeff, 0.008);

  // 計算當前視窗的長寬比
  let aspect = windowWidth / windowHeight;
  // 建立透視攝影機（視角 45 度、長寬比、近裁面 0.1、遠裁面 1000）
  camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000);
  // 呼叫函式根據 viewSize、yawAngle 與 pitchAngle 設定攝影機位置
  updateCameraPosition();

  // 建立 WebGL 渲染器並開啟抗鋸齒功能讓低多邊形邊緣更平滑
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器輸出尺寸為整個瀏覽器視窗大小
  renderer.setSize(windowWidth, windowHeight);
  // 開啟陰影貼圖渲染功能
  renderer.shadowMap.enabled = true;
  // 設定陰影貼圖類型為柔和陰影（PCFSoftShadowMap）
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 將 Three.js 產生的畫布元素加入到網頁的 body 中
  document.body.appendChild(renderer.domElement);

  // 呼叫 scene.js 中的函式，建立燈光、水面、平台、橋梁、植物、路人與玩家角色
  buildWorld();
  // 建立控制面板 UI（角色設定 + 季節／時間／天氣）
  createControlPanelUI();
  // 套用初始環境設定（日出日落光影、植物外觀與人物穿著）
  applyEnvironmentChanges();
}

// p5.js 的持續繪圖迴圈，每秒執行約 60 次
function draw() {
  // 更新所有走路路人與騎腳踏車者的移動位置
  updateTravelers();
  // 更新玩家角色與寵物的移動位置與動畫
  updatePlayerMovement();
  // 更新雨滴或雪花天氣粒子動畫
  updateWeatherParticles();
  // 使用渲染器將場景透過攝影機繪製出來
  renderer.render(scene, camera);
}

// 檢查滑鼠目前是否位於控制面板上方（避免點擊 UI 時誤觸 3D 場景）
function isMouseOverUI() {
  // 取得控制面板 DOM 元素
  const panel = document.getElementById('world-control-panel');
  // 若面板尚未建立則回傳 false
  if (!panel) return false;
  // 取得面板在視窗中的矩形邊界
  const rect = panel.getBoundingClientRect();
  // 判斷滑鼠座標是否落在面板矩形範圍內
  return (
    mouseX >= rect.left &&
    mouseX <= rect.right &&
    mouseY >= rect.top &&
    mouseY <= rect.bottom
  );
}

// 使用球面座標公式，根據 viewSize、yawAngle 與 pitchAngle 更新攝影機位置
function updateCameraPosition() {
  // 根據 viewSize 換算攝影機距離原點的半徑長度
  let radius = viewSize * 1.45;
  // 計算水平面上的投影半徑（仰角越大，水平半徑越小）
  let horizDist = radius * Math.cos(pitchAngle);

  // 計算攝影機在 3D 空間中的 X、Y、Z 座標
  let camX = horizDist * Math.sin(yawAngle);
  let camY = radius * Math.sin(pitchAngle);
  let camZ = horizDist * Math.cos(yawAngle);

  // 套用攝影機座標
  camera.position.set(camX, camY, camZ);
  // 讓攝影機鏡頭永遠朝向世界座標原點 (0, 0, 0)
  camera.lookAt(0, 0, 0);
}

// p5.js 滑鼠按下事件：準備旋轉視角或點擊移動玩家
function mousePressed() {
  // 若滑鼠點在控制面板上，不觸發 3D 場景操作
  if (isMouseOverUI()) return;

  // 標記目前進入旋轉拖曳狀態
  isRotating = true;
  // 重置本次按壓是否發生拖曳位移
  hasDragged = false;
  // 記錄按下滑鼠時的初始 X 座標
  lastMouseX = mouseX;
  // 記錄按下滑鼠時的初始 Y 座標
  lastMouseY = mouseY;
}

// p5.js 滑鼠拖曳事件：根據滑鼠位移更新水平方位角與垂直仰角
function mouseDragged() {
  // 若不在旋轉狀態或點在 UI 上則直接返回
  if (!isRotating || isMouseOverUI()) return;

  // 計算水平與垂直方向的滑鼠移動差值
  let dx = mouseX - lastMouseX;
  let dy = mouseY - lastMouseY;
  // 只要移動超過 3 像素就視為拖曳旋轉，而非單純點擊
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
    hasDragged = true;
  }

  // 更新上一次的滑鼠座標
  lastMouseX = mouseX;
  lastMouseY = mouseY;

  // 設定旋轉靈敏度
  let rotateSpeed = 0.008;

  // 往左/右拖曳滑鼠改變水平旋轉角度（yawAngle）
  yawAngle -= dx * rotateSpeed;
  // 往上/下拖曳滑鼠改變垂直仰角（pitchAngle）
  pitchAngle += dy * rotateSpeed;

  // 將 15 度與 50 度轉換為弧度作為上下限
  let minPitch = THREE.MathUtils.degToRad(15);
  let maxPitch = THREE.MathUtils.degToRad(50);
  // 限制垂直仰角嚴格落在 15 度到 50 度之間
  pitchAngle = constrain(pitchAngle, minPitch, maxPitch);

  // 重新計算並更新攝影機位置
  updateCameraPosition();
}

// p5.js 滑鼠放開事件：若為單純點擊則將玩家移動到點擊的地點
function mouseReleased() {
  // 若點在 UI 上則直接結束
  if (isMouseOverUI()) {
    isRotating = false;
    return;
  }

  // 如果沒有明顯拖曳，代表玩家是「滑鼠按下」想讓角色移動到該地點
  if (isRotating && !hasDragged) {
    movePlayerToMouseClick();
  }

  // 結束旋轉拖曳狀態
  isRotating = false;
}

// 透過 Raycaster 計算滑鼠點擊在 Y = 0 平台/橋梁平面上的 3D 座標並移動玩家
function movePlayerToMouseClick() {
  // 將 p5 滑鼠座標轉換為 Three.js 標準化裝置座標（範圍 -1 到 +1）
  pointerNDC.x = (mouseX / windowWidth) * 2 - 1;
  pointerNDC.y = -(mouseY / windowHeight) * 2 + 1;

  // 從攝影機位置沿著滑鼠點擊方向發射射線
  raycaster.setFromCamera(pointerNDC, camera);

  // 建立 Y = 0 的水平地面平面（法向量朝上 +Y）
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  // 宣告向量儲存射線與地面的交點
  const hitPoint = new THREE.Vector3();

  // 計算射線與 Y = 0 平面的交點
  if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
    // 呼叫 scene.js 的函式，設定玩家目標點並顯示落點標記
    setPlayerTarget(hitPoint.x, hitPoint.z);
  }
}

// p5.js 內建的滑鼠滾輪事件監聽函式
function mouseWheel(event) {
  // 若滾輪在控制面板上捲動，允許面板正常捲動而不縮放場景
  if (isMouseOverUI()) return true;

  // 根據滾輪滾動的方向與幅度增減 viewSize
  viewSize += event.delta * 0.02;
  // 限制 viewSize 的最小與最大值，避免縮放過近穿模或過遠看不見
  viewSize = constrain(viewSize, 15, 75);
  // 重新計算並更新攝影機位置
  updateCameraPosition();
  // 回傳 false 防止網頁出現預設的捲動行為
  return false;
}

// p5.js 內建的瀏覽器視窗大小改變事件監聽函式
function windowResized() {
  // 更新攝影機的長寬比以符合新的視窗尺寸
  camera.aspect = windowWidth / windowHeight;
  // 套用攝影機投影矩陣的變更
  camera.updateProjectionMatrix();
  // 重新調整渲染器畫布大小
  renderer.setSize(windowWidth, windowHeight);
}

// 格式化小時數（例如 6.5 -> "06:30"）供時間標籤顯示
function formatHourLabel(hourFloat) {
  let hrs = Math.floor(hourFloat) % 24;
  let mins = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  let hh = String(hrs).padStart(2, '0');
  let mm = String(mins).padStart(2, '0');
  return `${hh}:${mm}`;
}

// 統一觸發環境更新（日出日落光影、植物外觀、人物穿著與天氣粒子）
function applyEnvironmentChanges() {
  // 呼叫 scene.js 的環境更新函式
  updateEnvironment(envConfig);
}

// 建立整合控制面板（角色設定 + 季節／時間／天氣）
function createControlPanelUI() {
  // 建立浮動控制面板容器
  const panel = document.createElement('div');
  panel.id = 'world-control-panel';
  // 設定面板樣式為半透明柔和卡片，固定在畫面左上角並支援垂直捲動
  panel.style.cssText = `
    position: fixed;
    top: 16px;
    left: 16px;
    width: 262px;
    max-height: calc(100vh - 32px);
    overflow-y: auto;
    padding: 14px;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(8px);
    border-radius: 14px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
    font-family: sans-serif;
    font-size: 13px;
    color: #1e293b;
    z-index: 100;
  `;

  // 寫入控制面板的 HTML 結構
  panel.innerHTML = `
    <div style="font-weight:700;font-size:15px;margin-bottom:8px;">環境設定（日出日落／天氣／季節）</div>

    <label style="display:block;margin-bottom:4px;font-weight:600;">季節</label>
    <select id="select-season" style="width:100%;padding:6px 8px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;">
      <option value="spring" selected>春季（粉嫩新綠）</option>
      <option value="summer">夏季（濃綠盛夏）</option>
      <option value="autumn">秋季（楓紅暖橘）</option>
      <option value="winter">冬季（銀白覆雪）</option>
    </select>

    <label style="display:flex;justify-content:space-between;margin-bottom:4px;font-weight:600;">
      <span>時間（日出／日落）</span>
      <span id="label-time">${formatHourLabel(envConfig.timeOfDay)}</span>
    </label>
    <input id="slider-time" type="range" min="0" max="24" step="0.25" value="${envConfig.timeOfDay}"
      style="width:100%;margin-bottom:10px;cursor:pointer;" />

    <label style="display:block;margin-bottom:4px;font-weight:600;">天氣</label>
    <select id="select-weather" style="width:100%;padding:6px 8px;margin-bottom:12px;border:1px solid #cbd5e1;border-radius:8px;">
      <option value="sunny" selected>晴天</option>
      <option value="cloudy">多雲</option>
      <option value="rainy">雨天</option>
      <option value="snowy">雪天</option>
    </select>

    <hr style="border:none;border-top:1px solid #e2e8f0;margin:10px 0;" />

    <div style="font-weight:700;font-size:15px;margin-bottom:8px;">角色設定（點擊場景移動）</div>
    <label style="display:block;margin-bottom:4px;font-weight:600;">玩家暱稱</label>
    <input id="input-nickname" type="text" maxlength="12" value="${playerConfig.nickname}"
      style="width:100%;box-sizing:border-box;padding:6px 8px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;" />

    <label style="display:block;margin-bottom:4px;font-weight:600;">上衣造型</label>
    <select id="select-shirt" style="width:100%;padding:6px 8px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;">
      <option value="tshirt" selected>休閒短袖 T 恤</option>
      <option value="hoodie">連帽衛衣（附帽子）</option>
      <option value="jacket">立領外套</option>
    </select>

    <label style="display:block;margin-bottom:4px;font-weight:600;">身上飾品與首飾</label>
    <select id="select-accessory" style="width:100%;padding:6px 8px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;">
      <option value="none" selected>無</option>
      <option value="necklace">金色項鍊首飾</option>
      <option value="scarf">粉橘圍巾飾品</option>
      <option value="glasses">圓框眼鏡飾品</option>
    </select>

    <label style="display:block;margin-bottom:4px;font-weight:600;">包包類型</label>
    <select id="select-bag" style="width:100%;padding:6px 8px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;">
      <option value="none" selected>不背包包</option>
      <option value="backpack">雙肩後背包</option>
      <option value="crossbody">斜背側背包</option>
    </select>

    <label style="display:flex;align-items:center;gap:6px;font-weight:600;cursor:pointer;">
      <input id="check-pet" type="checkbox" ${playerConfig.hasPet ? 'checked' : ''} />
      <span>攜帶隨行小寵物</span>
    </label>
  `;

  // 將控制面板加入網頁 body
  document.body.appendChild(panel);

  // 監聽季節變更
  document.getElementById('select-season').addEventListener('change', e => {
    envConfig.season = e.target.value;
    applyEnvironmentChanges();
  });

  // 監聽時間滑桿變更，即時更新時間顯示與日出日落光影
  document.getElementById('slider-time').addEventListener('input', e => {
    envConfig.timeOfDay = parseFloat(e.target.value);
    document.getElementById('label-time').textContent = formatHourLabel(envConfig.timeOfDay);
    applyEnvironmentChanges();
  });

  // 監聽天氣變更
  document.getElementById('select-weather').addEventListener('change', e => {
    envConfig.weather = e.target.value;
    applyEnvironmentChanges();
  });

  // 監聽暱稱輸入框變更，即時更新角色頭頂暱稱
  document.getElementById('input-nickname').addEventListener('input', e => {
    playerConfig.nickname = e.target.value.trim() || '旅人';
    rebuildPlayerAppearance();
  });

  // 監聽上衣造型下拉選單變更
  document.getElementById('select-shirt').addEventListener('change', e => {
    playerConfig.shirtStyle = e.target.value;
    rebuildPlayerAppearance();
  });

  // 監聽飾品與首飾下拉選單變更
  document.getElementById('select-accessory').addEventListener('change', e => {
    playerConfig.accessory = e.target.value;
    rebuildPlayerAppearance();
  });

  // 監聽包包類型下拉選單變更
  document.getElementById('select-bag').addEventListener('change', e => {
    playerConfig.bagType = e.target.value;
    rebuildPlayerAppearance();
  });

  // 監聽是否帶著寵物核取方塊變更
  document.getElementById('check-pet').addEventListener('change', e => {
    playerConfig.hasPet = e.target.checked;
    rebuildPlayerAppearance();
  });
}