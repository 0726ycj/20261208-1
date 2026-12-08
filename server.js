// 引入 Node.js 內建的 http 模組，用來建立 HTTP 伺服器
const http = require('http');
// 引入 express 模組，用來提供靜態網頁與路由處理
const express = require('express');
// 引入 socket.io 的 Server 類別，用來建立即時雙向連線
const { Server } = require('socket.io');

// 建立 Express 應用程式實例
const app = express();
// 將 Express 應用程式包裝進 HTTP 伺服器，讓 HTTP 與 Socket.IO 共用同一埠號
const server = http.createServer(app);

// 從環境變數讀取 PORT，若未設定則預設使用 3000
const PORT = process.env.PORT || 3000;
// 從環境變數讀取 TEACHER_KEY 作為老師重置遊戲的密碼，若未設定則預設為 'teacher123'
const TEACHER_KEY = process.env.TEACHER_KEY || 'teacher123';
// 從環境變數讀取 ALLOW_ORIGIN 作為允許跨網域連線的來源（例如 GitHub Pages 網址），預設為 '*'
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || '*';

// 使用 Express 中介軟體提供 public 資料夾內的靜態網頁檔案
app.use(express.static('public'));

// 建立 Socket.IO 伺服器實例並設定跨網域（CORS）允許的來源
const io = new Server(server, {
  // 設定 CORS 規則
  cors: {
    // 若 ALLOW_ORIGIN 包含逗號則拆分為陣列，否則直接使用該字串
    origin: ALLOW_ORIGIN.includes(',') ? ALLOW_ORIGIN.split(',').map((item) => item.trim()) : ALLOW_ORIGIN,
    // 允許的 HTTP 方法
    methods: ['GET', 'POST']
  }
});

// 建立記憶體物件，存放目前所有在線玩家資料（以 socket.id 為鍵）
const players = {};
// 建立記憶體陣列，存放六題全對玩家的完成紀錄與排行榜
let leaderboard = [];
// 記錄本局遊戲開始的伺服器時間戳記（毫秒）
let roundStartTime = Date.now();

// 定義數值範圍檢查函式：確保傳入值為有限數字，並限制在 [min, max] 區間內
function clampNumber(value, min, max, fallback) {
  // 若不是 number 型別或不是有限數值，回傳預設值 fallback
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    // 回傳預設值
    return fallback;
  }
  // 將數值限制在 min 與 max 之間後回傳
  return Math.max(min, Math.min(max, value));
}

// 定義暱稱清理與長度限制函式：去除前後空白，最多保留 12 個字元
function sanitizeNickname(nickname) {
  // 若暱稱不是字串，回傳預設名稱
  if (typeof nickname !== 'string') {
    // 回傳預設暱稱
    return '玩家';
  }
  // 去除暱稱前後多餘的空白字元
  const trimmed = nickname.trim();
  // 若去除空白後為空字串，回傳預設暱稱
  if (trimmed.length === 0) {
    // 回傳預設暱稱
    return '玩家';
  }
  // 使用 Array.from 正確計算字元數（含中文字與表情符號），並截取前 12 個字
  return Array.from(trimmed).slice(0, 12).join('');
}

// 定義排行榜排序與廣播函式：依完成時間排序並向所有連線端發送 'rank'
function broadcastRank() {
  // 依照伺服器記錄的完成時間戳記由小到大排序（越早完成排越前面）
  leaderboard.sort((a, b) => a.finishTime - b.finishTime);
  // 格式化排行榜資料並加上名次（1 開始）
  const rankPayload = leaderboard.map((entry, index) => ({
    // 名次
    rank: index + 1,
    // 玩家 socket ID
    id: entry.id,
    // 玩家暱稱
    nickname: entry.nickname,
    // 角色編號
    characterId: entry.characterId,
    // 第一次就答對的題數
    firstTryCorrect: entry.firstTryCorrect,
    // 總用時（秒，四捨五入到小數點後兩位）
    elapsedSec: Number(((entry.finishTime - roundStartTime) / 1000).toFixed(2)),
    // 伺服器記錄的完成時間戳記
    finishTime: entry.finishTime
  }));
  // 廣播 'rank' 事件給所有已連線的客戶端
  io.emit('rank', rankPayload);
}

