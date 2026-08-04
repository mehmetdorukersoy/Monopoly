const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { boardData } = require('./boardData');

const app = express();
app.use(cors());
app.use(express.json());

const USERS_FILE = path.join(__dirname, 'users.json');

function readUsers() {
  if (!fs.existsSync(USERS_FILE)) return [];
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

// Üyelik / Kayıt Ol API
app.post('/api/register', (req, res) => {
  const { username, password, icon } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Kullanıcı adı ve şifre zorunludur!' });
  }

  const users = readUsers();
  const existing = users.find(u => u.username.toLowerCase() === username.trim().toLowerCase());
  if (existing) {
    return res.status(400).json({ success: false, message: 'Bu kullanıcı adı zaten kullanılıyor!' });
  }

  const newUser = {
    id: 'u_' + Date.now(),
    username: username.trim(),
    password: password,
    icon: icon || '🦖',
    wins: 0,
    gamesPlayed: 0,
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  writeUsers(users);

  const { password: _, ...userProfile } = newUser;
  res.json({ success: true, user: userProfile });
});

// Üye Girişi (Login) API
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Kullanıcı adı ve şifre zorunludur!' });
  }

  const users = readUsers();
  const found = users.find(
    u => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
  );

  if (!found) {
    return res.status(401).json({ success: false, message: 'Kullanıcı adı veya şifre hatalı!' });
  }

  const { password: _, ...userProfile } = found;
  res.json({ success: true, user: userProfile });
});

const server = http.createServer(app);

// Site geçici olarak kullanıcı dizininden (örn. .../~kullanici/) servis edilirse
// gelen adreslerin başında bu önek bulunur. Öneki, socket.io dahil hiçbir dinleyici
// görmeden temizliyoruz; böylece uygulama her iki adreste de aynı şekilde çalışır.
// Kendi alan adına geçildiğinde bu blok hiçbir şeyi etkilemez (böyle bir yol gelmez).
const emitOriginal = server.emit.bind(server);
server.emit = (event, ...args) => {
  if (event === 'request' || event === 'upgrade') {
    const req = args[0];
    const match = req && req.url && req.url.match(/^\/~[^/]+(\/.*)?$/);
    if (match) req.url = match[1] || '/';
  }
  return emitOriginal(event, ...args);
};

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  connectTimeout: 45000
});

// ==========================================
// MASA (ODA) YÖNETİM SİSTEMİ
// ==========================================
function createNewGameState() {
  return {
    players: [],
    turnIndex: 0,
    pendingOffer: null,
    auction: null,
    houses: {},
    lastDice: { dice1: 0, dice2: 0, total: 0 }
  };
}

const rooms = {
  'room_default': {
    id: 'room_default',
    name: 'Genel Oyun Masası (Ana Salon)',
    host: 'Memo',
    maxPlayers: 4,
    gameState: createNewGameState(),
    auctionTimerInterval: null,
    offerTimeout: null,
    createdAt: Date.now()
  }
};

const SAVED_GAMES_FILE = path.join(__dirname, 'saved_games.json');

function saveGamesToDisk() {
  try {
    const dataToSave = {};
    Object.keys(rooms).forEach(rId => {
      const r = rooms[rId];
      if (r && r.gameState) cleanInvalidHouses(r.gameState);
      const cleanGameState = r.gameState ? { ...r.gameState, rollingLock: false } : null;
      dataToSave[rId] = {
        id: r.id,
        name: r.name,
        host: r.host,
        maxPlayers: r.maxPlayers,
        createdAt: r.createdAt,
        gameState: cleanGameState
      };
    });
    fs.writeFileSync(SAVED_GAMES_FILE, JSON.stringify(dataToSave, null, 2), 'utf8');
  } catch (e) {
    console.error('Oda kayıt hatası:', e);
  }
}

function loadGamesFromDisk() {
  if (!fs.existsSync(SAVED_GAMES_FILE)) return;
  try {
    const data = JSON.parse(fs.readFileSync(SAVED_GAMES_FILE, 'utf8'));
    Object.keys(data).forEach(rId => {
      rooms[rId] = {
        ...data[rId],
        auctionTimerInterval: null,
        offerTimeout: null
      };
      if (rooms[rId]?.gameState) {
        cleanInvalidHouses(rooms[rId].gameState);
        rooms[rId].gameState.rollingLock = false;
        rooms[rId].gameState.pendingOffer = null;
        rooms[rId].gameState.pendingPayment = null;
        rooms[rId].gameState.auction = null;
      }
    });
  } catch (e) {
    console.error('Oda yükleme hatası:', e);
  }
}

loadGamesFromDisk();
saveGamesToDisk();

const onlineUsers = new Map();

function broadcastOnlineUsers() {
  const list = Array.from(onlineUsers.values());
  io.emit('online_users_update', list);
}

function hasFullColorSet(player, color) {
  if (!player || !player.properties || !color) return false;
  const colorSquares = boardData.filter(sq => sq.type === 'property' && sq.color === color);
  if (colorSquares.length === 0) return false;
  return colorSquares.every(sq => player.properties.includes(sq.id));
}

function cleanInvalidHouses(gameState) {
  if (!gameState || !gameState.houses) return;
  Object.keys(gameState.houses).forEach(sqIdStr => {
    const sqId = parseInt(sqIdStr, 10);
    const square = boardData.find(s => s.id === sqId);
    if (!square || square.type !== 'property' || !square.color) {
      delete gameState.houses[sqIdStr];
      return;
    }
    const owner = gameState.players.find(p => p.properties && p.properties.includes(sqId));
    if (!owner || !hasFullColorSet(owner, square.color)) {
      delete gameState.houses[sqIdStr];
    }
  });
}


function getRoom(socket) {
  const roomId = socket.roomId || 'room_default';
  return rooms[roomId] || rooms['room_default'];
}

// Tüm Mevcut Masaları Listele API
app.get('/api/rooms', (req, res) => {
  const list = Object.values(rooms).map(r => ({
    id: r.id,
    name: r.name,
    host: r.host,
    playerCount: r.gameState.players.length,
    maxPlayers: r.maxPlayers,
    createdAt: r.createdAt
  }));
  res.json({ success: true, rooms: list });
});

// Yeni Oyun Masası Oluştur API
app.post('/api/rooms', (req, res) => {
  const { name, host, maxPlayers } = req.body;
  if (!name || !host) {
    return res.status(400).json({ success: false, message: 'Masa adı ve kurucu ismi zorunludur!' });
  }

  const hostClean = (host || '').trim().toLowerCase();
  if (!hostClean.includes('burhan') && hostClean !== 'admin' && hostClean !== 'memo') {
    return res.status(403).json({ success: false, message: '👑 Yeni oyun masası açma yetkisi sadece sunucu yöneticisi (Burhan) hesabına aittir!' });
  }

  const roomId = 'room_' + Date.now();
  rooms[roomId] = {
    id: roomId,
    name: name.trim(),
    host: host.trim(),
    maxPlayers: parseInt(maxPlayers) || 4,
    gameState: createNewGameState(),
    auctionTimerInterval: null,
    offerTimeout: null,
    createdAt: Date.now()
  };

  saveGamesToDisk();
  io.emit('rooms_updated');
  res.json({
    success: true,
    room: {
      id: roomId,
      name: rooms[roomId].name,
      host: rooms[roomId].host,
      playerCount: 0,
      maxPlayers: rooms[roomId].maxPlayers,
      createdAt: rooms[roomId].createdAt
    }
  });
});

