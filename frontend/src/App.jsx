import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import Board from './components/Board';
import { boardData } from './boardData';
import { soundManager } from './utils/soundManager';
import './index.css';

// Sunucu adresi:
//  - Yayında (build): arayüz ile sunucu aynı adresten servis edildiği için boş kalır,
//    istekler /api/... şeklinde göreli gider. Böylece HTTPS'te karışık içerik sorunu olmaz.
//  - Geliştirmede (npm run dev): sunucu 3001 portunda ayrı çalışır. Dinamik IP sayesinde
//    aynı Wi-Fi'daki diğer bilgisayar ve telefonlar da bağlanabilir.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? `${window.location.protocol}//${window.location.hostname}:3001`;

// Sayfanın servis edildiği taban yol: kökte "" , alt yolda "/~kullanici" gibi.
// Sunucuya giden istekler de bu tabana göre yollanır.
const APP_BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '');
const API_BASE = BACKEND_URL || APP_BASE;
// Taşıma türü socket.io'nun kendi sırasına bırakıldı: önce polling ile bağlanır,
// ardından WebSocket'e yükseltmeyi kendi dener. Yayındaki sunucu (LiteSpeed) şu an
// yükseltmeyi tamamlamadığı için bağlantı polling'de kalıyor; sıra tabanlı bir oyun
// için bu yeterli. Sunucu ileride WebSocket'i düzgün desteklerse kendiliğinden geçer.
const socket = io(BACKEND_URL || undefined, { path: `${APP_BASE}/socket.io` });

// Oyuncuların seçebileceği piyon simgeleri (Klasik ve Eğlenceli Monopoly Piyonları)
const ICONS = [
  '🚗', '👒', '🐕', '🚢',
  '🐈', '🦖', '🍔', '🎸',
  '👑', '🚀', '💎', '🎲',
  '🍕', '🤖', '👻', '💻'
];

// Oyuncunun sahip olduğu arsaları Renk Grubuna / Türüne göre grupla (UX Birleşimi Deneyimi)
const groupPropertiesByColor = (propIds) => {
  if (!propIds || !propIds.length) return [];
  const groups = {};
  propIds.forEach(id => {
    const sq = boardData.find(s => s.id === id);
    if (!sq) return;
    const key = sq.color || sq.type || 'other';
    if (!groups[key]) {
      groups[key] = {
        color: sq.color || '#57606f',
        type: sq.type,
        items: []
      };
    }
    groups[key].items.push(sq);
  });
  return Object.values(groups);
};

const hasFullColorSetFront = (playerProps, color) => {
  if (!playerProps || !color) return false;
  const colorSquares = boardData.filter(sq => sq.type === 'property' && sq.color === color);
  if (colorSquares.length === 0) return false;
  return colorSquares.every(sq => playerProps.includes(sq.id));
};