// 監聽新的 Socket.IO 客戶端連線
io.on('connection', (socket) => {
  // 在伺服器主控台印出新玩家連線訊息
  console.log(`玩家連線: ${socket.id}`);

  // 玩家剛連線時，先發送目前記憶體中的排行榜給該玩家
  socket.emit(
    'rank',
    leaderboard.map((entry, index) => ({
      // 名次
      rank: index + 1,
      // 玩家 socket ID
      id: entry.id,
      // 玩家暱稱
      nickname: entry.nickname,
      // 角色編號
      characterId: entry.characterId,
      // 第一次就答對的題數
      firstTryCorrect: entry.firstTryCorrect,
      // 總用時（秒）
      elapsedSec: Number(((entry.finishTime - roundStartTime) / 1000).toFixed(2)),
      // 伺服器記錄的完成時間戳記
      finishTime: entry.finishTime
    }))
  );

  // 監聽玩家送出的 'join' 事件（暱稱、角色編號）
  socket.on('join', (data) => {
    // 確保 data 為物件，避免存取屬性時發生錯誤
    const payload = data && typeof data === 'object' ? data : {};
    // 檢查並限制暱稱最多 12 個字
    const nickname = sanitizeNickname(payload.nickname);
    // 檢查並限制角色編號範圍（0 到 99 的整數，預設 0）
    const characterId = Math.floor(clampNumber(payload.characterId, 0, 99, 0));

    // 在記憶體中建立或更新該玩家的狀態資料
    players[socket.id] = {
      // 玩家 ID
      id: socket.id,
      // 玩家暱稱
      nickname,
      // 角色編號
      characterId,
      // 初始 X 座標
      x: 0,
      // 初始 Z 座標
      z: 0,
      // 初始面向角度
      facing: 0,
      // 目前答對題數
      correctCount: 0,
      // 第一次就答對題數
      firstTryCorrect: 0,
      // 是否已完成六題全對
      completed: false
    };

    // 在伺服器主控台記錄玩家加入資訊
    console.log(`玩家加入: ${nickname} (角色: ${characterId}, ID: ${socket.id})`);
  });

  // 監聽玩家送出的 'move' 事件（x、z、面向）
  socket.on('move', (data) => {
    // 取得目前連線對應的玩家資料
    const player = players[socket.id];
    // 若玩家尚未加入或資料格式不正確，直接忽略
    if (!player || !data || typeof data !== 'object') return;

    // 檢查並限制 x 座標範圍（-1000 到 1000）
    player.x = clampNumber(data.x, -1000, 1000, player.x);
    // 檢查並限制 z 座標範圍（-1000 到 1000）
    player.z = clampNumber(data.z, -1000, 1000, player.z);
    // 檢查並限制面向角度範圍（-360 到 360）
    player.facing = clampNumber(data.facing, -360, 360, player.facing);
  });

  // 監聽玩家送出的 'progress' 事件（答對題數、第一次就答對題數）
  socket.on('progress', (data) => {
    // 取得目前連線對應的玩家資料
    const player = players[socket.id];
    // 若玩家尚未加入或資料格式不正確，直接忽略
    if (!player || !data || typeof data !== 'object') return;

    // 檢查並限制答對題數範圍（0 到 6 的整數）
    const correctCount = Math.floor(clampNumber(data.correctCount, 0, 6, player.correctCount));
    // 檢查並限制第一次就答對題數範圍（0 到 6 的整數）
    const rawFirstTry = Math.floor(clampNumber(data.firstTryCorrect, 0, 6, player.firstTryCorrect));
    // 第一次就答對題數不可超過總答對題數
    const firstTryCorrect = Math.min(rawFirstTry, correctCount);

    // 更新玩家答對題數
    player.correctCount = correctCount;
    // 更新玩家第一次就答對題數
    player.firstTryCorrect = firstTryCorrect;

    // 當六題全對且尚未被記錄過完成時，使用伺服器時間記錄完成順序與用時
    if (correctCount === 6 && !player.completed) {
      // 標記玩家已完成，避免重複寫入排行榜
      player.completed = true;
      // 取得伺服器當下時間戳記（毫秒）
      const finishTime = Date.now();

      // 將完賽紀錄加入記憶體排行榜陣列
      leaderboard.push({
        // 玩家 ID
        id: player.id,
        // 玩家暱稱
        nickname: player.nickname,
        // 角色編號
        characterId: player.characterId,
        // 第一次就答對的題數
        firstTryCorrect: player.firstTryCorrect,
        // 伺服器記錄的完成時間
        finishTime
      });

      // 排行榜有變化，立即排序並廣播 'rank'
      broadcastRank();
    }
  });

  // 監聽老師送出的 'reset' 事件，驗證密碼後清空開新一局
  socket.on('reset', (data) => {
    // 確保傳入資料為物件且密碼字串與環境變數 TEACHER_KEY 相符
    if (data && typeof data === 'object' && typeof data.password === 'string' && data.password === TEACHER_KEY) {
      // 清空記憶體中的排行榜
      leaderboard = [];
      // 重設新一局的伺服器開始時間
      roundStartTime = Date.now();

      // 重設所有在線玩家的答題進度與完成狀態
      Object.keys(players).forEach((id) => {
        // 答對題數歸零
        players[id].correctCount = 0;
        // 第一次就答對題數歸零
        players[id].firstTryCorrect = 0;
        // 完成狀態重設為 false
        players[id].completed = false;
      });

      // 廣播已清空的排行榜給大家
      broadcastRank();
      // 廣播 'reset' 事件通知所有玩家開啟新一局
      io.emit('reset', { roundStartTime });
      // 回傳重置成功訊息給老師端
      socket.emit('resetResult', { ok: true, message: '已清空並開啟新一局' });
      // 在伺服器主控台記錄重置動作
      console.log('老師已驗證密碼並重置遊戲');
    } else {
      // 密碼錯誤時回傳失敗訊息給發送者
      socket.emit('resetResult', { ok: false, message: '密碼錯誤，無法重置' });
      // 在伺服器主控台記錄重置失敗警告
      console.warn(`收到無效的 reset 密碼嘗試，來源 ID: ${socket.id}`);
    }
  });

  // 監聽玩家斷線事件
  socket.on('disconnect', () => {
    // 若該玩家存在於記憶體中，印出離線訊息並移除
    if (players[socket.id]) {
      // 印出離線玩家暱稱與 ID
      console.log(`玩家離線: ${players[socket.id].nickname} (${socket.id})`);
      // 從記憶體物件刪除該玩家
      delete players[socket.id];
    }
  });
});

// 每 0.1 秒（100 毫秒）將所有玩家的位置廣播給大家
setInterval(() => {
  // 整理所有玩家的位置資訊（id、暱稱、角色編號、x、z、面向）
  const positions = Object.values(players).map((p) => ({
    // 玩家 ID
    id: p.id,
    // 玩家暱稱
    nickname: p.nickname,
    // 角色編號
    characterId: p.characterId,
    // X 座標
    x: p.x,
    // Z 座標
    z: p.z,
    // 面向角度
    facing: p.facing
  }));
  // 廣播 'players' 位置資料給所有已連線客戶端
  io.emit('players', positions);
}, 100);

// 啟動伺服器並監聽指定的 PORT
server.listen(PORT, () => {
  // 印出伺服器啟動成功與埠號資訊
  console.log(`多人遊戲伺服器啟動於 http://localhost:${PORT}`);
});