// Masayı Sil / Kapat API
app.delete('/api/rooms/:id', (req, res) => {
  const roomId = req.params.id;
  if (roomId === 'room_default') {
    return res.status(400).json({ success: false, message: 'Ana salon silinemez!' });
  }
  if (rooms[roomId]) {
    io.to(roomId).emit('room_killed', 'Bu masa kurucusu tarafından kapatıldı/silindi.');
    delete rooms[roomId];
    saveGamesToDisk();
    io.emit('rooms_updated');
  }
  res.json({ success: true });
});

function clearOfferTimeout(room) {
  if (room && room.offerTimeout) {
    clearTimeout(room.offerTimeout);
    room.offerTimeout = null;
  }
}

function advanceTurn(room, isDoubles = false) {
  if (!room) return;
  clearOfferTimeout(room);
  room.gameState.pendingOffer = null;
  room.gameState.auction = null;
  if (room.gameState.players.length > 0) {
    room.gameState.turnIndex = (room.gameState.turnIndex + 1) % room.gameState.players.length;
  }
  if (room.gameState && room.gameState.players) {
    room.gameState.players.forEach(p => { p.isCardMove = false; });
  }
  io.to(room.id).emit('game_state_update', {
    ...room.gameState,
    roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
  });
  saveGamesToDisk();
}

function startAuction(room, square, wasDoubles) {
  if (!room) return;
  clearOfferTimeout(room);
  if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);

  room.gameState.pendingOffer = null;
  room.gameState.auction = {
    squareId: square.id,
    name: square.name,
    price: square.price,
    color: square.color,
    type: square.type,
    currentBid: 10,
    highestBidder: null,
    highestBidderName: 'Henüz Yok',
    participants: room.gameState.players.map(p => p.id),
    timer: 15,
    wasDoubles
  };

  io.to(room.id).emit('action_log', `🔨 ${square.name} için AÇIK ARTTIRMA BAŞLADI! Başlangıç bedeli: $10.`);
  io.to(room.id).emit('auction_update', room.gameState.auction);
  io.to(room.id).emit('game_state_update', {
    ...room.gameState,
    roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
  });

  room.auctionTimerInterval = setInterval(() => {
    if (!room.gameState.auction) {
      clearInterval(room.auctionTimerInterval);
      return;
    }

    room.gameState.auction.timer -= 1;
    io.to(room.id).emit('auction_update', room.gameState.auction);

    if (room.gameState.auction.timer <= 0) {
      endAuction(room);
    }
  }, 1000);
}

function endAuction(room) {
  if (!room) return;
  if (room.auctionTimerInterval) clearInterval(room.auctionTimerInterval);
  if (!room.gameState.auction) return;

  const { squareId, currentBid, highestBidder, highestBidderName, wasDoubles, name } = room.gameState.auction;
  const square = boardData.find(s => s.id === squareId);
  const winner = room.gameState.players.find(p => p.id === highestBidder);

  if (winner && square) {
    winner.money = Math.max(0, winner.money - currentBid);
    winner.properties.push(square.id);
    io.to(room.id).emit('action_log', `🎉 MÜZAYEDE BİTTİ! ${winner.name}, BANKAYA $${currentBid} ÖDEYEREK ${square.name} tapusunu KAZANDI! (Kalan Bakiye: $${winner.money})`);
    io.to(room.id).emit('bank_transaction', {
      playerName: winner.name,
      amount: currentBid,
      reason: `${square.name} Müzayede Bedeli`
    });
  } else {
    io.to(room.id).emit('action_log', `🔨 Müzayedeye kimse teklif vermedi, ${name} sahipsiz kaldı.`);
  }

  room.gameState.auction = null;
  io.to(room.id).emit('auction_update', null);
  io.to(room.id).emit('game_state_update', {
    ...room.gameState,
    roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
  });
  advanceTurn(room, wasDoubles);
}