function App() {
  const [gameState, setGameState] = useState(null);
  const [playerName, setPlayerName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('🦖');
  const [inGame, setInGame] = useState(false);
  const [logs, setLogs] = useState([]);
  const [diceResult, setDiceResult] = useState(null);
  const [propertyOffer, setPropertyOffer] = useState(null);
  const [auctionState, setAuctionState] = useState(null);
  const [bankTx, setBankTx] = useState(null);
  const [drawnCard, setDrawnCard] = useState(null);
  const [cardFlipping, setCardFlipping] = useState(false);
  const [activePaymentModal, setActivePaymentModal] = useState(null);
  
  // Üyelik / Giriş Sistemi stateleri
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('monopoly_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [authTab, setAuthTab] = useState('login'); // 'login', 'register', 'guest'
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Oda (Masa) Lobi Stateleri
  const [roomsList, setRoomsList] = useState([]);
  const [newRoomName, setNewRoomName] = useState('');
  const [showCreateRoom, setShowCreateRoom] = useState(false);

  // 3. Online Kullanıcılar & 4. Masaya Davet & 5. Lobi / Masa Sohbet
  const [onlineUsersList, setOnlineUsersList] = useState([]);
  const [pendingInvite, setPendingInvite] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showIconSelector, setShowIconSelector] = useState(false);
  const [showAssetManager, setShowAssetManager] = useState(false);
  const [confirmRoomKillId, setConfirmRoomKillId] = useState(null);

  const inGameRef = useRef(false);
  const gameStateRef = useRef(null);
  useEffect(() => {
    inGameRef.current = inGame;
    gameStateRef.current = gameState;
  }, [inGame, gameState]);

  useEffect(() => {
    const username = currentUser ? currentUser.username : playerName;
    if (username && username.trim()) {
      socket.emit('register_online', { username, icon: selectedIcon });
    }
  }, [currentUser, playerName, selectedIcon]);

  useEffect(() => {
    if (inGame) return;
    const fetchRooms = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rooms`);
        const data = await res.json();
        if (data.success) {
          setRoomsList(data.rooms);
        }
      } catch (err) {}
    };
    fetchRooms();
    socket.on('rooms_updated', fetchRooms);
    const interval = setInterval(fetchRooms, 800);
    return () => {
      socket.off('rooms_updated', fetchRooms);
      clearInterval(interval);
    };
  }, [inGame]);

  // Zar ve piyon hareketi devam ederken açılır kartların/modalların erken gelmesini önle
  const isAnimatingRef = useRef(false);
  const [isRollingOrMoving, setIsRollingOrMoving] = useState(false);
  const lastCardTimeRef = useRef(0);
  const cardDelayRef = useRef(2500);

  // Panellerin açık/kapalı durumu - mobilde tahtayı tam ekran açmak için varsayılan olarak kapalı başlar
  const [leftOpen, setLeftOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth > 900);
  const [rightOpen, setRightOpen] = useState(() => typeof window !== 'undefined' && window.innerWidth > 900);

  const toggleLeft = () => {
    const nextState = !leftOpen;
    setLeftOpen(nextState);
    if (nextState && typeof window !== 'undefined' && window.innerWidth <= 900) {
      setRightOpen(false);
    }
  };

  const toggleRight = () => {
    const nextState = !rightOpen;
    setRightOpen(nextState);
    if (nextState && typeof window !== 'undefined' && window.innerWidth <= 900) {
      setLeftOpen(false);
    }
  };
  const [isMuted, setIsMuted] = useState(soundManager.isMuted());
  const [volume, setVolumeState] = useState(soundManager.getVolume());
  const [showVolumePopup, setShowVolumePopup] = useState(false);

  const handleToggleSound = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  };

  useEffect(() => {
    socket.on('connect', () => {
      console.log('Socket bağlandı / yenilendi:', socket.id);
      if (inGameRef.current) {
        const username = currentUser ? currentUser.username : playerName;
        const roomId = gameStateRef.current?.roomInfo?.id || 'room_default';
        if (username) {
          socket.emit('join_game', {
            name: username,
            icon: selectedIcon || '🦖',
            roomId: roomId
          });
        }
      }
    });

    socket.on('game_state_update', (state) => {
      setGameState(state);
      if (state.pendingOffer) {
        const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
        setTimeout(() => {
          setPropertyOffer(state.pendingOffer);
        }, delay);
      } else {
        setPropertyOffer(null);
      }
      if (state.pendingPayment) {
        const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
        setTimeout(() => {
          setActivePaymentModal(state.pendingPayment);
        }, delay);
      } else {
        setActivePaymentModal(null);
      }
      setAuctionState(state.auction || null);
    });

    socket.on('pending_payment', (payment) => {
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
      setTimeout(() => {
        soundManager.playCoin();
        setActivePaymentModal(payment);
      }, delay);
    });

    socket.on('property_offer', (offer) => {
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
      setTimeout(() => {
        soundManager.playBid();
        setPropertyOffer(offer);
      }, delay);
    });

    socket.on('auction_update', (auction) => {
      soundManager.playBid();
      setAuctionState(auction);
    });

    socket.on('card_drawn', (card) => {
      const now = Date.now();
      if (now - lastCardTimeRef.current < 1500) return; // Mükerrer kart açılışını engelle
      lastCardTimeRef.current = now;

      // Piyonun tahtada hedefe adım adım yürüme süresini (zar dönme süresi + 180ms x adım sayısı + 350ms) bekle ki KART ANCAK PİYON KAREYE VARDIĞINDA AÇILSIN!
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2600) : 0;
      setTimeout(() => {
        soundManager.playCardDraw();
        setDrawnCard(card);
        setCardFlipping(true);
        setTimeout(() => {
          setCardFlipping(false);
        }, 900);
        setTimeout(() => {
          setDrawnCard(prev => (prev === card ? null : prev));
        }, 2700);
      }, delay);
    });

    socket.on('bank_transaction', (tx) => {
      soundManager.playCoin();
      setBankTx(tx);
      setTimeout(() => {
        setBankTx(null);
      }, 4500);
    });

    socket.on('action_log', (msg) => {
      setLogs((prev) => [...prev, msg]);
    });
    
    socket.on('dice_rolled', (data) => {
      isAnimatingRef.current = true;
      setIsRollingOrMoving(true);
      const totalSteps = (data && data.total) ? data.total : 7;
      // İLK ÖNCE ZAR ATILSIN SONRA PİYON İLERLESİN: Zar ekrandan gitme süresi (1350ms) + (adım sayısı * 180ms) + 350ms tampon = Piyonun yürüme süresinin sonu
      const moveDuration = 1350 + (totalSteps * 180) + 350;
      // Zarın ekrandan gitme süresi 1350ms'dir. Kart/tapu açılışını zar tamamen gittikten ve piyon yürüdükten sonra aç
      const finalDelay = Math.max(1600, moveDuration);
      cardDelayRef.current = finalDelay;

      setDiceResult(data);
      setTimeout(() => {
        setDiceResult(null); // Zarı 1350ms sonra ekrandan kesin olarak kaldır
      }, 1350); 
      setTimeout(() => {
        isAnimatingRef.current = false;
        setIsRollingOrMoving(false);
      }, finalDelay + 1200);
    });

    socket.on('game_full', () => {
      setInGame(false);
    });

    socket.on('room_killed', () => {
      setInGame(false);
    });

    socket.on('bankrupt_success', () => {
      setInGame(false);
    });

    socket.on('online_users_update', (list) => {
      setOnlineUsersList(list);
    });

    socket.on('table_invite', (invite) => {
      soundManager.playCoin();
      setPendingInvite(invite);
    });

    socket.on('chat_message', (chatMsg) => {
      setChatMessages((prev) => [...prev.slice(-49), chatMsg]);
    });

    return () => {
      socket.off('game_state_update');
      socket.off('property_offer');
      socket.off('auction_update');
      socket.off('action_log');
      socket.off('dice_rolled');
      socket.off('game_full');
      socket.off('room_killed');
      socket.off('online_users_update');
      socket.off('table_invite');
      socket.off('chat_message');
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!usernameInput.trim() || !passwordInput.trim()) {
      setAuthError('Kullanıcı adı ve şifre zorunludur!');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput })
      });
      const data = await res.json();
      if (!data.success) {
        setAuthError(data.message || 'Giriş başarısız!');
      } else {
        soundManager.playCardDraw();
        localStorage.setItem('monopoly_user', JSON.stringify(data.user));
        setCurrentUser(data.user);
        setPlayerName(data.user.username);
        if (data.user.icon) setSelectedIcon(data.user.icon);
      }
    } catch (err) {
      setAuthError('Sunucuya bağlanılamadı. Lütfen backend sunucunun çalıştığından emin olun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!usernameInput.trim() || !passwordInput.trim()) {
      setAuthError('Kullanıcı adı ve şifre zorunludur!');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput, icon: selectedIcon })
      });
      const data = await res.json();
      if (!data.success) {
        setAuthError(data.message || 'Kayıt başarısız!');
      } else {
        soundManager.playCash();
        localStorage.setItem('monopoly_user', JSON.stringify(data.user));
        setCurrentUser(data.user);
        setPlayerName(data.user.username);
      }
    } catch (err) {
      setAuthError('Sunucuya bağlanılamadı. Lütfen backend sunucunun çalıştığından emin olun.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestJoin = (e) => {
    e.preventDefault();
    if (playerName.trim()) {
      soundManager.playCardDraw();
      socket.emit('join_game', { name: playerName, icon: selectedIcon, roomId: 'room_default' });
      setInGame(true);
    } else {
      setAuthError('Lütfen bir oyuncu adı yazın.');
    }
  };

  const isRoomCreatorAllowed = () => {
    const name = currentUser ? currentUser.username : playerName;
    if (!name) return false;
    const clean = name.trim().toLowerCase();
    return clean.includes('burhan') || clean === 'admin' || clean === 'memo';
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRoomName.trim(),
          host: currentUser ? currentUser.username : (playerName || 'Misafir'),
          maxPlayers: 4
        })
      });
      const data = await res.json();
      if (data.success) {
        soundManager.playCardDraw();
        socket.emit('join_game', {
          name: currentUser ? currentUser.username : (playerName || 'Misafir'),
          icon: currentUser ? (currentUser.icon || '🦖') : selectedIcon,
          roomId: data.room.id
        });
        setInGame(true);
        setShowCreateRoom(false);
        setNewRoomName('');
      } else {
        alert(data.message || 'Masa oluşturulamadı!');
      }
    } catch (err) {
      console.error('Masa oluşturulamadı!');
    }
  };

  const handleJoinRoom = (room) => {
    soundManager.playCardDraw();
    socket.emit('join_game', {
      name: currentUser ? currentUser.username : (playerName || 'Misafir'),
      icon: currentUser ? (currentUser.icon || '🦖') : selectedIcon,
      roomId: room.id || room
    });
    setInGame(true);
    if (pendingInvite) setPendingInvite(null);
  };

  const handleKillRoom = (roomId, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    soundManager.playClick();
    // Butona basıldığında onay sormadan DİREKT 0 ms'de odayı sil!
    executeKillRoom(roomId);
  };

  const executeKillRoom = async (roomId) => {
    // 0 MS ANLIK OPTİMİSTİK GÜNCELLEME: Odayı anında ekrandaki listeden sil!
    setRoomsList((prev) => prev.filter((r) => r.id !== roomId));
    setConfirmRoomKillId(null);
    try {
      const res = await fetch(`${API_BASE}/api/rooms/${roomId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        socket.emit('kill_room', { roomId });
        setInGame(false);
      }
    } catch (err) {
      socket.emit('kill_room', { roomId });
      setInGame(false);
    }
  };

  const handleInviteUser = (targetSocketId, targetUserName) => {
    const userRoomId = socket.roomId || 'room_default';
    const activeRoom = roomsList.find(r => r.id === userRoomId) || { name: 'Genel Oyun Masası' };
    socket.emit('invite_to_table', {
      targetSocketId,
      roomId: userRoomId,
      roomName: activeRoom.name,
      senderName: currentUser ? currentUser.username : (playerName || 'Misafir')
    });
    console.log(`${targetUserName} adlı oyuncuya davet gönderildi! ✉️`);
  };

  const handleSendChat = (e, scope = 'lobby') => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    socket.emit('send_chat', {
      message: chatInput.trim(),
      scope,
      roomId: scope === 'room' ? socket.roomId : null,
      sender: currentUser ? currentUser.username : (playerName || 'Misafir'),
      icon: selectedIcon
    });
    setChatInput('');
  };

  const lastRollClickRef = useRef(0);
  const handleRollDice = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const now = Date.now();
    if (now - lastRollClickRef.current < 1500) return;
    if (isAnimatingRef.current || isRollingOrMoving || diceResult) return;
    lastRollClickRef.current = now;
    soundManager.playCoin();
    socket.emit('roll_dice');
  };

  if (!inGame) {
    return (
      <div className="app-container" style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(180deg, #48cae4 0%, #90e0ef 45%, #ade8f4 75%, #caf0f8 100%)' }}>

        {currentUser ? (
          <div className="login-box glass-panel" style={{ maxWidth: '640px', width: '92%', textAlign: 'center', position: 'relative', zIndex: 10, margin: '10px auto', padding: '16px 20px', boxShadow: '0 20px 50px rgba(0,0,0,0.22), 0 0 30px rgba(9, 132, 227, 0.15)' }}>
            <h1 className="title" style={{ fontSize: '1.8rem', marginBottom: '2px' }}>MONOPOLY</h1>
            <p className="subtitle" style={{ fontSize: '0.84rem', margin: '0 0 10px 0' }}>Masaüstü Oyun Deneyimi &nbsp;|&nbsp; 🎲 Lobi Salonu</p>

            {/* Hoş Geldin Üst Kartı */}
            <div style={{ padding: '12px 18px', background: 'rgba(9, 132, 227, 0.08)', borderRadius: '16px', border: '2px solid rgba(9, 132, 227, 0.28)', margin: '10px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ fontSize: '2.6rem' }}>{currentUser.icon || '🦖'}</div>
                <div style={{ textAlign: 'left' }}>
                  <h2 style={{ color: '#2f3542', margin: 0, fontSize: '1.45rem' }}>Hoş Geldin, {currentUser.username}!</h2>
                  <p style={{ margin: '2px 0 0 0', color: '#747d8c', fontSize: '0.83rem', fontWeight: 600 }}>🎲 Monopoly Lobi Salonunda masalara katıl veya kendi oyununu kur.</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', fontSize: '0.84rem', color: '#57606f', fontWeight: 700 }}>
                <span style={{ background: '#fff', padding: '6px 12px', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.06)' }}>
                  🎮 Oyun: <strong style={{ color: '#0984e3' }}>{currentUser.gamesPlayed || 0}</strong>
                </span>
                <span style={{ background: '#fff', padding: '6px 12px', borderRadius: '10px', boxShadow: '0 2px 6px rgba(0,0,0,0.06)' }}>
                  👑 Galibiyet: <strong style={{ color: '#2ed573' }}>{currentUser.wins || 0}</strong>
                </span>
              </div>
            </div>

            {/* Geniş 2 Sütunlu Lobi İçeriği */}
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '12px', textAlign: 'left' }}>
              {/* SOL SÜTUN: Masalar ve Yeni Masa Kur */}
              <div style={{ flex: '1 1 47%', minWidth: '260px', background: 'rgba(255, 255, 255, 0.45)', padding: '14px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, fontWeight: 800 }}>🏠 Açık Oyun Masaları</h3>
                  {isRoomCreatorAllowed() && (
                    <button
                      onClick={() => setShowCreateRoom(!showCreateRoom)}
                      style={{ background: '#0984e3', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '10px', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(9, 132, 227, 0.3)' }}
                    >
                      {showCreateRoom ? '✖ İptal' : '➕ Yeni Masa Kur'}
                    </button>
                  )}
                </div>

                {showCreateRoom && isRoomCreatorAllowed() && (
                  <form onSubmit={handleCreateRoom} style={{ background: '#fff', padding: '14px', borderRadius: '14px', marginBottom: '14px', border: '2px solid #0984e3', boxShadow: '0 4px 12px rgba(9, 132, 227, 0.1)' }}>
                    <label style={{ display: 'block', fontSize: '0.86rem', fontWeight: 700, color: '#485460', marginBottom: '8px' }}>Masa Adı Belirleyin:</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        placeholder="Örn: Aile Masası, Babamla Oyun..."
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        className="login-input"
                        style={{ margin: 0, fontSize: '0.92rem', padding: '10px 14px' }}
                        maxLength={30}
                      />
                      <button type="submit" style={{ background: '#00cec9', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        Aç ve Gir 🚀
                      </button>
                    </div>
                  </form>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '310px', overflowY: 'auto', paddingRight: '4px' }}>
                  {roomsList.length === 0 ? (
                    <div style={{ background: '#fff', padding: '24px 16px', borderRadius: '12px', textAlign: 'center', color: '#747d8c', fontSize: '0.92rem', border: '1px dashed #ced6e0' }}>
                      Henüz açık masa bulunmuyor... Yeni Masa Kur butonuna tıklayarak ilk masayı aç!
                    </div>
                  ) : (
                    roomsList.map(r => (
                      <div
                        key={r.id}
                        style={{
                          background: '#fff',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: '1px solid rgba(0,0,0,0.08)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                        }}
                      >
                        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                          <div style={{ fontWeight: 800, color: '#2f3542', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {r.name} {r.playerCount > 0 ? <span style={{fontSize:'0.7rem', background:'#eccc68', color:'#2f3542', padding:'1px 6px', borderRadius:'8px', marginLeft:'6px', fontWeight:700}}>💾 Kayıtlı Oyun</span> : null}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#747d8c', marginTop: '3px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              👑 Kurucu: <strong style={{ color: '#2f3542' }}>{r.host === 'Sistem' || !r.host ? 'Memo' : r.host}</strong>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                              <span style={{ fontSize: '0.76rem', color: '#57606f', fontWeight: 700 }}>👥 Oyuncu:</span>
                              <span style={{ background: '#e8f4fd', color: '#0984e3', padding: '1px 7px', borderRadius: '6px', fontWeight: 800, fontSize: '0.76rem', whiteSpace: 'nowrap', display: 'inline-block' }}>
                                {r.playerCount} / {r.maxPlayers} Kişi
                              </span>
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => handleJoinRoom(r)}
                            style={{
                              background: r.playerCount >= r.maxPlayers ? '#a4b0be' : 'linear-gradient(135deg, #0984e3, #00a8ff)',
                              color: '#fff',
                              border: 'none',
                              padding: '6px 10px',
                              borderRadius: '8px',
                              fontWeight: 700,
                              fontSize: '0.78rem',
                              cursor: r.playerCount >= r.maxPlayers ? 'not-allowed' : 'pointer',
                              boxShadow: '0 2px 5px rgba(9, 132, 227, 0.25)',
                              whiteSpace: 'nowrap'
                            }}
                            disabled={r.playerCount >= r.maxPlayers}
                          >
                            {r.playerCount >= r.maxPlayers ? 'Dolu' : 'Katıl 🚀'}
                          </button>
                          {r.id !== 'room_default' && r.host === currentUser.username && (
                            <button
                              type="button"
                              onClick={(e) => handleKillRoom(r.id, e)}
                              style={{
                                background: '#ff4757',
                                color: '#fff',
                                border: 'none',
                                padding: '6px 8px',
                                borderRadius: '8px',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                              }}
                              title="Masayı Kapat ve Sil"
                            >
                              🗑️ Sil
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* SAĞ SÜTUN: Çevrimiçi Oyuncular ve Sohbet */}
              <div style={{ flex: '1 1 47%', minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* 🟢 Çevrimiçi Kullanıcılar */}
                <div style={{ background: 'rgba(255, 255, 255, 0.45)', padding: '14px 16px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
                  <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, marginBottom: '8px', fontWeight: 800 }}>
                    🟢 Çevrimiçi Oyuncular ({onlineUsersList.length})
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '115px', overflowY: 'auto' }}>
                    {onlineUsersList.map(u => (
                      <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '8px 12px', borderRadius: '10px', border: '1px solid rgba(0,0,0,0.06)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#2f3542' }}>
                          <span style={{ marginRight: '6px' }}>{u.icon}</span>
                          {u.username} {u.username === currentUser.username ? '(Sen)' : ''}
                          <span style={{ fontSize: '0.78rem', color: u.roomId ? '#e84118' : '#2ed573', marginLeft: '8px' }}>
                            {u.roomId ? '🎮 Oyunda' : '🟢 Lobide'}
                          </span>
                        </div>
                        {u.username !== currentUser.username && (
                          <button
                            type="button"
                            onClick={() => handleInviteUser(u.id, u.username)}
                            style={{ background: '#00cec9', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '8px', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                          >
                            ✉️ Davet Et
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 💬 Genel Lobi Sohbet Alanı (Chat) */}
                <div style={{ background: 'rgba(255, 255, 255, 0.45)', padding: '14px 16px', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
                  <h3 style={{ fontSize: '0.98rem', color: '#2f3542', margin: 0, marginBottom: '8px', fontWeight: 800 }}>
                    💬 Genel Lobi Sohbeti
                  </h3>
                  <div style={{ background: '#fff', borderRadius: '12px', padding: '8px 12px', height: '115px', overflowY: 'auto', border: '1px solid #dfe4ea', marginBottom: '8px', textAlign: 'left' }}>
                    {chatMessages.filter(m => m.scope === 'lobby').length === 0 ? (
                      <div style={{ color: '#a4b0be', fontSize: '0.82rem', textAlign: 'center', marginTop: '35px' }}>Sohbet sessiz... İlk mesajı sen yaz!</div>
                    ) : (
                      chatMessages.filter(m => m.scope === 'lobby').map((m, idx) => (
                        <div key={idx} style={{ marginBottom: '6px', fontSize: '0.84rem' }}>
                          <span style={{ color: '#747d8c', fontSize: '0.75rem', marginRight: '6px' }}>[{m.time}]</span>
                          <strong>{m.icon} {m.sender}:</strong> <span>{m.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => handleSendChat(e, 'lobby')} style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Lobiye bir mesaj yaz..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="login-input"
                      style={{ margin: 0, fontSize: '0.88rem', padding: '8px 12px' }}
                      maxLength={100}
                    />
                    <button type="submit" style={{ background: '#0984e3', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      Gönder 📨
                    </button>
                  </form>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                localStorage.removeItem('monopoly_user');
                setCurrentUser(null);
                setUsernameInput('');
                setPasswordInput('');
              }}
              style={{ background: 'transparent', border: 'none', color: '#e84118', marginTop: '16px', cursor: 'pointer', fontWeight: 700, textDecoration: 'underline', fontSize: '0.92rem' }}
            >
              Farklı Hesapla Giriş Yap / Çıkış
            </button>
          </div>
        ) : (
          <div className="login-box glass-panel" style={{ maxWidth: '440px' }}>
            <h1 className="title">MONOPOLY</h1>
            <p className="subtitle">Masaüstü Oyun Deneyimi</p>

            {/* Sekmeler */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', background: 'rgba(0,0,0,0.05)', padding: '5px', borderRadius: '14px' }}>
              <button
                type="button"
                onClick={() => { setAuthTab('login'); setAuthError(''); }}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: authTab === 'login' ? '#0984e3' : 'transparent',
                  color: authTab === 'login' ? '#fff' : '#57606f',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                🔑 Giriş Yap
              </button>
              <button
                type="button"
                onClick={() => { setAuthTab('register'); setAuthError(''); }}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: authTab === 'register' ? '#0984e3' : 'transparent',
                  color: authTab === 'register' ? '#fff' : '#57606f',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                ✨ Kayıt Ol
              </button>
              <button
                type="button"
                onClick={() => { setAuthTab('guest'); setAuthError(''); }}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  background: authTab === 'guest' ? '#0984e3' : 'transparent',
                  color: authTab === 'guest' ? '#fff' : '#57606f',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                🏃 Misafir
              </button>
            </div>

            {authError && (
              <div style={{ padding: '10px 14px', background: 'rgba(232, 65, 24, 0.12)', border: '1px solid #e84118', borderRadius: '10px', color: '#e84118', fontSize: '0.88rem', fontWeight: 700, marginBottom: '15px', textAlign: 'center' }}>
                ⚠️ {authError}
              </div>
            )}

            {authTab === 'login' && (
              <form onSubmit={handleLogin}>
                <input
                  type="text"
                  placeholder="Kullanıcı Adınız..."
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="login-input"
                  maxLength={20}
                />
                <input
                  type="password"
                  placeholder="Şifreniz..."
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="login-input"
                  style={{ marginTop: '10px' }}
                />
                <button type="submit" className="login-btn" disabled={authLoading} style={{ marginTop: '20px', width: '100%' }}>
                  {authLoading ? 'GİRİŞ YAPILIYOR...' : '🔑 GİRİŞ YAP VE OYNA'}
                </button>
              </form>
            )}

            {authTab === 'register' && (
              <form onSubmit={handleRegister}>
                <input
                  type="text"
                  placeholder="Kullanıcı Adı Belirleyin..."
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="login-input"
                  maxLength={20}
                />
                <input
                  type="password"
                  placeholder="Şifre Belirleyin..."
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="login-input"
                  style={{ marginTop: '10px' }}
                />

                <div style={{ margin: '18px 0 10px 0' }}>
                  <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, color: '#485460', marginBottom: '8px', textAlign: 'left' }}>
                    Piyon Simgesi Seçin:
                  </label>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    {ICONS.map((icon) => (
                      <button
                        type="button"
                        key={icon}
                        onClick={() => setSelectedIcon(icon)}
                        style={{
                          fontSize: '1.4rem',
                          padding: '6px 8px',
                          borderRadius: '10px',
                          border: selectedIcon === icon ? '3px solid #0984e3' : '2px solid rgba(0,0,0,0.08)',
                          background: selectedIcon === icon ? 'rgba(9, 132, 227, 0.15)' : '#ffffff',
                          cursor: 'pointer',
                          transform: selectedIcon === icon ? 'scale(1.12)' : 'scale(1)',
                          transition: 'all 0.2s ease',
                          boxShadow: selectedIcon === icon ? '0 4px 10px rgba(9, 132, 227, 0.3)' : '0 2px 4px rgba(0,0,0,0.05)'
                        }}
                        title="Bu simgeyi seç"
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                <button type="submit" className="login-btn" disabled={authLoading} style={{ marginTop: '15px', width: '100%', background: 'linear-gradient(135deg, #27ae60, #2ed573)' }}>
                  {authLoading ? 'HESAP OLUŞTURULUYOR...' : '✨ KAYIT OL VE GİRİŞ YAP'}
                </button>
              </form>
            )}

            {authTab === 'guest' && (
              <form onSubmit={handleGuestJoin}>
                <input
                  type="text"
                  placeholder="Misafir Oyuncu Adınız..."
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="login-input"
                  maxLength={15}
                />

                <div style={{ margin: '18px 0 10px 0' }}>
                  <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, color: '#485460', marginBottom: '8px', textAlign: 'left' }}>
                    Piyon Simgesi Seçin:
                  </label>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    {ICONS.map((icon) => (
                      <button
                        type="button"
                        key={icon}
                        onClick={() => setSelectedIcon(icon)}
                        style={{
                          fontSize: '1.4rem',
                          padding: '6px 8px',
                          borderRadius: '10px',
                          border: selectedIcon === icon ? '3px solid #0984e3' : '2px solid rgba(0,0,0,0.08)',
                          background: selectedIcon === icon ? 'rgba(9, 132, 227, 0.15)' : '#ffffff',
                          cursor: 'pointer',
                          transform: selectedIcon === icon ? 'scale(1.12)' : 'scale(1)',
                          transition: 'all 0.2s ease',
                          boxShadow: selectedIcon === icon ? '0 4px 10px rgba(9, 132, 227, 0.3)' : '0 2px 4px rgba(0,0,0,0.05)'
                        }}
                        title="Bu simgeyi seç"
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                <button type="submit" className="login-btn" style={{ marginTop: '15px', width: '100%', background: '#636e72' }}>
                  🏃 MİSAFİR OLARAK OYNA
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    );
  }

  const activePlayer = gameState?.players[gameState?.turnIndex];
  const isMyTurn = activePlayer && activePlayer.id === socket.id;

  return (
    <div className="app-container game-layout">
      {/* Oyun İçi Masa Bilgisi ve Lobiye Dön Butonu */}
      <div
        className="table-info-badge"
        style={{
          position: 'fixed',
          top: '6px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999999,
          background: 'rgba(255, 255, 255, 0.98)',
          padding: '4px 14px',
          borderRadius: '35px',
          boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          border: '1px solid rgba(0,0,0,0.08)',
          fontWeight: 700,
          fontSize: '0.74rem',
          color: '#2f3542',
          flexWrap: 'wrap',
          maxWidth: 'min(94vw, 780px)',
          pointerEvents: 'auto'
        }}
      >
        <span>🏠 <strong>{gameState?.roomInfo?.name || 'Genel Masa'}</strong></span>
        <span style={{ color: '#ced6e0' }}>|</span>
        <span>👑 Kurucu: <strong style={{ color: '#0984e3' }}>{gameState?.roomInfo?.host === 'Sistem' || !gameState?.roomInfo?.host ? 'Memo' : gameState.roomInfo.host}</strong></span>
        <span style={{ color: '#ced6e0' }}>|</span>
        <span>👥 <strong>{gameState?.players?.length || 1} / {gameState?.roomInfo?.maxPlayers || 4}</strong></span>
        <span style={{ background: '#eccc68', color: '#2f3542', padding: '1px 6px', borderRadius: '10px', fontSize: '0.68rem', fontWeight: 800 }}>💾 Otomatik Kayıtlı</span>
        <button
          onClick={() => {
            soundManager.playCardDraw();
            socket.emit('leave_table');
            setInGame(false);
          }}
          style={{
            background: '#ff4757',
            color: '#fff',
            border: 'none',
            padding: '3px 10px',
            borderRadius: '16px',
            fontWeight: 700,
            fontSize: '0.72rem',
            cursor: 'pointer',
            marginLeft: '4px',
            boxShadow: '0 2px 5px rgba(255, 71, 87, 0.3)',
            pointerEvents: 'auto'
          }}
          title="Masadan ayrıl ve lobiye dön"
        >
          🚪 Lobiye Dön
        </button>
        {gameState?.roomInfo?.id !== 'room_default' && gameState?.roomInfo?.host === (currentUser ? currentUser.username : playerName) && (
          <button
            type="button"
            onClick={(e) => handleKillRoom(gameState.roomInfo.id, e)}
            style={{
              background: '#d63031',
              color: '#fff',
              border: 'none',
              padding: '3px 10px',
              borderRadius: '16px',
              fontWeight: 700,
              fontSize: '0.72rem',
              cursor: 'pointer',
              marginLeft: '4px',
              boxShadow: '0 2px 5px rgba(214, 48, 49, 0.4)',
              pointerEvents: 'auto'
            }}
            title="Masayı Kapat ve Sil"
          >
            🗑️ Masayı Kapat
          </button>
        )}
        <div style={{ position: 'relative', display: 'inline-block', marginLeft: '4px' }}>
          <button 
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              soundManager.playClick();
              setShowVolumePopup(!showVolumePopup);
            }}
            style={{
              background: isMuted ? '#e84118' : '#2ed573',
              color: '#fff',
              border: 'none',
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 5px rgba(0,0,0,0.18)',
              pointerEvents: 'auto'
            }}
            title="Ses ve Müzik Ayarları"
          >
            {isMuted ? '🔇' : (volume < 30 ? '🔈' : (volume < 70 ? '🔉' : '🔊'))}
          </button>

          {showVolumePopup && (
            <>
              <div 
                style={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  width: '100vw',
                  height: '100vh',
                  zIndex: 999999990,
                  cursor: 'default'
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowVolumePopup(false);
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '-2px',
                  right: '100%',
                  marginRight: '6px',
                  background: 'rgba(15, 23, 42, 0.95)',
                  padding: '4px 8px',
                  borderRadius: '20px',
                  boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  zIndex: 999999999,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap'
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundManager.playClick();
                    setVolumeState(0);
                    soundManager.setVolume(0);
                    setIsMuted(true);
                    setShowVolumePopup(false);
                  }}
                  style={{
                    background: (isMuted || volume === 0) ? '#e84118' : 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    border: 'none',
                    padding: '3px 9px',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  🔇 Hiç
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundManager.playClick();
                    setVolumeState(50);
                    soundManager.setVolume(0.5);
                    setIsMuted(false);
                    setShowVolumePopup(false);
                  }}
                  style={{
                    background: (!isMuted && volume > 0 && volume <= 50) ? '#0984e3' : 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    border: 'none',
                    padding: '3px 9px',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  🔉 Orta
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    soundManager.playClick();
                    setVolumeState(100);
                    soundManager.setVolume(1.0);
                    setIsMuted(false);
                    setShowVolumePopup(false);
                  }}
                  style={{
                    background: (!isMuted && volume > 50) ? '#2ed573' : 'rgba(255,255,255,0.12)',
                    color: '#fff',
                    border: 'none',
                    padding: '3px 9px',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  🔊 Fazla
                </button>
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundManager.playClick();
            setShowIconSelector(true);
          }}
          style={{
            background: 'linear-gradient(135deg, #e84393, #fd79a8)',
            color: '#fff',
            border: 'none',
            padding: '3px 10px',
            borderRadius: '16px',
            fontWeight: 700,
            fontSize: '0.72rem',
            cursor: 'pointer',
            marginLeft: '4px',
            boxShadow: '0 2px 5px rgba(232, 67, 147, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            pointerEvents: 'auto'
          }}
          title="Oyun sırasında piyon simgeni değiştir"
        >
          🎭 Piyon Seç
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundManager.playClick();
            setShowRulesModal(true);
          }}
          style={{
            background: 'linear-gradient(135deg, #0984e3, #6c5ce7)',
            color: '#fff',
            border: 'none',
            padding: '3px 10px',
            borderRadius: '16px',
            fontWeight: 700,
            fontSize: '0.72rem',
            cursor: 'pointer',
            marginLeft: '4px',
            boxShadow: '0 2px 5px rgba(9, 132, 227, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            pointerEvents: 'auto'
          }}
          title="Oyundaki tüm kurallar ve ev kuralları rehberi"
        >
          📜 Yardım ve Destek
        </button>
      </div>

      {/* Oyun İçi Sohbet (Chat) Butonu ve Açılır Pencere */}
      <div style={{ position: 'fixed', bottom: '25px', right: '25px', zIndex: 9900 }}>
        {showChatDrawer && (
          <div style={{
            background: '#ffffff',
            width: '320px',
            borderRadius: '16px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
            border: '2px solid #0984e3',
            marginBottom: '12px',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ background: '#0984e3', color: '#fff', padding: '10px 14px', fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>💬 Masa Sohbeti</span>
              <button onClick={() => setShowChatDrawer(false)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 900 }}>✕</button>
            </div>
            <div style={{ padding: '10px', height: '180px', overflowY: 'auto', background: '#f8f9fa', fontSize: '0.84rem' }}>
              {chatMessages.filter(m => m.scope === 'room').length === 0 ? (
                <div style={{ color: '#a4b0be', textAlign: 'center', marginTop: '60px' }}>Henüz masada mesaj yok...</div>
              ) : (
                chatMessages.filter(m => m.scope === 'room').map((m, idx) => (
                  <div key={idx} style={{ marginBottom: '8px' }}>
                    <span style={{ color: '#747d8c', fontSize: '0.72rem', marginRight: '5px' }}>[{m.time}]</span>
                    <strong style={{ color: '#2f3542' }}>{m.icon} {m.sender}:</strong>
                    <span style={{ marginLeft: '4px' }}>{m.message}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={(e) => handleSendChat(e, 'room')} style={{ display: 'flex', borderTop: '1px solid #dfe4ea' }}>
              <input
                type="text"
                placeholder="Masadakilere mesaj yaz..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                style={{ flex: 1, border: 'none', padding: '10px 12px', outline: 'none', fontSize: '0.85rem' }}
                maxLength={100}
              />
              <button type="submit" style={{ background: '#00cec9', color: '#fff', border: 'none', padding: '0 14px', fontWeight: 800, cursor: 'pointer' }}>
                ➤
              </button>
            </form>
          </div>
        )}
        <button
          onClick={() => setShowChatDrawer(!showChatDrawer)}
          style={{
            background: 'linear-gradient(135deg, #0984e3, #6c5ce7)',
            color: '#fff',
            border: 'none',
            padding: '12px 20px',
            borderRadius: '30px',
            fontWeight: 800,
            fontSize: '0.92rem',
            cursor: 'pointer',
            boxShadow: '0 4px 15px rgba(9, 132, 227, 0.4)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          💬 Sohbet {chatMessages.filter(m => m.scope === 'room').length > 0 ? `(${chatMessages.filter(m => m.scope === 'room').length})` : ''}
        </button>
      </div>

      {/* MASA DAVET MODALI */}
      {pendingInvite && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 11000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff', padding: '30px', borderRadius: '22px', textAlign: 'center', maxWidth: '440px', boxShadow: '0 15px 40px rgba(0,0,0,0.3)', border: '4px solid #00cec9' }}>
            <div style={{ fontSize: '3.2rem', marginBottom: '10px' }}>💌</div>
            <h2 style={{ margin: 0, color: '#2f3542', fontSize: '1.45rem', fontWeight: 900 }}>MASA DAVETİ ALDINIZ!</h2>
            <p style={{ color: '#57606f', margin: '15px 0 22px 0', fontSize: '1rem', lineHeight: '1.5' }}>
              <strong>{pendingInvite.senderName}</strong>, sizi <strong>"{pendingInvite.roomName}"</strong> masasına davet ediyor. Katılmak ister misiniz?
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={() => handleJoinRoom(pendingInvite.roomId)}
                style={{ background: 'linear-gradient(135deg, #00b894, #00cec9)', color: '#fff', border: 'none', padding: '12px 22px', borderRadius: '12px', fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0, 184, 148, 0.4)' }}
              >
                🚀 Kabul Et & Otur
              </button>
              <button
                onClick={() => setPendingInvite(null)}
                style={{ background: '#dfe6e9', color: '#2d3436', border: 'none', padding: '12px 18px', borderRadius: '12px', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer' }}
              >
                ✕ Reddet
              </button>
            </div>
          </div>
        </div>
      )}


      {/* 1. Satın Alma Fırsatı Modalı (Sadece Sırası Gelen Oyuncuya Görünür) */}
      {!diceResult && propertyOffer && propertyOffer.playerId === socket.id && (() => {
        const myPlayer = gameState?.players?.find(p => p.id === socket.id);
        const playerMoney = myPlayer?.money || 0;
        const hasEnoughMoney = playerMoney >= propertyOffer.price;

        if (!hasEnoughMoney) {
          return (
            <div className="property-offer-overlay">
              <div className="property-offer-modal" style={{ borderTop: '6px solid #c0392b', maxWidth: '360px', margin: 'auto', maxHeight: '85vh' }}>
                <div className="offer-header" style={{ backgroundColor: '#c0392b', padding: '12px 16px' }}>
                  <span style={{ fontWeight: 900, letterSpacing: '1px', fontSize: '0.72rem' }}>💸 YETERSİZ BAKİYE</span>
                  <h2 style={{ fontSize: '1.35rem', margin: '2px 0 0 0' }}>PARAN YOK!</h2>
                </div>
                <div className="offer-body" style={{ padding: '14px 16px', textAlign: 'center', gap: '6px' }}>
                  <div style={{ fontSize: '2.4rem', marginBottom: '2px' }}>🚫</div>
                  <h3 style={{ margin: '0 0 4px 0', color: '#2f3542', fontSize: '1.25rem', fontWeight: 900 }}>
                    {propertyOffer.name}
                  </h3>
                  <div className="offer-price-tag" style={{ color: '#c0392b', margin: '4px auto', background: 'rgba(192, 57, 43, 0.08)', padding: '4px 14px', borderRadius: '14px', display: 'inline-block', fontSize: '1.05rem' }}>
                    ${propertyOffer.price}
                  </div>
                  <div style={{
                    background: '#f8f9fa',
                    border: '1px solid #dfe4ea',
                    borderRadius: '12px',
                    padding: '8px 12px',
                    margin: '6px 0',
                    display: 'flex',
                    justifyContent: 'space-around',
                    alignItems: 'center'
                  }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.72rem', color: '#747d8c', fontWeight: 700 }}>SENİN BAKİYEN</div>
                      <div style={{ fontSize: '1.05rem', color: '#c0392b', fontWeight: 900 }}>${playerMoney}</div>
                    </div>
                    <div style={{ width: '1px', height: '24px', background: '#dfe4ea' }} />
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.72rem', color: '#747d8c', fontWeight: 700 }}>ARSA BEDELİ</div>
                      <div style={{ fontSize: '1.05rem', color: '#2f3542', fontWeight: 900 }}>${propertyOffer.price}</div>
                    </div>
                  </div>
                  <div style={{
                    background: 'rgba(192, 57, 43, 0.08)',
                    border: '1px solid rgba(192, 57, 43, 0.25)',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    color: '#c0392b',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    lineHeight: '1.35',
                    margin: '4px 0 8px 0'
                  }}>
                    💡 Nakit paran yetersiz olduğu için bu arsayı satın alamıyor ve pas geçiyorsun.
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      socket.emit('skip_property');
                      setPropertyOffer(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '12px',
                      background: 'linear-gradient(135deg, #c0392b, #e74c3c)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '12px',
                      fontSize: '1rem',
                      fontWeight: 900,
                      cursor: 'pointer',
                      boxShadow: '0 4px 15px rgba(192, 57, 43, 0.35)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <span>✕ KAPAT VE DEVAM ET</span>
                  </button>
                </div>
              </div>
            </div>
          );
        }

        return (
          <div className="property-offer-overlay">
            <div className="property-offer-modal">
              <div className="offer-header" style={{ backgroundColor: propertyOffer.color || '#0984e3' }}>
                <span>SATIN ALMA FIRSATI</span>
                <h2>{propertyOffer.name}</h2>
              </div>
              <div className="offer-body">
                <div className="offer-price-tag">${propertyOffer.price}</div>
                <p>Bu mülk sahipsiz! Satın alarak tapusunu edinebilirsin veya istemiyorsan pas geçebilirsin.</p>

                {(() => {
                  const squareObj = boardData.find(b => b.id === propertyOffer.squareId) || propertyOffer;
                  const propRent = propertyOffer.rent || squareObj?.rent;

                  if (squareObj.type === 'station') {
                    return (
                      <div style={{
                        background: '#f8f9fa',
                        border: '1px solid #dfe4ea',
                        borderRadius: '12px',
                        padding: '8px 12px',
                        margin: '6px 0',
                        fontSize: '0.78rem',
                        textAlign: 'left',
                        color: '#2f3542',
                        lineHeight: '1.4',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                      }}>
                        <div style={{fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '6px', color: '#0984e3', display: 'flex', alignItems: 'center', gap: '5px'}}>
                          <span>🚂</span> <span>İSTASYON KİRA TARİFESİ</span>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                          <span>🔹 1 İstasyon Sahibiyseniz:</span> <strong style={{color: '#2d3436'}}>$25</strong>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                          <span>🔹 2 İstasyon Sahibiyseniz:</span> <strong style={{color: '#0984e3'}}>$50</strong>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                          <span>🔹 3 İstasyon Sahibiyseniz:</span> <strong style={{color: '#00b894'}}>$100</strong>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', padding: '2px 0'}}>
                          <span>👑 4 İstasyon Sahibiyseniz:</span> <strong style={{color: '#d63031', fontSize: '0.85rem'}}>$200</strong>
                        </div>
                      </div>
                    );
                  }

                  if (squareObj.type === 'utility') {
                    return (
                      <div style={{
                        background: '#f8f9fa',
                        border: '1px solid #dfe4ea',
                        borderRadius: '12px',
                        padding: '8px 12px',
                        margin: '6px 0',
                        fontSize: '0.78rem',
                        textAlign: 'left',
                        color: '#2f3542',
                        lineHeight: '1.4',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                      }}>
                        <div style={{fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '6px', color: '#0984e3', display: 'flex', alignItems: 'center', gap: '5px'}}>
                          <span>⚡</span> <span>KAMU TESİSİ KİRA TARİFESİ</span>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                          <span>🔹 1 Tesis Sahibiyseniz:</span> <strong style={{color: '#2d3436'}}>Zar x 4</strong>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'space-between', padding: '2px 0'}}>
                          <span>👑 2 Tesis Sahibiyseniz:</span> <strong style={{color: '#d63031', fontSize: '0.85rem'}}>Zar x 10</strong>
                        </div>
                      </div>
                    );
                  }

                  if (!propRent || !Array.isArray(propRent)) return null;
                  return (
                    <div style={{
                      background: '#f8f9fa',
                      border: '1px solid #dfe4ea',
                      borderRadius: '12px',
                      padding: '8px 12px',
                      margin: '6px 0',
                      fontSize: '0.78rem',
                      textAlign: 'left',
                      color: '#2f3542',
                      lineHeight: '1.4',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                    }}>
                      <div style={{fontWeight: 800, borderBottom: '1px solid #dfe4ea', paddingBottom: '4px', marginBottom: '5px', color: '#0984e3', display: 'flex', alignItems: 'center', gap: '5px'}}>
                        <span>📜</span> <span>KLASİK MONOPOLY KİRA TARİFESİ</span>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>🔹 İlk Kira Bedeli:</span> <strong style={{color: '#2d3436'}}>${propRent[0]}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>👑 Tam Set (Monopoly) Kirası:</span> <strong style={{color: '#0984e3'}}>${propRent[0] * 2}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>🏠 1 Ev Kirası:</span> <strong style={{color: '#00b894'}}>${propRent[1]}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>🏠 2 Ev Kirası:</span> <strong style={{color: '#00b894'}}>${propRent[2]}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>🏠 3 Ev Kirası:</span> <strong style={{color: '#00b894'}}>${propRent[3]}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed rgba(0,0,0,0.06)', padding: '2px 0'}}>
                        <span>🏠 4 Ev Kirası:</span> <strong style={{color: '#00b894'}}>${propRent[4]}</strong>
                      </div>
                      <div style={{display: 'flex', justifyContent: 'space-between', padding: '2px 0'}}>
                        <span>🏨 Otel Kirası:</span> <strong style={{color: '#d63031', fontSize: '0.85rem'}}>${propRent[5]}</strong>
                      </div>
                    </div>
                  );
                })()}

                <div className="offer-buttons" style={{flexWrap: 'wrap'}}>
                  <button className="buy-btn" onClick={() => { soundManager.playCash(); socket.emit('buy_property'); setPropertyOffer(null); }}>
                    🏡 SATIN AL (${propertyOffer.price})
                  </button>
                  <button className="skip-btn" onClick={() => { socket.emit('skip_property'); setPropertyOffer(null); }}>
                    ⏭️ İSTEMİYORUM (PAS GEÇ)
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 💸 KİRA / VERGİ / CEZA ÖDEME MODALI (Kullanıcı Tıklayarak Öder, Otomatik Değildir - Animasyon Bittikten Sonra Açılır) */}
      {!diceResult && activePaymentModal && activePaymentModal.playerId === socket.id && (() => {
        const myPlayer = gameState?.players?.find(p => p.id === socket.id);
        const playerMoney = myPlayer?.money || 0;
        const requiredAmount = activePaymentModal.amount;
        const notEnoughMoney = playerMoney < requiredAmount;

        return (
          <div className="property-offer-overlay">
            <div className="property-offer-modal" style={{ borderTop: '8px solid #e84118' }}>
              <div className="offer-header" style={{ backgroundColor: '#e84118' }}>
                <span>💸 ÖDEME YAPILMASI GEREKİYOR</span>
                <h2>{activePaymentModal.reason}</h2>
              </div>
              <div className="offer-body">
                <div className="offer-price-tag" style={{ color: '#e84118' }}>
                  ${requiredAmount}
                </div>
                <p style={{ fontSize: '1.08rem', fontWeight: 600, color: '#2f3542', margin: '15px 0' }}>
                  <strong>{activePaymentModal.squareName}</strong> hanesine geldiniz.<br/>
                  <strong style={{ color: '#e84118' }}>{activePaymentModal.recipientName}</strong> alıcısına <strong>${requiredAmount}</strong> ödemeniz gerekiyor!
                </p>

                {activePaymentModal.isUtility && (
                  <div style={{
                    background: 'linear-gradient(135deg, #1e272e, #2f3542)',
                    border: '2px solid #00cec9',
                    borderRadius: '16px',
                    padding: '18px',
                    margin: '15px 0',
                    color: '#fff',
                    textAlign: 'center',
                    boxShadow: '0 8px 25px rgba(0, 206, 201, 0.3)',
                    position: 'relative',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      display: 'inline-block',
                      background: 'rgba(0, 206, 201, 0.2)',
                      color: '#00cec9',
                      padding: '5px 14px',
                      borderRadius: '20px',
                      fontWeight: 900,
                      fontSize: '0.82rem',
                      marginBottom: '12px',
                      letterSpacing: '0.5px',
                      border: '1px solid rgba(0, 206, 201, 0.4)'
                    }}>
                      ⚡ ZAR EFEKTİYLE TESİS KİRASI HESAPLAMA
                    </div>
                    
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '12px',
                      margin: '14px 0',
                      flexWrap: 'wrap'
                    }}>
                      <div style={{
                        width: '54px',
                        height: '54px',
                        background: 'linear-gradient(135deg, #fff, #dfe4ea)',
                        color: '#2d3436',
                        borderRadius: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                        border: '2px solid #00cec9'
                      }}>
                        <span style={{ fontSize: '0.7rem', color: '#636e72' }}>1. ZAR</span>
                        <span style={{ fontSize: '1.4rem' }}>{activePaymentModal.dice1 || '🎲'}</span>
                      </div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#00cec9' }}>+</div>
                      <div style={{
                        width: '54px',
                        height: '54px',
                        background: 'linear-gradient(135deg, #fff, #dfe4ea)',
                        color: '#2d3436',
                        borderRadius: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                        border: '2px solid #00cec9'
                      }}>
                        <span style={{ fontSize: '0.7rem', color: '#636e72' }}>2. ZAR</span>
                        <span style={{ fontSize: '1.4rem' }}>{activePaymentModal.dice2 || '🎲'}</span>
                      </div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#ffeaa7' }}>=</div>
                      <div style={{
                        background: 'rgba(255, 234, 167, 0.15)',
                        border: '1px solid #ffeaa7',
                        color: '#ffeaa7',
                        padding: '8px 14px',
                        borderRadius: '12px',
                        fontWeight: 900,
                        fontSize: '1.15rem'
                      }}>
                        Zar Toplamı: {activePaymentModal.diceTotal || '0'}
                      </div>
                      <div style={{ fontSize: '1.3rem', color: '#747d8c' }}>×</div>
                      <div style={{
                        background: 'linear-gradient(135deg, #e84118, #c23616)',
                        color: '#fff',
                        padding: '8px 14px',
                        borderRadius: '12px',
                        fontWeight: 900,
                        fontSize: '1.15rem',
                        boxShadow: '0 4px 12px rgba(232, 65, 24, 0.4)'
                      }}>
                        {activePaymentModal.multiplier || 4}x Çarpan
                      </div>
                    </div>

                    <div style={{
                      fontSize: '0.9rem',
                      color: '#ced6e0',
                      marginTop: '10px',
                      background: 'rgba(0,0,0,0.25)',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      lineHeight: '1.5'
                    }}>
                      {activePaymentModal.utilsCount === 2
                        ? '👑 Mülk sahibi Sular ve Elektrik İdaresi setinin (2 Tesis) İKİSİNE DE sahip olduğu için kira ZAR TOPLAMININ 10 KATI ($' + activePaymentModal.amount + ') olarak hesaplandı!'
                        : '💡 Mülk sahibi tek tesise sahip olduğu için kira ZAR TOPLAMININ 4 KATI ($' + activePaymentModal.amount + ') olarak hesaplandı!'}
                    </div>
                  </div>
                )}

                {notEnoughMoney && (
                  <div style={{
                    background: '#fff5f5',
                    border: '1.5px solid #feb2b2',
                    padding: '12px 16px',
                    borderRadius: '14px',
                    color: '#c53030',
                    fontWeight: 700,
                    margin: '12px 0',
                    fontSize: '0.92rem',
                    textAlign: 'left',
                    lineHeight: '1.45'
                  }}>
                    💡 <strong>NAKİTİNİZ YETERSİZ (${playerMoney} / ${requiredAmount}):</strong> Hemen iflas etmenize gerek yok! <strong>"🏘️ Malvarlığını Yönet / Nakit Yarat"</strong> butonuna basarak ev satabilir veya tapunuzu bankaya satıp nakit toplayabilirsiniz.
                  </div>
                )}

                <div className="offer-buttons" style={{ flexDirection: 'column', gap: '12px', justifyContent: 'center' }}>
                  <button
                    className="buy-btn"
                    disabled={notEnoughMoney}
                    style={{
                      background: notEnoughMoney ? '#b2bec3' : 'linear-gradient(135deg, #2ed573, #26de81)',
                      boxShadow: notEnoughMoney ? 'none' : '0 8px 25px rgba(46, 213, 115, 0.5)',
                      padding: '16px 36px',
                      fontSize: '1.15rem',
                      width: '100%',
                      justifyContent: 'center',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      cursor: notEnoughMoney ? 'not-allowed' : 'pointer'
                    }}
                    onClick={() => {
                      if (!notEnoughMoney) {
                        soundManager.playCoin();
                        socket.emit('pay_pending_payment');
                        setActivePaymentModal(null);
                      }
                    }}
                  >
                    <span>{notEnoughMoney ? `❌ NAKİT YETERSİZ (${playerMoney} / ${requiredAmount})` : `💸 $${requiredAmount} ÖDE VE DEVAM ET`}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setShowAssetManager(true);
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #0984e3, #74b9ff)',
                      color: '#fff',
                      border: 'none',
                      padding: '14px 24px',
                      borderRadius: '12px',
                      fontWeight: 800,
                      fontSize: '1rem',
                      cursor: 'pointer',
                      width: '100%',
                      boxShadow: '0 4px 15px rgba(9, 132, 227, 0.35)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px'
                    }}
                  >
                    <span>🏘️ MALVARLIĞINI YÖNET & NAKİT TOPLA (Ev/Tapu Sat)</span>
                  </button>

                  {notEnoughMoney && (
                    <button
                      className="pass-btn"
                      style={{
                        background: 'rgba(235, 77, 75, 0.15)',
                        border: '1.5px solid #eb4d4b',
                        color: '#eb4d4b',
                        padding: '12px 24px',
                        fontSize: '0.95rem',
                        width: '100%',
                        justifyContent: 'center',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        cursor: 'pointer',
                        borderRadius: '12px',
                        fontWeight: 700
                      }}
                      onClick={() => {
                        soundManager.playClick();
                        socket.emit('declare_bankruptcy');
                      }}
                    >
                      <span>💥 PARAM YETMİYOR / İFLAS ET (OYUNDAN ÇEKİL)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Şans ve Kamu Fonu Kartı Modalı (3D Kart Açma Animasyonu & Alt Tarafa Büyük Yazı) */}
      {!diceResult && drawnCard && (
        <div className="card-drawn-overlay" onClick={() => { setDrawnCard(null); setCardFlipping(false); }}>
          <div 
            className={`card-3d-scene ${cardFlipping ? 'is-flipping' : 'flipped-open'}`} 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-3d-flipper">
              {/* ARKA YÜZ: Klasik Kart Sırtı */}
              <div className={`card-back-face ${drawnCard.type}`}>
                <div className="card-back-pattern">
                  <div className="card-back-emblem">
                    {drawnCard.type === 'chance' ? '❓' : drawnCard.type === 'chest' ? '🎁' : '👑'}
                  </div>
                  <h3 className="card-back-title">
                    {drawnCard.type === 'chance' ? 'ŞANS KARTI' : drawnCard.type === 'chest' ? 'KAMU FONU' : 'MONOPOLY'}
                  </h3>
                  <span className="card-back-subtitle">KART AÇILIYOR...</span>
                </div>
              </div>

              {/* ÖN YÜZ: Kartın İçeriği ve Alt Tarafa Büyük Şekilde Yazılan Öde/Al Miktarı */}
              <div className={`card-drawn-modal card-front-face ${drawnCard.type}`}>
                <div className="card-drawn-header">
                  <span>
                    {drawnCard.type === 'chance' ? '❓ ŞANS KARTI' :
                     drawnCard.type === 'chest' ? '🎁 KAMU FONU KARTI' :
                     drawnCard.type === 'parking' ? '🚗 ÜCRETSİZ OTOPARK' :
                     drawnCard.type === 'tax' ? '💸 VERGİ ÖDEMESİ' :
                     drawnCard.type === 'jail' ? '🔒 KODES ALANI' :
                     drawnCard.type === 'go' ? '🚀 BAŞLANGIÇ NOKTASI' : '🎯 ÖZEL KARE'}
                  </span>
                  <h3>{drawnCard.playerName}</h3>
                </div>
                <div className="card-drawn-body">
                  <div className="card-drawn-icon">{drawnCard.icon}</div>
                  <h2 className="card-drawn-title">{drawnCard.title}</h2>
                  <p className="card-drawn-desc">{drawnCard.description}</p>
                  
                  {/* ALT TARAFA BÜYÜK BİR ŞEKİLDE ÖRNEĞİN + 50 KAR PAYI AL / - $50 CEZA ÖDE YAZAR */}
                  <div className={`card-amount-banner ${drawnCard.amountText?.includes('-') ? 'penalty' : 'reward'}`}>
                    {drawnCard.amountText || (
                      drawnCard.title.includes('200') ? '+ $200 MAAŞ AL' :
                      drawnCard.title.includes('150') ? '+ $150 KAR PAYI AL' :
                      drawnCard.title.includes('100') && drawnCard.title.includes('öde') ? '- $100 MASRAF ÖDE' :
                      drawnCard.title.includes('100') ? '+ $100 KAZANÇ AL' :
                      drawnCard.title.includes('50') && (drawnCard.title.includes('öde') || drawnCard.title.includes('Aştın') || drawnCard.title.includes('Harcı')) ? '- $50 CEZA ÖDE' :
                      drawnCard.title.includes('50') ? '+ 50 KAR PAYI AL' :
                      drawnCard.title.includes('20') && drawnCard.title.includes('Doğum') ? 'HERKESTEN $20 AL' :
                      drawnCard.title.includes('20') ? '+ $20 ÖDÜL AL' :
                      drawnCard.type === 'jail' ? 'DOĞRUCA KODESE GİT' :
                      drawnCard.type === 'chance' ? 'ŞANS TALİMATI' : 'KAMU FONU TALİMATI'
                    )}
                  </div>

                  <button className="card-drawn-btn" onClick={() => { setDrawnCard(null); setCardFlipping(false); }}>
                    ✓ KARTI KAPAT
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Banka Ödeme / Tahsilat Bildirimi */}
      {bankTx && (
        <div className="bank-tx-toast">
          <div style={{ fontSize: '0.84rem', color: '#fff', lineHeight: '1.45' }}>
            {bankTx.type === 'salary' ? (
              <>
                <span style={{ color: '#2ed573', fontWeight: 900 }}>🏛️ BANKA ÖDEMESİ: </span>
                <strong style={{ color: '#fff' }}>{bankTx.playerName}</strong>, bankadan <strong style={{ color: '#2ed573' }}>${bankTx.amount}</strong> aldı!
              </>
            ) : (
              <>
                <span style={{ color: '#2ed573', fontWeight: 900 }}>🏛️ BANKA TAHSİLATI: </span>
                <strong style={{ color: '#fff' }}>{bankTx.playerName}</strong>, bankaya <strong style={{ color: '#2ed573' }}>${bankTx.amount}</strong> ödedi!
              </>
            )}
            <span style={{ color: '#a4b0be', marginLeft: '5px' }}>
              ({bankTx.reason})
            </span>
          </div>
        </div>
      )}

      {/* Sol Panel: Oyuncular */}
      <div className={`sidebar glass-panel ${!leftOpen ? 'collapsed' : ''}`}>
        <button className="collapse-btn" onClick={toggleLeft}>
          {leftOpen ? '✖ Kapat' : '👥 Tapular'}
        </button>
        <h2 style={{borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '15px', color: '#2f3542', marginTop: leftOpen ? '30px' : '0'}}>Oyuncular</h2>
        <div className="players-list">
          {gameState?.players.map((p, index) => (
            <div 
              key={p.id} 
              className={`player-card ${gameState.turnIndex === index ? 'active' : ''}`}
              style={{borderLeftColor: p.color}}
            >
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%'}}>
                <div className="player-name">
                  <span style={{fontSize: '1.25rem', marginRight: '6px'}}>{p.icon || '🦖'}</span>
                  {p.name} {p.id === socket.id ? <span style={{color: p.color}}>(Sen)</span> : ''} {p.inJail ? <span style={{color: '#e84118', fontWeight: 800}}> [👮 KODESTE]</span> : ''}
                </div>
                <div className="player-money">${p.money}</div>
              </div>

              {p.properties && p.properties.length > 0 && (
                <div className="player-properties-grouped">
                  {groupPropertiesByColor(p.properties).map((group, gIdx) => {
                    const hasFullSet = group.items[0]?.type === 'property' && hasFullColorSetFront(p.properties, group.color);
                    return (
                      <div 
                        key={gIdx} 
                        className="property-group-pill" 
                        style={{
                          borderLeftColor: group.color,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          width: '100%',
                          padding: '8px 10px'
                        }}
                      >
                        {group.items.map((sq) => {
                          const h = (hasFullSet && gameState?.houses?.[sq.id]) || 0;
                          return (
                            <div
                              key={sq.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                                width: '100%',
                                borderBottom: group.items.length > 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
                                paddingBottom: '4px',
                                paddingTop: '2px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 auto', flexWrap: 'nowrap', minWidth: 0 }}>
                                <span className="group-color-dot" style={{ backgroundColor: group.color, flexShrink: 0 }}></span>
                                <span
                                  className="grouped-prop-item"
                                  title={`${sq.name} ($${sq.price})`}
                                  style={{
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    fontSize: '0.88rem',
                                    fontWeight: 800,
                                    color: '#2f3542',
                                    lineHeight: '1.25'
                                  }}
                                >
                                  {sq.name}
                                </span>
                                {hasFullSet && (
                                  <span
                                    style={{
                                      flexShrink: 0,
                                      fontSize: '0.76rem',
                                      fontWeight: 800,
                                      color: h === 5 ? '#d63031' : h > 0 ? '#00b894' : '#2f3542',
                                      background: 'rgba(0,0,0,0.08)',
                                      padding: '2px 6px',
                                      borderRadius: '6px',
                                      whiteSpace: 'nowrap'
                                    }}
                                  >
                                    {h === 5 ? '(Otel 🏨)' : `(${h} Ev 🏠)`}
                                  </span>
                                )}
                              </div>

                              {p.id === socket?.id && hasFullSet && (
                                <button
                                  title={`${sq.name} için Ev/Otel inşa et ($${sq.housePrice || 100})`}
                                  style={{
                                    background: h >= 5 ? '#b2bec3' : 'linear-gradient(135deg, #00b894, #00cec9)',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    fontSize: '0.74rem',
                                    fontWeight: 800,
                                    cursor: h >= 5 ? 'not-allowed' : 'pointer',
                                    flexShrink: 0,
                                    boxShadow: h >= 5 ? 'none' : '0 2px 5px rgba(0, 184, 148, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                  disabled={h >= 5}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (h < 5) socket.emit('upgrade_property', { squareId: sq.id });
                                  }}
                                >
                                  <span>+🏗️</span>
                                  <span style={{ fontSize: '0.68rem', opacity: 0.9 }}>${sq.housePrice || 100}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          
          {gameState?.players.length < 2 && (
             <div style={{textAlign: 'center', opacity: 0.6, marginTop: '20px', padding: '20px', background: 'rgba(0,0,0,0.03)', borderRadius: '12px'}}>
               En az 2 kişi gerekiyor...<br/>
               Sekme kopyalayıp katılın!
             </div>
          )}
        </div>
      </div>


      {/* Orta Alan: Oyun Tahtası */}
      <div className="board-area">
         <Board players={gameState?.players} diceResult={diceResult} />
      </div>

      {/* Sağ Panel: Aksiyonlar ve Log */}
      <div className={`sidebar action-panel glass-panel ${!rightOpen ? 'collapsed' : ''}`}>
        <button className="collapse-btn" onClick={toggleRight}>
          {rightOpen ? '✖ Kapat' : '⚡ Menü'}
        </button>
        <h2 style={{borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '15px', color: '#2f3542', marginTop: rightOpen ? '30px' : '0'}}>Aksiyonlar</h2>
        
        {isMyTurn ? (
           <div style={{textAlign: 'center', padding: '25px', background: 'rgba(46, 213, 115, 0.15)', borderRadius: '16px', marginTop: '15px', border: '2px solid rgba(46, 213, 115, 0.3)'}}>
              <h3 style={{color: '#27ae60', marginBottom: '15px', fontSize: '1.4rem'}}>Sıra Sende!</h3>
              {propertyOffer && propertyOffer.playerId === socket.id ? (
                <div style={{fontSize: '0.95rem', color: '#2f3542', fontWeight: 600}}>
                  🏡 Satın alma veya müzayede kararı bekleniyor...
                </div>
              ) : (isRollingOrMoving || diceResult) ? (
                <button 
                  className="roll-btn" 
                  disabled 
                  style={{width: '100%', padding: '18px', fontSize: '1.15rem', background: '#95a5a6', cursor: 'not-allowed', opacity: 0.9, boxShadow: 'none'}}
                >
                  ⏳ PİYON İLERLİYOR, BEKLEYİN...
                </button>
              ) : activePlayer?.inJail ? (
                <div style={{display: 'flex', flexDirection: 'column', gap: '12px'}}>
                  <button 
                    className="jail-bail-btn" 
                    onClick={() => { soundManager.playCoin(); socket.emit('pay_jail_fine'); }}
                  >
                    🔓 $50 KEFALET ÖDE VE ÇIK
                  </button>
                  <button 
                    className="roll-btn" 
                    onClick={handleRollDice} 
                    style={{width: '100%', padding: '14px', fontSize: '1.05rem'}}
                  >
                    🎲 ÇİFT ZAR ATMAYI DENE (Ücretsiz)
                  </button>
                </div>
              ) : (
                <button className="roll-btn" onClick={handleRollDice} style={{width: '100%', padding: '18px', fontSize: '1.3rem'}}>🎲 ZAR AT</button>
              )}
           </div>
        ) : (
           <div style={{textAlign: 'center', padding: '25px', opacity: 0.6, background: 'rgba(0,0,0,0.03)', borderRadius: '16px', marginTop: '15px'}}>
              <h3 style={{color: '#57606f'}}>Sıra {activePlayer?.name || 'Diğerinde'}...</h3>
              <p style={{fontSize: '0.9rem', marginTop: '5px'}}>
                {auctionState ? '🔨 Açık arttırma devam ediyor!' : propertyOffer ? '⏳ Mülk teklifi kararı bekleniyor...' : 'Lütfen bekle'}
              </p>
           </div>
        )}

        {/* Oyuncunun Varlıklarını Yönetmesi veya İstediği Zaman İflas Etmesi İçin Yan Yana Butonlar */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '15px', width: '100%' }}>
          <button
            onClick={() => {
              soundManager.playClick();
              setShowAssetManager(true);
            }}
            style={{
              flex: 1,
              background: 'linear-gradient(135deg, #00b894, #00cec9)',
              color: '#fff',
              border: 'none',
              padding: '10px 8px',
              borderRadius: '16px',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              boxShadow: '0 4px 10px rgba(0, 184, 148, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            title="Tapularını ve evlerini yönet"
          >
            <span>🏘️ MAL VARLIĞINI YÖNET</span>
          </button>
          <button
            onClick={() => {
              soundManager.playClick();
              socket.emit('declare_bankruptcy');
            }}
            style={{
              flex: 1,
              background: 'rgba(235, 77, 75, 0.12)',
              color: '#eb4d4b',
              border: '2px dashed #eb4d4b',
              padding: '10px 8px',
              borderRadius: '16px',
              fontWeight: 800,
              fontSize: '0.82rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
            title="Tüm varlıkları devret ve oyundan çekil"
          >
            <span>💥 İFLAS ET</span>
          </button>
        </div>

        <h2 style={{marginTop: '30px', borderBottom: '2px dashed rgba(0,0,0,0.1)', paddingBottom: '10px', color: '#2f3542'}}>Oyun Geçmişi</h2>
        <div className="log-panel">
          {logs.slice().reverse().map((log, i) => (
            <div key={i} className="log-entry">
              <span style={{opacity: 0.5, fontSize: '0.75rem', display: 'block', marginBottom: '3px'}}>
                {new Date().toLocaleTimeString()}
              </span>
              {log}
            </div>
          ))}
        </div>
      </div>

      {/* 🔒 MOBİL VE MASAÜSTÜ İÇİN YÜZEN KODESTEN ÇIKIŞ MENÜSÜ */}
      {isMyTurn && !propertyOffer && activePlayer?.inJail && !diceResult && (
        <div
          style={{
            position: 'fixed',
            bottom: '25px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 8900,
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '12px',
            width: '94%',
            maxWidth: '560px',
            background: 'rgba(15, 23, 42, 0.9)',
            backdropFilter: 'blur(12px)',
            padding: '14px 18px',
            borderRadius: '24px',
            border: '2px solid rgba(255, 255, 255, 0.15)',
            boxShadow: '0 15px 40px rgba(0,0,0,0.6)'
          }}
        >
          <button
            onClick={() => { soundManager.playCoin(); socket.emit('pay_jail_fine'); }}
            style={{
              flex: '1 1 220px',
              background: 'linear-gradient(135deg, #e84118, #c23616)',
              color: '#fff',
              border: '2px solid #fff',
              padding: '14px 18px',
              borderRadius: '16px',
              fontSize: '1.05rem',
              fontWeight: '900',
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(232, 65, 24, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <span>🔓 $50 ÖDE VE KODESTEN ÇIK</span>
          </button>
          <button
            onClick={handleRollDice}
            style={{
              flex: '1 1 220px',
              background: 'linear-gradient(135deg, #0984e3, #6c5ce7)',
              color: '#fff',
              border: '2px solid #fff',
              padding: '14px 18px',
              borderRadius: '16px',
              fontSize: '1.05rem',
              fontWeight: '900',
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(9, 132, 227, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px'
            }}
          >
            <span>🎲 ÇİFT ZAR AT DENE</span>
          </button>
        </div>
      )}

      {/* 📜 MONOPOLY TÜM KURALLAR & OYUN REHBERİ MODALI */}
      {showRulesModal && (
        <div
          onClick={() => setShowRulesModal(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            background: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(12px)',
            zIndex: 99999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            className="property-popup-card"
            style={{
              maxWidth: '680px',
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              background: '#fff',
              borderRadius: '24px',
              boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
              border: '2px solid rgba(0,0,0,0.08)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="property-popup-header special-header" style={{ position: 'relative', background: 'linear-gradient(135deg, #0984e3, #6c5ce7)', padding: '22px' }}>
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  setShowRulesModal(false);
                }}
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  background: 'rgba(255, 255, 255, 0.22)',
                  color: '#fff',
                  border: '1px solid rgba(255, 255, 255, 0.4)',
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  fontSize: '1.25rem',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.25)',
                  transition: 'all 0.2s',
                  zIndex: 10
                }}
                title="Rehberi ve Kuralları Kapat"
              >
                ✕
              </button>
              <span className="property-popup-icon" style={{ fontSize: '2.5rem' }}>📖</span>
              <h3 className="property-popup-name" style={{ fontSize: '1.45rem', margin: '4px 0' }}>MONOPOLY TÜM KURALLAR & YARDIM REHBERİ</h3>
              <div style={{ fontSize: '0.85rem', opacity: 0.9 }}>Resmî Ev Kuralları & Malvarlığı Yönetimi</div>
            </div>
            <div className="property-popup-body" style={{ textAlign: 'left', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.92rem', color: '#2f3542', lineHeight: '1.55' }}>
              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #00b894' }}>
                <strong style={{ color: '#00b894', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>💰 1. BAŞLANGIÇ, MAAŞ & OYUNIN AMACI</strong>
                Her oyuncu oyuna <strong>$1.500</strong> bakiye ile başlar. Başlangıç (GO) noktasından her geçildiğinde bankadan <strong>$200 maaş</strong> alınır. Amaç en çok varlığa sahip olmak ve rakibi iflas ettirmektir.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #e84118' }}>
                <strong style={{ color: '#e84118', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🎲 2. ÇİFT ZAR & 3x ÇİFT KODES KURALI</strong>
                Zarda çift atan oyuncu tekrar oynar. Ancak <strong>3 kez üst üste çift zar</strong> atarsanız (üçüncü çift gelişinde) doğrudan <strong>Kodes'e (Hapishaneye)</strong> gönderilirsiniz ve sıranız biter!
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #6c5ce7' }}>
                <strong style={{ color: '#6c5ce7', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🔒 3. KODESTEN ÇIKIŞ YOLLARI</strong>
                Kodes'te en fazla <strong>3 tur</strong> kalınır. Her tur sıra size geldiğinde ücretsiz çift zar atmayı deneyebilir veya <strong>$50 kefalet</strong> ödeyip çıkabilirsiniz. 3. turda da çift gelmezse zorunlu <strong>$50 ceza</strong> kesilir ve ilerlenir.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #0984e3' }}>
                <strong style={{ color: '#0984e3', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🏠 4. ARSA ALIMI & BAKİYE YETERSİZLİĞİ</strong>
                Sahipsiz bir haneye geldiğinizde arsayı satın alabilir veya pas geçebilirsiniz. Eğer <strong>nakit paranız arsa bedeline yetmiyorsa ("Alamadın paran yok")</strong> sistem alıma izin vermez ve pas geçerek ilerlersiniz.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #00cec9' }}>
                <strong style={{ color: '#00cec9', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🏗️ 5. EŞİT İNŞAAT (EVEN BUILD) KURALI</strong>
                Bir renk grubunun tüm arsalarına birer ev kurmadan herhangi birine ikinci ev kurulamaz.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #fdcb6e' }}>
                <strong style={{ color: '#d35400', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>💰 6. TAPUYU BANKAYA SATMA (%50 DEĞER)</strong>
                Nakite ihtiyacınız olduğunda tapularınızı paraya çevirebilirsiniz:
                <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                  <li><strong>Tapuyu Bankaya Sat (+%50 bedel):</strong> Tapu tamamen bankaya döner ve sahipsiz hale gelir. Nakit ihtiyacınız için mülkünüzü elden çıkarabilirsiniz.</li>
                </ul>
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #d63031' }}>
                <strong style={{ color: '#d63031', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>💸 7. KİRA/VERGİ ÖDEMELERİ & İFLAS KURALI</strong>
                Bir oyuncuya kira veya bankaya vergi ödemeniz gerektiğinde kasanızda yeterli nakit yoksa <strong>hemen iflas etmeniz gerekmez!</strong> Ödeme ekranındaki <strong>"🏘️ Malvarlığını Yönet / Nakit Yarat"</strong> butonuna tıklayarak ev satabilir veya tapunuzu bankaya satarak borcu ödeyecek nakiti yaratabilirsiniz. Tüm malvarlığınız borcu karşılamıyorsa <strong>İflas Edip Oyundan Çekilirsiniz</strong>.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #2d3436' }}>
                <strong style={{ color: '#2d3436', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🚗 8. ÜCRETSİZ OTOPARK & KAMU ALANLARI</strong>
                Ücretsiz Otopark hanesine geldiğinizde hiçbir vergi ödenmez, ortada biriken para alınmaz; sadece güvenle dinlenirsiniz.
              </div>

              <div style={{ background: '#f8f9fa', padding: '14px', borderRadius: '14px', borderLeft: '5px solid #e84393' }}>
                <strong style={{ color: '#e84393', display: 'block', marginBottom: '4px', fontSize: '1.02rem' }}>🎭 9. PİYON SİMGESİ DEĞİŞTİRME</strong>
                Oyun sırasında üst menüdeki <strong>"🎭 Piyon Seç"</strong> butonuna tıklayarak istediğiniz zaman piyon simgenizi değiştirebilirsiniz.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🎭 PİYON SİMGESİ DEĞİŞTİRME MODALI */}
      {showIconSelector && (
        <div
          onClick={() => setShowIconSelector(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            background: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(10px)',
            zIndex: 99999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              background: '#fff',
              padding: '28px',
              borderRadius: '24px',
              textAlign: 'center',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
              border: '2px solid rgba(0,0,0,0.08)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: '3rem', marginBottom: '6px' }}>🎭</div>
            <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.45rem', fontWeight: 900 }}>PİYON SİMGENİ SEÇ</h3>
            <p style={{ color: '#57606f', margin: '10px 0 20px 0', fontSize: '0.95rem' }}>
              Oyun tahtasındaki ve skor tablosundaki piyon simgeni istediğin zaman değiştirebilirsin:
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '22px' }}>
              {['🚗', '🎩', '🐕', '🚢', '🐈', '🦖', '🍔', '🎸', '👑', '🚀', '💎', '🎲', '🍕', '⚽', '🤖', '👻'].map(icon => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setSelectedIcon(icon);
                    if (socket) socket.emit('update_player_icon', { newIcon: icon });
                    if (currentUser && currentUser.username) {
                      const updatedUser = { ...currentUser, icon };
                      setCurrentUser(updatedUser);
                      localStorage.setItem('monopoly_user', JSON.stringify(updatedUser));
                    }
                    setShowIconSelector(false);
                  }}
                  style={{
                    background: '#f1f2f6',
                    border: '2px solid #dfe4ea',
                    padding: '16px',
                    borderRadius: '16px',
                    fontSize: '2rem',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {icon}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowIconSelector(false)}
              style={{ background: '#636e72', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '12px', fontWeight: 800, cursor: 'pointer', width: '100%' }}
            >
              Kapat
            </button>
          </div>
        </div>
      )}

      {/* 🏘️ MALVARLIĞI & NAKİT YÖNETİMİ MODALI (Nakit Toplamak İçin Ev/Tapu Sat ya da İpotek Et) */}
      {showAssetManager && (() => {
        const myPlayer = gameState?.players?.find(p => p.id === socket.id);
        const myProperties = boardData.filter(sq => myPlayer && myPlayer.properties && myPlayer.properties.includes(sq.id));

        return (
          <div
            onClick={() => setShowAssetManager(false)}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              background: 'rgba(15, 23, 42, 0.88)',
              backdropFilter: 'blur(12px)',
              zIndex: 99999999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}
          >
            <div
              style={{
                background: '#fff',
                padding: '28px',
                borderRadius: '24px',
                maxWidth: '640px',
                width: '100%',
                maxHeight: '88vh',
                overflowY: 'auto',
                boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
                border: '2px solid rgba(0,0,0,0.08)'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #f1f2f6', paddingBottom: '14px', marginBottom: '16px' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#2f3542', fontSize: '1.45rem', fontWeight: 900 }}>🏘️ TAPU & BİNA YÖNETİM MERKEZİ</h3>
                  <div style={{ fontSize: '0.88rem', color: '#57606f', marginTop: '4px' }}>
                    Ev/Otel kurabilir, tapularınızı bankaya satabilir veya ipotek edebilirsiniz
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.78rem', color: '#747d8c', fontWeight: 700 }}>NAKİT KASANIZ</div>
                  <div style={{ fontSize: '1.45rem', color: '#2ed573', fontWeight: 900 }}>${myPlayer?.money || 0}</div>
                </div>
              </div>

              {myProperties.length === 0 ? (
                <div style={{ padding: '30px', textAlign: 'center', color: '#a4b0be', fontWeight: 700, fontSize: '1rem' }}>
                  Henüz sahip olduğunuz herhangi bir tapu bulunmuyor.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {myProperties.map(sq => {
                    const hasSet = sq.color && boardData.filter(s => s.type === 'property' && s.color === sq.color).every(s => myPlayer?.properties?.includes(s.id));
                    const houseCount = (hasSet && gameState?.houses && gameState.houses[sq.id]) || 0;
                    const isMortgaged = (gameState?.mortgaged && gameState.mortgaged[sq.id]) || false;
                    const mortgageVal = Math.round(sq.price * 0.5);
                    const unmortgageCost = Math.round(sq.price * 0.5 * 1.1);
                    const houseSellVal = Math.round((sq.housePrice || 100) * 0.5);

                    return (
                      <div
                        key={sq.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '14px 16px',
                          background: isMortgaged ? '#fff5f5' : '#f8f9fa',
                          borderRadius: '16px',
                          border: isMortgaged ? '2px dashed #feb2b2' : '1px solid #dfe4ea',
                          gap: '12px',
                          flexWrap: 'wrap'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          {sq.color && (
                            <div style={{ width: '20px', height: '36px', borderRadius: '6px', backgroundColor: sq.color, boxShadow: '0 2px 5px rgba(0,0,0,0.2)' }} />
                          )}
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#2f3542' }}>
                              {sq.name}
                              {isMortgaged && <span style={{ color: '#d63031', fontSize: '0.78rem', marginLeft: '8px', background: '#ffeaa7', padding: '2px 8px', borderRadius: '6px', fontWeight: 800 }}>⚠️ İPOTEKLİ</span>}
                            </div>
                            <div style={{ fontSize: '0.82rem', color: '#747d8c', marginTop: '2px' }}>
                              Bedel: <strong>${sq.price}</strong>{hasSet && <span> | Ev/Otel: <strong>{houseCount}</strong></span>}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {hasSet && !isMortgaged && houseCount < 5 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.playCoin();
                                  socket.emit('upgrade_property', { squareId: sq.id });
                                }}
                                style={{ background: 'linear-gradient(135deg, #00b894, #00cec9)', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', boxShadow: '0 3px 8px rgba(0, 184, 148, 0.3)' }}
                              >
                                🏗️ +1 Ev Kur (${sq.housePrice || 100})
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.playCoin();
                                  socket.emit('upgrade_color_group', { color: sq.color });
                                }}
                                style={{ background: 'linear-gradient(135deg, #0984e3, #74b9ff)', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', boxShadow: '0 3px 8px rgba(9, 132, 227, 0.3)' }}
                              >
                                ✨ Gruba 1'er Ev Kur
                              </button>
                            </>
                          )}

                          {houseCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.playCoin();
                                socket.emit('downgrade_property', { squareId: sq.id });
                              }}
                              style={{ background: '#e17055', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                            >
                              🏠 1 Ev Sat (+${houseSellVal})
                            </button>
                          )}

                          {houseCount === 0 && !isMortgaged && (
                            <button
                              type="button"
                              onClick={() => {
                                soundManager.playCoin();
                                socket.emit('sell_property_to_bank', { squareId: sq.id });
                              }}
                              style={{ background: '#d63031', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                            >
                              💰 Bankaya Sat (+${mortgageVal})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowAssetManager(false)}
                style={{
                  marginTop: '22px',
                  background: 'linear-gradient(135deg, #2ed573, #26de81)',
                  color: '#fff',
                  border: 'none',
                  padding: '14px',
                  borderRadius: '14px',
                  fontWeight: 900,
                  fontSize: '1.05rem',
                  cursor: 'pointer',
                  width: '100%',
                  boxShadow: '0 8px 20px rgba(46, 213, 115, 0.4)'
                }}
              >
                ✔ Malvarlığı Yönetimini Kapat ve Ödeme Ekranına Dön
              </button>
            </div>
          </div>
        );
      })()}


      {/* 🛑 MASAYI KAPATMA ONAY YAZILIM POPUP MODALI */}
      {confirmRoomKillId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(15, 23, 42, 0.9)',
          backdropFilter: 'none',
          zIndex: 10000025,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div style={{
            background: 'linear-gradient(135deg, #2d3436, #1e272e)',
            width: '90%',
            maxWidth: '460px',
            borderRadius: '24px',
            padding: '28px',
            boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
            border: '2px solid #e17055',
            textAlign: 'center',
            color: '#fff'
          }}>
            <div style={{ fontSize: '3.2rem', marginBottom: '10px' }}>⚠️</div>
            <h2 style={{ margin: '0 0 12px 0', fontSize: '1.35rem', fontWeight: 900, color: '#ff7675' }}>
              MASAYI KAPATMAK İSTEDİĞİNİZE EMİN MİSİNİZ?
            </h2>
            <p style={{ color: '#ced6e0', fontSize: '0.94rem', lineHeight: '1.6', marginBottom: '22px' }}>
              Bu masayı tamamen kapatırsanız ve silerseniz odadaki tüm oyuncuların oyunu sona erecektir.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setConfirmRoomKillId(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.15)',
                  color: '#fff',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  padding: '12px 20px',
                  borderRadius: '14px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  flex: 1
                }}
              >
                ❌ Vazgeç
              </button>
              <button
                type="button"
                onClick={() => executeKillRoom(confirmRoomKillId)}
                style={{
                  background: 'linear-gradient(135deg, #d63031, #ff7675)',
                  color: '#fff',
                  border: 'none',
                  padding: '12px 20px',
                  borderRadius: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  flex: 1,
                  boxShadow: '0 6px 18px rgba(214, 48, 49, 0.5)'
                }}
              >
                🗑️ Evet, Masayı Kapat
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