io.on('connection', (socket) => {
  console.log('Yeni oyuncu bağlandı:', socket.id);

  socket.on('join_game', (data) => {
    const playerName = typeof data === 'object' ? data.name : data;
    const playerIcon = typeof data === 'object' ? (data.icon || '🦖') : '🦖';
    const targetRoomId = typeof data === 'object' && data.roomId ? data.roomId : 'room_default';

    const room = rooms[targetRoomId] || rooms['room_default'];
    socket.roomId = room.id;
    socket.join(room.id);

    const existingPlayer = room.gameState.players.find(
      p => p.name.toLowerCase() === (playerName || '').trim().toLowerCase()
    );

    if (existingPlayer) {
      const oldId = existingPlayer.id;
      existingPlayer.id = socket.id;
      existingPlayer.icon = playerIcon;
      existingPlayer.online = true;
      if (room.gameState.pendingOffer && (room.gameState.pendingOffer.playerId === oldId || room.gameState.pendingOffer.playerName === existingPlayer.name)) {
        room.gameState.pendingOffer.playerId = socket.id;
      }
      if (room.gameState.pendingPayment && (room.gameState.pendingPayment.playerId === oldId || room.gameState.pendingPayment.playerName === existingPlayer.name)) {
        room.gameState.pendingPayment.playerId = socket.id;
      }
      io.to(room.id).emit('game_state_update', {
        ...room.gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });
      io.to(room.id).emit('action_log', `🔄 ${existingPlayer.icon} ${existingPlayer.name}, kaldığı yerden masaya tekrar bağlandı! (Kayıtlı Oyun)`);
    } else if (room.gameState.players.length < room.maxPlayers) {
      const colors = ['#ff4757', '#1e90ff', '#2ed573', '#ffa502', '#9b59b6', '#00d2d3'];
      const newPlayer = {
        id: socket.id,
        name: (playerName || `Oyuncu ${room.gameState.players.length + 1}`).trim(),
        color: colors[room.gameState.players.length % colors.length],
        icon: playerIcon,
        money: 1500,
        position: 0,
        properties: [],
        inJail: false
      };
      room.gameState.players.push(newPlayer);
      io.to(room.id).emit('game_state_update', {
        ...room.gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });
      io.to(room.id).emit('action_log', `${newPlayer.icon} ${newPlayer.name}, "${room.name}" masasına katıldı!`);
    } else {
      socket.emit('game_full', 'Seçilen masa şu an dolu!');
      return;
    }

    const u = onlineUsers.get(socket.id);
    if (u) {
      u.roomId = room.id;
      onlineUsers.set(socket.id, u);
      broadcastOnlineUsers();
    }

    saveGamesToDisk();
  });

  socket.on('leave_table', () => {
    const room = getRoom(socket);
    if (!room) return;
    socket.leave(room.id);
    const player = room.gameState.players.find(p => p.id === socket.id);
    if (player) {
      io.to(room.id).emit('action_log', `🚪 ${player.name} masadan ayrıldı.`);
    }
    room.gameState.players = room.gameState.players.filter(p => p.id !== socket.id);
    if (room.gameState.players.length > 0) {
      room.gameState.turnIndex = room.gameState.turnIndex % room.gameState.players.length;
    } else {
      room.gameState.turnIndex = 0;
    }
    io.to(room.id).emit('game_state_update', {
      ...room.gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
    delete socket.roomId;
    const u = onlineUsers.get(socket.id);
    if (u) {
      u.roomId = null;
      onlineUsers.set(socket.id, u);
      broadcastOnlineUsers();
    }
    saveGamesToDisk();
  });

  socket.on('force_unlock_room', () => {
    const room = getRoom(socket);
    if (!room || !room.gameState) return;
    room.gameState.rollingLock = false;
    room.gameState.pendingOffer = null;
    room.gameState.pendingPayment = null;
    room.gameState.auction = null;
    if (room.auctionTimerInterval) {
      clearInterval(room.auctionTimerInterval);
      room.auctionTimerInterval = null;
    }
    io.to(room.id).emit('action_log', `🔓 Masadaki olası kilit (zar/teklif kilidi) başarıyla çözüldü! Artık zarları atabilirsiniz.`);
    io.to(room.id).emit('game_state_update', {
      ...room.gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
    saveGamesToDisk();
  });

  socket.on('pay_jail_fine', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players[gameState.turnIndex];
    if (!player || player.id !== socket.id || !player.inJail) return;

    if (player.money >= 50) {
      player.money = Math.max(0, player.money - 50);
      player.inJail = false;
      io.to(room.id).emit('action_log', `🔓 ${player.name}, Bankaya $50 kefalet ödedi ve KODES'TEN ÇIKTI! Artık zar atıp ilerleyebilir.`);
      io.to(room.id).emit('bank_transaction', {
        playerName: player.name,
        amount: 50,
        reason: "Kodes Kefalet Bedeli"
      });
      io.to(room.id).emit('game_state_update', {
        ...gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });
    } else {
      io.to(room.id).emit('action_log', `⚠️ ${player.name}, kefalet ($50) için yeterli paraya sahip değil.`);
    }
  });

  socket.on('roll_dice', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;

    if (gameState.rollingLock && (Date.now() - (gameState.lastRollTime || 0)) > 5000) {
      gameState.rollingLock = false;
    }

    let player = gameState.players[gameState.turnIndex];
    if (player && player.online === false && (Date.now() - (player.disconnectTime || 0) > 45000) && gameState.players.some(p => p.online !== false)) {
      advanceTurn(room, false);
      player = gameState.players[gameState.turnIndex];
    }

    if (!player || player.id !== socket.id || gameState.pendingOffer || gameState.auction || gameState.rollingLock) return;
    gameState.rollingLock = true;
    player.isCardMove = false;
    gameState.lastRollTime = Date.now();

    const dice1 = Math.floor(Math.random() * 6) + 1;
    const dice2 = Math.floor(Math.random() * 6) + 1;
    const total = dice1 + dice2;
    const isDoubles = (dice1 === dice2);

    gameState.rollingLock = true;
    const lockDuration = 1350 + (total * 180) + 1200;
    setTimeout(() => {
      if (room && room.gameState) {
        room.gameState.rollingLock = false;
      }
    }, lockDuration);

    gameState.lastDice = { dice1, dice2, total };
    io.to(room.id).emit('dice_rolled', { playerName: player.name, dice1, dice2, total });

    let effectiveDoubles = isDoubles;

    if (player.inJail) {
      effectiveDoubles = false;
      if (isDoubles) {
        player.inJail = false;
        player.jailTurns = 0;
        player.doublesCount = 0;
        io.to(room.id).emit('action_log', `🎲 ÇİFT ZAR (${dice1}-${dice2})! ${player.name} ücretsiz olarak KODES'TEN KURTULDU! ve ${total} adım ilerliyor.`);
      } else {
        player.jailTurns = (player.jailTurns || 0) + 1;
        if (player.jailTurns >= 3) {
          player.inJail = false;
          player.jailTurns = 0;
          player.doublesCount = 0;
          player.money = Math.max(0, player.money - 50);
          io.to(room.id).emit('action_log', `🔒 ${player.name}, Kodes'te 3 tur çift atamadı! Kurallar gereği zorunlu $50 ceza ödeyip ${total} adım ilerliyor.`);
        } else {
          io.to(room.id).emit('action_log', `🔒 ${player.name}, kodes'te zar attı (${dice1}-${dice2}) ancak çift gelmedi. (${player.jailTurns}/3. tur) Kodes'te kalmaya devam ediyor!`);
          advanceTurn(room, false);
          return;
        }
      }
    } else {
      if (isDoubles) {
        player.doublesCount = (player.doublesCount || 0) + 1;
        if (player.doublesCount >= 3) {
          player.inJail = true;
          player.position = 10;
          player.doublesCount = 0;
          player.jailTurns = 0;
          io.to(room.id).emit('action_log', `🚨 3 KEZ ÜST ÜSTE ÇİFT ZAR (${dice1}-${dice2})! ${player.name} Kodes'e gönderildi! Üçüncü turunu oynayamaz.`);
          advanceTurn(room, false);
          return;
        }
      } else {
        player.doublesCount = 0;
      }
    }

    const oldPos = player.position;
    player.position = (player.position + total) % 40;
    io.to(room.id).emit('action_log', `🎲 ${player.name} zar attı: ${dice1} ve ${dice2} (${total}). Yeni konum: ${boardData[player.position]?.name || player.position}`);

    if (player.position < oldPos) {
      // Piyon zar atışından (1500 ms) sonra yürümeye başlar ve her kare 180 ms sürer.
      // Oyuncu tam Başlangıç (0) karesinden geçerken $200 maaşını ver ve bildirimi o an tetikle!
      const stepsToGo = (40 - oldPos) % 40;
      const passGoDelay = 1500 + (stepsToGo * 180);
      setTimeout(() => {
        player.money += 200;
        io.to(room.id).emit('action_log', `💰 ${player.name} Başlangıç noktasından geçti ve Bankadan $200 maaş aldı!`);
        io.to(room.id).emit('bank_transaction', {
          playerName: player.name,
          amount: 200,
          reason: "Başlangıç Maaşı",
          type: 'salary'
        });
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });
      }, passGoDelay);
    }

    if (player.position === 20) {
      io.to(room.id).emit('action_log', `🚗 ${player.name}, Ücretsiz Otopark'ta durdu. Kurallar gereği burada hiçbir ödeme yapılmaz ve ödül alınmaz. Sakin olun, dinlenin!`);
    }

    const square = boardData.find(s => s.id === player.position);
    if (!square) {
      advanceTurn(room, effectiveDoubles);
      return;
    }

    // 1. SATIN ALINABİLİR ALANLAR
    if (['property', 'station', 'utility'].includes(square.type)) {
      const owner = gameState.players.find(p => p.properties.includes(square.id));

      if (!owner) {
        gameState.pendingOffer = {
          playerId: player.id,
          playerName: player.name,
          squareId: square.id,
          name: square.name,
          price: square.price,
          color: square.color,
          type: square.type,
          rent: square.rent,
          isDoubles
        };
        io.to(room.id).emit('property_offer', gameState.pendingOffer);
        if (player.money >= square.price) {
          io.to(room.id).emit('action_log', `🏛️ ${square.name} sahipsiz! ${player.name} satın alıp almamaya karar veriyor...`);
        } else {
          io.to(room.id).emit('action_log', `⚠️ ${square.name} sahipsiz! ${player.name} oyuncusunun bakiyesi ($${player.money}) yetersiz olduğu için PARAN YOK ekranı açıldı.`);
        }
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });
        return;
      } else if (owner.id !== player.id) {
        if (gameState.mortgaged && gameState.mortgaged[square.id]) {
          io.to(room.id).emit('action_log', `🛡️ ${player.name}, ${owner.name} oyuncusunun ${square.name} arsasında durdu ancak mülk İPOTEKLİ olduğu için kira ödenmedi!`);
          advanceTurn(room, effectiveDoubles);
          return;
        }
        let rent = 0;
        let isMonopolySet = false;
        let utilsCount = 0;
        if (square.type === 'property') {
          isMonopolySet = hasFullColorSet(owner, square.color);
          const houseCount = (gameState.houses && gameState.houses[square.id]) || 0;
          if (square.rent && Array.isArray(square.rent)) {
            if (houseCount === 0) {
              rent = isMonopolySet ? (square.rent[0] * 2) : square.rent[0];
            } else if (houseCount >= 1 && houseCount <= 5) {
              rent = square.rent[houseCount];
            } else {
              rent = square.rent[0];
            }
          } else {
            let baseRent = Math.round(square.price * 0.1);
            if (houseCount === 0) {
              rent = isMonopolySet ? (baseRent * 2) : baseRent;
            } else if (houseCount === 1) {
              rent = Math.round(square.price * 0.5);
            } else if (houseCount === 2) {
              rent = Math.round(square.price * 1.5);
            } else if (houseCount === 3) {
              rent = Math.round(square.price * 3.5);
            } else if (houseCount === 4) {
              rent = Math.round(square.price * 4.5);
            } else if (houseCount >= 5) {
              rent = Math.round(square.price * 5.5);
            }
          }
        } else if (square.type === 'station') {
          const stationsCount = owner.properties.filter(id => {
            const s = boardData.find(b => b.id === id);
            return s && s.type === 'station';
          }).length;
          rent = 25 * Math.pow(2, Math.max(0, stationsCount - 1));
        } else if (square.type === 'utility') {
          utilsCount = owner.properties.filter(id => {
            const s = boardData.find(b => b.id === id);
            return s && s.type === 'utility';
          }).length;
          rent = total * (utilsCount === 2 ? 10 : 4);
        }

        const houseCount = (gameState.houses && gameState.houses[square.id]) || 0;
        let rentDesc = `💸 ${player.name}, ${owner.name} oyuncusuna ait ${square.name} arsasında durdu. $${rent} KİRA ÖDEMESİ bekleniyor!`;
        if (square.type === 'utility') {
          rentDesc = `⚡ ZAR EFEKTİYLE TESİS KİRASI! ${player.name}, ${owner.name} oyuncusunun ${square.name} tesisine geldi. Zar Toplamı (${total}) x ${utilsCount === 2 ? 10 : 4} = $${rent} KİRA ÖDEMESİ bekleniyor!`;
        } else if (houseCount >= 5) {
          rentDesc = `🏨 OTEL KİRASI! ${player.name}, ${owner.name} oyuncusunun OTELİNDE durdu. $${rent} KİRA ÖDEMESİ bekleniyor!`;
        } else if (houseCount > 0) {
          rentDesc = `🏡 EV KİRASI! ${player.name}, ${owner.name} oyuncusunun ${houseCount} EVLİ mülkünde durdu. $${rent} KİRA ÖDEMESİ bekleniyor!`;
        } else if (isMonopolySet) {
          rentDesc = `👑 TAM SET MONOPOLY! ${player.name}, ${owner.name} oyuncusuna ait ${square.name} arsasında durdu. 2 KAT KİRA ($${rent}) ÖDEMESİ bekleniyor!`;
        }
        gameState.pendingPayment = {
          playerId: player.id,
          playerName: player.name,
          amount: rent,
          recipientId: owner.id,
          recipientName: owner.name,
          reason: `${square.name} Kirası`,
          squareName: square.name,
          isRent: true,
          wasDoubles: isDoubles,
          isUtility: square.type === 'utility',
          diceTotal: total,
          dice1: dice1,
          dice2: dice2,
          utilsCount: utilsCount,
          multiplier: (square.type === 'utility' ? (utilsCount === 2 ? 10 : 4) : null)
        };
        io.to(room.id).emit('action_log', rentDesc);
        io.to(room.id).emit('pending_payment', gameState.pendingPayment);
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });
        return;
      } else {
        io.to(room.id).emit('action_log', `🏡 ${player.name} kendi mülkü (${square.name}) üzerinde durdu.`);
      }
    }
    // 2. VERGİ ALANLARI
    else if (square.type === 'tax') {
      gameState.pendingPayment = {
        playerId: player.id,
        playerName: player.name,
        amount: square.price,
        recipientId: 'bank',
        recipientName: "Banka",
        reason: `${square.name} Bedeli`,
        squareName: square.name,
        isRent: false,
        wasDoubles: isDoubles
      };
      io.to(room.id).emit('action_log', `🏛️ ${player.name}, ${square.name} alanına geldi. Bankaya $${square.price} VERGİ ÖDEMESİ bekleniyor!`);
      io.to(room.id).emit('pending_payment', gameState.pendingPayment);
      io.to(room.id).emit('game_state_update', {
        ...gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });
      return;
    }
    // 3. KODESE GİR (30. Kare - Go to Jail)
    else if (square.type === 'gotojail') {
      io.to(room.id).emit('action_log', `🚨 ${player.name}, "Kodese Gir" (30. Kare) alanına geldi! Kodes'e gönderiliyor...`);
      io.to(room.id).emit('game_state_update', {
        ...gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });

      // Oyuncu önce zar attıktan sonra normal şekilde 30. kareye yürümelidir (1350ms zar + total * 180ms adım süresi + 600ms Kodes karesi üzerinde durma süresi).
      // Tam 30. kareye varıp üstünde durduktan sonra Kodes'e (10. kare - Ziyaretçi) ışınla!
      const moveDuration = 1350 + ((total || 7) * 180) + 600;
      setTimeout(() => {
        player.position = 10;
        player.inJail = true;
        player.isCardMove = true;
        io.to(room.id).emit('action_log', `👮 ${player.name} KODES'E ATILDI! Ziyaretçi (10. kare) alanına ışınlandı.`);
        io.to(room.id).emit('card_drawn', {
          playerName: player.name,
          type: 'jail',
          title: "Kodes'e Gönderildin!",
          description: `${player.name} doğrudan Kodes'e (Ziyaretçi) ışınlandı!`,
          icon: "👮",
          amountText: "DOĞRUCA KODESE GİT"
        });
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });
        advanceTurn(room, false); // Kodes'e giren oyuncunun çift zar atsa dahi turu biter!
      }, moveDuration);
      return; // Senkron advanceTurn çalışmasın, setTimeout içindeki advanceTurn çalışsın!
    }
    // 4. DİĞER ALANLAR (Otopark, Başlangıç, Ziyaretçi vb.)
    else if (square.type === 'parking' || square.type === 'go' || square.type === 'jail') {
      if (square.type === 'parking') {
        io.to(room.id).emit('action_log', `🚗 ${player.name} Ücretsiz Otoparkta dinleniyor.`);
      } else if (square.type === 'go') {
        io.to(room.id).emit('action_log', `🚀 ${player.name} Başlangıç noktasında durdu.`);
      } else if (square.type === 'jail') {
        io.to(room.id).emit('action_log', `👮 ${player.name} Kodes / Ziyaretçi alanını ziyaret ediyor.`);
      }

      io.to(room.id).emit('game_state_update', {
        ...gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });

      const moveDuration = 1350 + ((total || 7) * 180) + 250;
      setTimeout(() => {
        if (square.type === 'parking') {
          io.to(room.id).emit('card_drawn', {
            playerName: player.name,
            type: 'parking',
            title: "Ücretsiz Otopark",
            description: `${player.name} Ücretsiz Otoparkta mola veriyor. Hiçbir ücret veya ceza yok!`,
            icon: "🚗",
            amountText: "ÜCRETSİZ MOLA"
          });
          setTimeout(() => {
            advanceTurn(room, effectiveDoubles);
          }, 2500);
        } else {
          advanceTurn(room, effectiveDoubles);
        }
      }, moveDuration);
      return;
    }
    // 5. ŞANS VE KAMU FONU KARTLARI
    else if (square.type === 'chance' || square.type === 'chest') {
      const isChance = square.type === 'chance';
      const deck = isChance ? [
        { title: "🚀 Başlangıç Noktasına İlerle!", desc: "Doğrudan Başlangıç'a git ve $200 maaş al.", icon: "🚀", amountText: "+ $200 MAAŞ AL", action: (p) => { p.position = 0; p.money += 200; p.isCardMove = true; } },
        { title: "🚂 Haydarpaşa İstasyonu'na İlerle!", desc: "Haydarpaşa Tren İstasyonu'na (5. kare) git.", icon: "🚂", amountText: "İSTASYONA İLERLE", action: (p) => { p.position = 5; p.isCardMove = true; } },
        { title: "💸 Hız Sınırını Aştın!", desc: "Trafik cezası olarak Bankaya $50 öde.", icon: "💸", penaltyAmount: 50, amountText: "- $50 CEZA ÖDE", action: (p) => {} },
        { title: "💰 Banka Temettü Ödedi!", desc: "Bankadan $150 ikramiye kazandın.", icon: "💰", amountText: "+ $150 İKRAMİYE AL", action: (p) => { p.money += 150; } },
        { title: "📈 Borsa Yatırımın Kar Etti!", desc: "Bankadan yıllık yatırım geliri olarak $50 aldın.", icon: "📈", amountText: "+ 50 KAR PAYI AL", action: (p) => { p.money += 50; } },
        { title: "🏡 Nişantaşı'na İlerle!", desc: "Doğruca Nişantaşı'na (26. kare) git.", icon: "🏡", amountText: "NİŞANTAŞI'NA GİT", action: (p) => { if (p.position > 26) p.money += 200; p.position = 26; p.isCardMove = true; } },
        { title: "🏡 Caddebostan'a İlerle!", desc: "Doğruca Caddebostan'a (24. kare) git.", icon: "🏡", amountText: "CADDEBOSTAN'A GİT", action: (p) => { if (p.position > 24) p.money += 200; p.position = 24; p.isCardMove = true; } },
        { title: "🏡 Bebek'e İlerle!", desc: "Doğruca Bebek'e (34. kare) git.", icon: "🏡", amountText: "BEBEK'E GİT", action: (p) => { if (p.position > 34) p.money += 200; p.position = 34; p.isCardMove = true; } },
        { title: "🏡 Yeniköy'e İlerle!", desc: "Doğruca Yeniköy'e (39. kare) git.", icon: "🏡", amountText: "YENİKÖY'E GİT", action: (p) => { if (p.position > 39) p.money += 200; p.position = 39; p.isCardMove = true; } },
        { title: "👮 Doğruca Kodes'e Git!", desc: "Başlangıç noktasından geçme, maaş alma.", icon: "👮", amountText: "DOĞRUCA KODESE GİT", action: (p) => { p.position = 10; p.inJail = true; p.isCardMove = true; } },
        { title: "🔙 3 Kare Geri Git!", desc: "Geriye doğru 3 adım at.", icon: "🔙", amountText: "3 KARE GERİ GİT", action: (p) => { p.position = (p.position - 3 + 40) % 40; p.isCardMove = true; } },
        { title: "👑 Gayrimenkul Yatırımı Kazandı!", desc: "Bankadan $100 ikramiye al.", icon: "👑", amountText: "+ $100 KAZANÇ AL", action: (p) => { p.money += 100; } },
        { title: "💼 Şirket Kar Payı Dağıttı!", desc: "Yıllık hissedar primi olarak Bankadan $50 aldın.", icon: "💼", amountText: "+ 50 KAR PAYI AL", action: (p) => { p.money += 50; } }
      ] : [
        { title: "🏥 Hastane Masrafları!", desc: "Bankaya $100 sağlık masrafı öde.", icon: "🏥", penaltyAmount: 100, amountText: "- $100 MASRAF ÖDE", action: (p) => {} },
        { title: "🎉 Doğum Günün Kutlu Olsun!", desc: "Diğer her bir oyuncudan $20 hediye al!", icon: "🎉", amountText: "HERKESTEN $20 AL", action: (p) => {
          gameState.players.forEach(op => {
            if (op.id !== p.id) {
              const amount = Math.min(op.money, 20);
              op.money -= amount;
              p.money += amount;
            }
          });
        }},
        { title: "💎 Vergi İadesi Aldın!", desc: "Bankadan $200 iade aldın.", icon: "💎", amountText: "+ $200 VERGİ İADESİ AL", action: (p) => { p.money += 200; } },
        { title: "👴 Hayat Sigortası Primin Doldu!", desc: "Bankadan $100 al.", icon: "👴", amountText: "+ $100 SİGORTA PAYI AL", action: (p) => { p.money += 100; } },
        { title: "🏫 Okul Harcı Ödemesi!", desc: "Bankaya $50 eğitim masrafı öde.", icon: "🏫", penaltyAmount: 50, amountText: "- $50 HARÇ ÖDE", action: (p) => {} },
        { title: "💵 Güzellik Yarışmasında 2. Oldun!", desc: "Bankadan $20 ödül al.", icon: "💵", amountText: "+ $20 ÖDÜL AL", action: (p) => { p.money += 20; } },
        { title: "💼 Hissedarlar Kurulu Toplandı!", desc: "Bankadan yıllık yatırım geliri olarak $50 aldın.", icon: "💼", amountText: "+ 50 KAR PAYI AL", action: (p) => { p.money += 50; } },
        { title: "🏡 Caddebostan'a İlerle!", desc: "Doğruca Caddebostan'a (24. kare) git.", icon: "🏡", amountText: "CADDEBOSTAN'A GİT", action: (p) => { if (p.position > 24) p.money += 200; p.position = 24; p.isCardMove = true; } },
        { title: "🏡 Bebek'e İlerle!", desc: "Doğruca Bebek'e (34. kare) git.", icon: "🏡", amountText: "BEBEK'E GİT", action: (p) => { if (p.position > 34) p.money += 200; p.position = 34; p.isCardMove = true; } },
        { title: "🏡 Yeniköy'e İlerle!", desc: "Doğruca Yeniköy'e (39. kare) git.", icon: "🏡", amountText: "YENİKÖY'E GİT", action: (p) => { if (p.position > 39) p.money += 200; p.position = 39; p.isCardMove = true; } },
        { title: "🔙 3 Kare Geri Git!", desc: "Geriye doğru 3 adım at.", icon: "🔙", amountText: "3 KARE GERİ GİT", action: (p) => { p.position = (p.position - 3 + 40) % 40; p.isCardMove = true; } },
        { title: "🚀 Başlangıç Noktasına İlerle!", desc: "Doğrudan Başlangıç'a git ve $200 maaş al.", icon: "🚀", amountText: "+ $200 MAAŞ AL", action: (p) => { p.position = 0; p.money += 200; p.isCardMove = true; } },
        { title: "👮 Doğruca Kodes'e Git!", desc: "Hemen hapishaneye taşın.", icon: "👮", amountText: "DOĞRUCA KODESE GİT", action: (p) => { p.position = 10; p.inJail = true; p.isCardMove = true; } }
      ];

      const drawnCard = deck[Math.floor(Math.random() * deck.length)];
      const posBeforeCard = player.position;
      drawnCard.action(player);

      const targetPosition = player.position;
      const targetInJail = player.inJail;

      if (targetPosition !== posBeforeCard || targetInJail) {
        player.isCardMove = true;
        player.position = posBeforeCard;
        player.inJail = false;
      }

      io.to(room.id).emit('card_drawn', {
        playerName: player.name,
        type: square.type,
        title: drawnCard.title,
        description: drawnCard.desc,
        icon: drawnCard.icon,
        amountText: drawnCard.amountText
      });

      io.to(room.id).emit('action_log', `${isChance ? '❓ [ŞANS]' : '🎁 [KAMU FONU]'} ${player.name} kart çekti: ${drawnCard.title} - ${drawnCard.desc}`);

      if (drawnCard.penaltyAmount > 0) {
        gameState.pendingPayment = {
          playerId: player.id,
          playerName: player.name,
          amount: drawnCard.penaltyAmount,
          recipientId: 'bank',
          recipientName: "Banka",
          reason: drawnCard.title,
          squareName: square.name,
          isRent: false,
          wasDoubles: isDoubles
        };
        io.to(room.id).emit('pending_payment', gameState.pendingPayment);
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });
        return;
      }

      if (targetPosition !== posBeforeCard || targetInJail) {
        io.to(room.id).emit('game_state_update', {
          ...gameState,
          roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
        });

        const totalSteps = total || 7;
        const moveDuration = 700 + (totalSteps * 180) + 350;
        const cardOpenTime = Math.max(1500, moveDuration);
        const cardReadDelay = cardOpenTime + 2800;

        setTimeout(() => {
          player.position = targetPosition;
          player.inJail = targetInJail;
          player.isCardMove = true;

          if (targetInJail) {
            io.to(room.id).emit('action_log', `👮 ${player.name}, Kodes alanına yerleştirildi!`);
            io.to(room.id).emit('game_state_update', {
              ...gameState,
              roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
            });
            advanceTurn(room, false); // Kodes'e gönderilen oyuncunun çift zar atsa dahi sırası biter!
            return;
          }

          const newSquare = boardData.find(s => s.id === player.position);
          if (newSquare && ['property', 'station', 'utility'].includes(newSquare.type)) {
            const owner = gameState.players.find(p => p.properties && p.properties.includes(newSquare.id));
            if (!owner) {
              gameState.pendingOffer = {
                playerId: player.id,
                playerName: player.name,
                squareId: newSquare.id,
                name: newSquare.name,
                price: newSquare.price,
                color: newSquare.color,
                type: newSquare.type,
                rent: newSquare.rent,
                isDoubles: effectiveDoubles
              };
              io.to(room.id).emit('property_offer', gameState.pendingOffer);
              if (player.money >= newSquare.price) {
                io.to(room.id).emit('action_log', `🏛️ ${newSquare.name} sahipsiz! ${player.name} satın alıp almamaya karar veriyor...`);
              } else {
                io.to(room.id).emit('action_log', `⚠️ ${newSquare.name} sahipsiz! ${player.name} oyuncusunun bakiyesi ($${player.money}) yetersiz olduğu için PARAN YOK ekranı açıldı.`);
              }
              io.to(room.id).emit('game_state_update', {
                ...gameState,
                roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
              });
              return;
            } else if (owner.id !== player.id) {
              if (gameState.mortgaged && gameState.mortgaged[newSquare.id]) {
                io.to(room.id).emit('action_log', `🛡️ ${player.name}, ${owner.name} oyuncusunun ${newSquare.name} arsasında durdu ancak mülk İPOTEKLİ olduğu için kira ödenmedi!`);
                io.to(room.id).emit('game_state_update', {
                  ...gameState,
                  roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
                });
                advanceTurn(room, effectiveDoubles);
                return;
              }
              let rent = Math.round(newSquare.price * 0.1);
              if (newSquare.type === 'property') {
                const isMonopolySet = hasFullColorSet(owner, newSquare.color);
                const houseCount = (isMonopolySet && gameState.houses && gameState.houses[newSquare.id]) || 0;
                if (Array.isArray(newSquare.rent)) {
                  if (houseCount > 0 && houseCount <= 5) {
                    rent = newSquare.rent[houseCount + 1];
                  } else if (isMonopolySet) {
                    rent = newSquare.rent[1];
                  } else {
                    rent = newSquare.rent[0];
                  }
                }
              } else if (newSquare.type === 'station') {
                const stationsOwned = boardData.filter(sq => sq.type === 'station' && owner.properties.includes(sq.id)).length;
                rent = stationsOwned === 1 ? 25 : stationsOwned === 2 ? 50 : stationsOwned === 3 ? 100 : 200;
              } else if (newSquare.type === 'utility') {
                const utilitiesOwned = boardData.filter(sq => sq.type === 'utility' && owner.properties.includes(sq.id)).length;
                const multiplier = utilitiesOwned === 2 ? 10 : 4;
                const diceTotal = (gameState.lastDice && gameState.lastDice.total) ? gameState.lastDice.total : 7;
                rent = diceTotal * multiplier;
              }

              gameState.pendingPayment = {
                playerId: player.id,
                playerName: player.name,
                amount: rent,
                recipientId: owner.id,
                recipientName: owner.name,
                reason: `${newSquare.name} Kirası`,
                squareName: newSquare.name,
                isRent: true,
                wasDoubles: effectiveDoubles
              };
              io.to(room.id).emit('action_log', `⚠️ ${player.name}, kart ile ${owner.name} oyuncusunun ${newSquare.name} arsasında durdu. $${rent} KİRA ÖDEMESİ bekleniyor!`);
              io.to(room.id).emit('pending_payment', gameState.pendingPayment);
              io.to(room.id).emit('game_state_update', {
                ...gameState,
                roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
              });
              return;
            }
          } else if (newSquare && newSquare.type === 'tax') {
            gameState.pendingPayment = {
              playerId: player.id,
              playerName: player.name,
              amount: newSquare.price,
              recipientId: 'bank',
              recipientName: "Banka",
              reason: `${newSquare.name} Bedeli`,
              squareName: newSquare.name,
              isRent: false,
              wasDoubles: effectiveDoubles
            };
            io.to(room.id).emit('action_log', `⚠️ ${player.name}, kart ile ${newSquare.name} karesine gitti. $${newSquare.price} VERGİ ÖDEMESİ bekleniyor!`);
            io.to(room.id).emit('pending_payment', gameState.pendingPayment);
            io.to(room.id).emit('game_state_update', {
              ...gameState,
              roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
            });
            return;
          }

          io.to(room.id).emit('game_state_update', {
            ...gameState,
            roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
          });
          advanceTurn(room, effectiveDoubles);
        }, cardReadDelay);

        return;
      }

      advanceTurn(room, effectiveDoubles);
    }
  });

  // Arsa Satın Alma Onayı
  socket.on('buy_property', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    if (!gameState.pendingOffer || gameState.pendingOffer.playerId !== socket.id) return;

    const player = gameState.players.find(p => p.id === socket.id);
    const square = boardData.find(s => s.id === gameState.pendingOffer.squareId);

    if (player && square && player.money >= square.price) {
      player.money -= square.price;
      player.properties.push(square.id);
      io.to(room.id).emit('action_log', `🎉 ${player.name}, BANKAYA $${square.price} ÖDEYEREK ${square.name} tapusunu ALDI! (Kalan Bakiye: $${player.money})`);
      io.to(room.id).emit('bank_transaction', {
        playerName: player.name,
        amount: square.price,
        reason: `${square.name} Tapu Bedeli`
      });
      const wasDoubles = gameState.pendingOffer.isDoubles;
      advanceTurn(room, wasDoubles);
    }
  });

  // Arsa Satın Almayı Pas Geçme -> Otomatik Müzayedeye Başlat
  socket.on('skip_property', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    if (!gameState.pendingOffer || gameState.pendingOffer.playerId !== socket.id) return;

    const square = boardData.find(s => s.id === gameState.pendingOffer.squareId);
    const wasDoubles = gameState.pendingOffer.isDoubles;

    if (square) {
      io.to(room.id).emit('action_log', `⏭️ ${gameState.pendingOffer.playerName}, ${square.name} satın almadı.`);
    }
    advanceTurn(room, wasDoubles);
  });

  // Bekleyen Kira / Vergi / Ceza Ödemesini Yapma
  socket.on('pay_pending_payment', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const payment = gameState.pendingPayment;
    if (!payment || payment.playerId !== socket.id) return;

    const player = gameState.players.find(p => p.id === payment.playerId);
    if (!player) return;

    player.money = Math.max(0, player.money - payment.amount);
    if (payment.isRent && payment.recipientId) {
      const recipient = gameState.players.find(p => p.id === payment.recipientId);
      if (recipient) recipient.money += payment.amount;
    }

    io.to(room.id).emit('action_log', `💸 ${player.name}, ${payment.recipientName} alıcısına ${payment.reason} için $${payment.amount} ödedi. (Kalan Bakiye: $${player.money})`);
    if (!payment.isRent) {
      io.to(room.id).emit('bank_transaction', {
        playerName: player.name,
        amount: payment.amount,
        reason: payment.reason
      });
    }

    const wasDoubles = payment.wasDoubles;
    gameState.pendingPayment = null;
    advanceTurn(room, wasDoubles);
  });

  // Doğrudan Müzayedeye Çıkarma Butonu
  socket.on('start_auction', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    if (!gameState.pendingOffer || gameState.pendingOffer.playerId !== socket.id) return;

    const square = boardData.find(s => s.id === gameState.pendingOffer.squareId);
    const wasDoubles = gameState.pendingOffer.isDoubles;

    if (square) {
      io.to(room.id).emit('action_log', `🔨 ${gameState.pendingOffer.playerName}, ${square.name} arsasını doğrudan AÇIK ARTTIRMAYA çıkardı!`);
      startAuction(room, square, wasDoubles);
    }
  });

  // Müzayede Teklif Verme (Bid)
  socket.on('place_bid', ({ amount }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    if (!gameState.auction) return;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    if (amount > gameState.auction.currentBid && player.money >= amount && gameState.auction.participants.includes(socket.id)) {
      gameState.auction.currentBid = amount;
      gameState.auction.highestBidder = player.id;
      gameState.auction.highestBidderName = player.name;

      if (gameState.auction.timer < 10) {
        gameState.auction.timer = 10;
      }

      io.to(room.id).emit('action_log', `🔨 ${player.name}, teklifi $${amount} seviyesine yükseltti!`);
      io.to(room.id).emit('auction_update', gameState.auction);
      io.to(room.id).emit('game_state_update', {
        ...gameState,
        roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
      });
    }
  });

  // Müzayededen Çekilme
  socket.on('withdraw_auction', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    if (!gameState.auction) return;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    gameState.auction.participants = gameState.auction.participants.filter(id => id !== socket.id);
    io.to(room.id).emit('action_log', `❌ ${player.name} açık arttırmadan çekildi.`);
    io.to(room.id).emit('auction_update', gameState.auction);
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });

    if (gameState.auction.participants.length <= 1 && gameState.auction.highestBidder) {
      endAuction(room);
    } else if (gameState.auction.participants.length === 0) {
      endAuction(room);
    }
  });

  // Tapu Yükseltme (Ev / Otel İnşa Etme)
  socket.on('upgrade_property', ({ squareId }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const square = boardData.find(s => s.id === squareId);
    if (!square || square.type !== 'property') return;

    if (!player.properties.includes(square.id)) {
      socket.emit('action_log', '⚠️ Bu tapu size ait değil!');
      return;
    }

    if (!hasFullColorSet(player, square.color)) {
      socket.emit('action_log', `⚠️ ${square.name} arsasını yükseltmek için o rengin tüm tapularına (Tam Set) sahip olmalısınız!`);
      return;
    }

    gameState.mortgaged = gameState.mortgaged || {};
    const colorGroup = boardData.filter(sq => sq.type === 'property' && sq.color === square.color);
    if (colorGroup.some(sq => gameState.mortgaged[sq.id])) {
      socket.emit('action_log', '⚠️ Bu renk grubunda ipotekli arsa olduğu için bina kuramazsınız!');
      return;
    }

    gameState.houses = gameState.houses || {};
    const targetSquare = square;
    const currentHouses = gameState.houses[targetSquare.id] || 0;

    if (currentHouses >= 5) {
      socket.emit('action_log', `⚠️ ${targetSquare.name} arsası maksimum seviyeye (Otel 🏨) ulaştı!`);
      return;
    }

    const houseCost = targetSquare.housePrice || 100;
    if (player.money < houseCost) {
      socket.emit('action_log', `⚠️ ${targetSquare.name} arsasını yükseltmek için yeterli paranız yok! ($${houseCost} gerekli)`);
      return;
    }

    player.money -= houseCost;
    gameState.houses[targetSquare.id] = currentHouses + 1;

    const newHouses = gameState.houses[targetSquare.id];
    if (newHouses === 5) {
      io.to(room.id).emit('action_log', `🏨 OTEL İNŞAATI! ${player.name}, ${targetSquare.name} arsasında OTEL dikti! (-$${houseCost})`);
    } else {
      io.to(room.id).emit('action_log', `🏡 EV İNŞAATI! ${player.name}, ${targetSquare.name} arsasında ${newHouses}. evini dikti! (-$${houseCost})`);
    }

    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // Tüm Renk Grubuna 1'er Ev Kurma (Toplu İnşaat)
  socket.on('upgrade_color_group', ({ color }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player || !color) return;

    if (!hasFullColorSet(player, color)) {
      socket.emit('action_log', '⚠️ Bu gruptaki tüm tapulara sahip değilsiniz!');
      return;
    }

    gameState.mortgaged = gameState.mortgaged || {};
    const colorGroup = boardData.filter(sq => sq.type === 'property' && sq.color === color);
    if (colorGroup.some(sq => gameState.mortgaged[sq.id])) {
      socket.emit('action_log', '⚠️ Bu renk grubunda ipotekli arsa olduğu için bina kuramazsınız!');
      return;
    }

    gameState.houses = gameState.houses || {};
    if (colorGroup.some(sq => (gameState.houses[sq.id] || 0) >= 5)) {
      socket.emit('action_log', '⚠️ Bu grupta otel kurulmuş arsa var!');
      return;
    }

    const totalCost = colorGroup.reduce((sum, sq) => sum + (sq.housePrice || 100), 0);
    if (player.money < totalCost) {
      socket.emit('action_log', `⚠️ Tüm gruba ev kurmak için $${totalCost} gerekli, paranız yetersiz!`);
      return;
    }

    player.money -= totalCost;
    colorGroup.forEach(sq => {
      const cur = gameState.houses[sq.id] || 0;
      gameState.houses[sq.id] = cur + 1;
    });

    io.to(room.id).emit('action_log', `✨ TOPLU İNŞAAT! ${player.name}, tüm ${colorGroup[0]?.colorName || 'renk'} grubuna 1'er ev kurdu! (-$${totalCost})`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // Ev / Otel Satma (Yarı Fiyatına Bankaya Satış)
  socket.on('downgrade_property', ({ squareId }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const square = boardData.find(s => s.id === squareId);
    if (!square || square.type !== 'property' || !player.properties.includes(square.id)) return;

    gameState.houses = gameState.houses || {};
    const currentHouses = gameState.houses[square.id] || 0;
    if (currentHouses === 0) {
      socket.emit('action_log', '⚠️ Bu arsada satılacak ev/otel bulunmuyor!');
      return;
    }

    const colorGroup = boardData.filter(sq => sq.type === 'property' && sq.color === square.color);
    const maxHousesInColor = Math.max(...colorGroup.map(sq => (gameState.houses[sq.id] || 0)));
    if (currentHouses < maxHousesInColor) {
      socket.emit('action_log', '⚠️ Eşit satış kuralı! Önce daha fazla evi olan arsadaki evleri satmalısınız.');
      return;
    }

    const refund = Math.round((square.housePrice || 100) * 0.5);
    player.money += refund;
    gameState.houses[square.id] = currentHouses - 1;

    io.to(room.id).emit('action_log', `💰 ${player.name}, ${square.name} arsasından 1 ev/otel satarak bankadan $${refund} aldı!`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // Mülkü İpotek Etme (%50 İpotek Bedeli Alımı)
  socket.on('mortgage_property', ({ squareId }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const square = boardData.find(s => s.id === squareId);
    if (!square || !player.properties.includes(square.id)) return;

    gameState.mortgaged = gameState.mortgaged || {};
    if (gameState.mortgaged[square.id]) {
      socket.emit('action_log', '⚠️ Bu mülk zaten ipotekli!');
      return;
    }

    gameState.houses = gameState.houses || {};
    if (square.type === 'property' && square.color) {
      const colorGroup = boardData.filter(sq => sq.type === 'property' && sq.color === square.color);
      const totalHousesInColor = colorGroup.reduce((sum, sq) => sum + (gameState.houses[sq.id] || 0), 0);
      if (totalHousesInColor > 0) {
        socket.emit('action_log', '⚠️ İpotek etmeden önce bu renk grubundaki tüm ev/otelleri bankaya satmalısınız!');
        return;
      }
    }

    const mortgageValue = Math.round(square.price * 0.5);
    player.money += mortgageValue;
    gameState.mortgaged[square.id] = true;

    io.to(room.id).emit('action_log', `🏦 ${player.name}, ${square.name} mülkünü Bankaya İPOTEK ETTİ (+$${mortgageValue})!`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // İpoteği Kaldırma (%50 Bedel + %10 Faiz Ödemesi)
  socket.on('unmortgage_property', ({ squareId }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const square = boardData.find(s => s.id === squareId);
    if (!square || !player.properties.includes(square.id)) return;

    gameState.mortgaged = gameState.mortgaged || {};
    if (!gameState.mortgaged[square.id]) {
      socket.emit('action_log', '⚠️ Bu mülk ipotekli değil!');
      return;
    }

    const unmortgageCost = Math.round(square.price * 0.5 * 1.1);
    if (player.money < unmortgageCost) {
      socket.emit('action_log', `⚠️ İpoteği kaldırmak için yeterli paranız yok ($${unmortgageCost} gerekli)!`);
      return;
    }

    player.money -= unmortgageCost;
    delete gameState.mortgaged[square.id];

    io.to(room.id).emit('action_log', `🔓 ${player.name}, $${unmortgageCost} ödeyerek ${square.name} mülkünün İPOTEĞİNİ KALDIRDI!`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // Tapuyu İpotek Bedeline (%50) Bankaya Satma
  socket.on('sell_property_to_bank', ({ squareId }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const square = boardData.find(s => s.id === squareId);
    if (!square || !player.properties.includes(square.id)) return;

    if (square.type === 'property' && square.color) {
      const colorSquares = boardData.filter(sq => sq.type === 'property' && sq.color === square.color);
      const anyHouses = colorSquares.some(sq => (gameState.houses && gameState.houses[sq.id] > 0));
      if (anyHouses) {
        socket.emit('action_log', '⚠️ Bu grupta ev/otel bulunuyor! Tapuyu satmadan önce evleri satmalısınız.');
        return;
      }
    }

    const sellValue = Math.round(square.price * 0.5);
    player.money += sellValue;
    player.properties = player.properties.filter(id => id !== square.id);
    if (gameState.mortgaged && gameState.mortgaged[square.id]) {
      delete gameState.mortgaged[square.id];
    }
    if (gameState.houses && gameState.houses[square.id]) {
      delete gameState.houses[square.id];
    }

    io.to(room.id).emit('action_log', `💰 ${player.name}, ${square.name} tapusunu $${sellValue} bedelle Bankaya SATTI (Tapu artık sahipsiz)!`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // Oyuncunun simgesini / ikonunu anlık değiştirme
  socket.on('update_player_icon', ({ newIcon }) => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player || !newIcon) return;

    const oldIcon = player.icon || '🦖';
    player.icon = newIcon;
    io.to(room.id).emit('action_log', `🎭 ${player.name} piyon simgesini değiştirdi: ${oldIcon} ➔ ${newIcon}`);
    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  // İflas Etme (Oyundan Çekilme ve Malvarlığı Devri)
  socket.on('declare_bankruptcy', () => {
    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (!player) return;

    const payment = gameState.pendingPayment;
    if (payment && payment.playerId === socket.id && payment.recipientId && payment.recipientId !== 'bank') {
      const recipient = gameState.players.find(p => p.id === payment.recipientId);
      if (recipient) {
        recipient.properties.push(...player.properties);
        io.to(room.id).emit('action_log', `💥 İFLAS! ${player.name} borcunu ödeyemedi ve iflas etti! Tüm tapuları ${recipient.name} oyuncusuna devredildi.`);
      }
    } else {
      io.to(room.id).emit('action_log', `💥 İFLAS! ${player.name} bankaya karşı iflas etti ve oyundan çekildi. Tüm tapuları bankaya döndü.`);
    }

    player.properties.forEach(sqId => {
      if (gameState.houses && gameState.houses[sqId]) delete gameState.houses[sqId];
      if (gameState.mortgaged && gameState.mortgaged[sqId]) delete gameState.mortgaged[sqId];
    });

    gameState.pendingPayment = null;
    gameState.players = gameState.players.filter(p => p.id !== socket.id);

    // İflas eden oyuncuya doğrudan çıkış ve bilgilendirme sinyali gönder
    socket.emit('bankrupt_success', '💥 İflas ettiniz ve oyundan çekildiniz. Ana salona dönüyorsunuz.');

    if (gameState.players.length === 1) {
      io.to(room.id).emit('action_log', `🏆 OYUN BİTTİ! ${gameState.players[0].name} iflas etmeden kalan son oyuncu oldu ve MONOPOLY'Yİ KAZANDI!`);
    } else if (gameState.players.length > 0) {
      gameState.turnIndex = gameState.turnIndex % gameState.players.length;
    }

    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });

  socket.on('disconnect', () => {
    console.log('Oyuncu bağlantısı kesildi:', socket.id);
    onlineUsers.delete(socket.id);
    broadcastOnlineUsers();

    const room = getRoom(socket);
    if (!room) return;
    const gameState = room.gameState;
    const player = gameState.players.find(p => p.id === socket.id);
    if (player) {
      player.online = false;
      player.disconnectTime = Date.now();
      io.to(room.id).emit('action_log', `🌐 ${player.name} bağlantısı geçici olarak kesildi (Oyun durumuna kaydedildi).`);
    }

    saveGamesToDisk();
    io.to(room.id).emit('game_state_update', {
      ...gameState,
      roomInfo: { id: room.id, name: room.name, host: room.host, maxPlayers: room.maxPlayers }
    });
  });
});

// ==========================================
// ARAYÜZÜ (React build) AYNI SUNUCUDAN SERVİS ET
// Yayında arayüz ve API tek adresten çalışır; böylece CORS ve HTTPS
// "karışık içerik" (mixed content) sorunları hiç doğmaz.
// Geliştirmede public klasörü olmadığı için bu blok devreye girmez.
// ==========================================
const PUBLIC_DIR = path.join(__dirname, 'public');

if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));

  // React Router adresleri (örn. /oyun) tarayıcıda doğrudan açıldığında da index.html dönmeli.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor...`);
});
