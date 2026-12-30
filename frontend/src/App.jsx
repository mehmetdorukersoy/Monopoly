// =============================================================================
// APP — uygulamanın çekirdeği.
//
// Burada yalnızca: ortak durum (state), soket dinleyicileri ve ekran seçimi
// bulunur. Ekranların kendisi bilesenler/ klasöründedir:
//   GirisEkrani -> giriş/kayıt/misafir     Lobi -> masalar/sohbet/çevrimiçi
//   OyunEkrani  -> tahta ve paneller        OyunModallari -> tüm oyun modalları
//   MuzayedeModali, ZaferModali, YonetimPaneli, ProfilModali, MasaKurModali...
// =============================================================================
import { useState, useEffect, useRef } from 'react';
import { socket, API_BASE, tokenAl, tokenKaydet, apiIstek } from './baglanti';
import { soundManager } from './utils/soundManager';
import './index.css';

import GirisEkrani from './bilesenler/GirisEkrani';
import Lobi from './bilesenler/Lobi';
import OyunEkrani from './bilesenler/OyunEkrani';
import MasaKurModali from './bilesenler/MasaKurModali';
import ProfilModali from './bilesenler/ProfilModali';
import YonetimPaneli from './bilesenler/YonetimPaneli';
import MuzayedeModali from './bilesenler/MuzayedeModali';
import ZaferModali from './bilesenler/ZaferModali';
import SohbetCekmecesi from './bilesenler/SohbetCekmecesi';
import SiteRozeti from './bilesenler/SiteRozeti';
import SurumRozeti from './SurumRozeti';
import Bildirimler, { bildir } from './bilesenler/Bildirimler';
import {
  SatinAlmaModali, OdemeModali, KartModali, BankaBildirimi,
  KurallarModali, IkonSecmeModali, MalvarligiModali, DavetModali, OnayModali
} from './bilesenler/OyunModallari';
import TapularModali from './bilesenler/TapularModali';

function App() {
  // ---- Oyun durumu ----
  const [gameState, setGameState] = useState(null);
  const [inGame, setInGame] = useState(false);
  const [logs, setLogs] = useState([]);
  const [diceResult, setDiceResult] = useState(null);
  const [propertyOffer, setPropertyOffer] = useState(null);
  const [auctionState, setAuctionState] = useState(null);
  const [bankTx, setBankTx] = useState(null);
  const [drawnCard, setDrawnCard] = useState(null);
  const [cardFlipping, setCardFlipping] = useState(false);
  const [activePaymentModal, setActivePaymentModal] = useState(null);
  const [gameOver, setGameOver] = useState(null);
  const [isRollingOrMoving, setIsRollingOrMoving] = useState(false);

  // ---- Kullanıcı / lobi durumu ----
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('monopoly_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [playerName, setPlayerName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('🦖');
  const [roomsList, setRoomsList] = useState([]);
  const [onlineUsersList, setOnlineUsersList] = useState([]);
  const [pendingInvite, setPendingInvite] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);

  // ---- Açık/kapalı panel ve modallar ----
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showIconSelector, setShowIconSelector] = useState(false);
  const [showAssetManager, setShowAssetManager] = useState(false);
  const [showTapular, setShowTapular] = useState(false);
  const [sohbetAcik, setSohbetAcik] = useState(false);
  const [okunmamisMesaj, setOkunmamisMesaj] = useState(0);
  const [showMasaKur, setShowMasaKur] = useState(false);
  const [showProfil, setShowProfil] = useState(false);
  const [showYonetim, setShowYonetim] = useState(false);
  const [onay, setOnay] = useState(null); // { baslik, mesaj, onaylaMetni, islem }

  // ---- Ses ----
  const [isMuted, setIsMuted] = useState(soundManager.isMuted());
  const [volume, setVolumeState] = useState(soundManager.getVolume());

  // ---- Animasyon zamanlaması (zar -> piyon -> kart sırası bozulmasın) ----
  const isAnimatingRef = useRef(false);
  const lastCardTimeRef = useRef(0);
  const cardDelayRef = useRef(2500);
  const inGameRef = useRef(false);
  const gameStateRef = useRef(null);
  const currentUserRef = useRef(currentUser);
  const playerNameRef = useRef('');
  const selectedIconRef = useRef('🦖');

  useEffect(() => {
    inGameRef.current = inGame;
    gameStateRef.current = gameState;
    currentUserRef.current = currentUser;
    playerNameRef.current = playerName;
    selectedIconRef.current = selectedIcon;
  }, [inGame, gameState, currentUser, playerName, selectedIcon]);

  const benimAdim = currentUser ? currentUser.username : playerName;

  // ---- Çevrimiçi kaydı: kullanıcı belli olunca ve her yeniden bağlanışta ----
  useEffect(() => {
    const ad = currentUser ? currentUser.username : playerName;
    if (ad && ad.trim()) {
      socket.emit('register_online', { username: ad, icon: selectedIcon, token: tokenAl() });
    }
  }, [currentUser, playerName, selectedIcon]);

  // ---- Lobi masa listesi: anlık bildirim + 4 sn'de bir tazeleme ----
  useEffect(() => {
    if (inGame) return;
    const fetchRooms = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rooms`);
        const data = await res.json();
        if (data.success) setRoomsList(data.rooms);
      } catch { /* sunucu geçici ulaşılmaz olabilir */ }
    };
    fetchRooms();
    socket.on('rooms_updated', fetchRooms);
    const interval = setInterval(fetchRooms, 4000);
    return () => {
      socket.off('rooms_updated', fetchRooms);
      clearInterval(interval);
    };
  }, [inGame]);

  // ---- SOKET DİNLEYİCİLERİ (tek yerde kurulur, tamamı temizlenir) ----
  useEffect(() => {
    const onConnect = () => {
      // Yeniden bağlanınca: çevrimiçi kaydını ve masadaki yeri tazele.
      const ad = currentUserRef.current ? currentUserRef.current.username : playerNameRef.current;
      if (ad) socket.emit('register_online', { username: ad, icon: selectedIconRef.current, token: tokenAl() });
      if (inGameRef.current && ad) {
        socket.emit('join_game', {
          name: ad,
          icon: selectedIconRef.current || '🦖',
          roomId: gameStateRef.current?.roomInfo?.id || 'room_default'
        });
      }
    };

    const onGameState = (state) => {
      setGameState(state);
      if (state.pendingOffer) {
        const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
        setTimeout(() => setPropertyOffer(state.pendingOffer), delay);
      } else {
        setPropertyOffer(null);
      }
      if (state.pendingPayment) {
        const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
        setTimeout(() => setActivePaymentModal(state.pendingPayment), delay);
      } else {
        setActivePaymentModal(null);
      }
      setAuctionState(state.auction || null);
    };

    const onPendingPayment = (payment) => {
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
      setTimeout(() => {
        soundManager.playCoin();
        setActivePaymentModal(payment);
      }, delay);
    };

    const onPropertyOffer = (offer) => {
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2500) : 0;
      setTimeout(() => {
        soundManager.playBid();
        setPropertyOffer(offer);
      }, delay);
    };

    const onAuction = (auction) => {
      if (auction) soundManager.playBid();
      setAuctionState(auction);
    };

    const onCardDrawn = (card) => {
      const simdi = Date.now();
      if (simdi - lastCardTimeRef.current < 400) return; // çift açılmayı önle
      lastCardTimeRef.current = simdi;
      const delay = isAnimatingRef.current ? (cardDelayRef.current || 2600) : 0;
      setTimeout(() => {
        soundManager.playCardDraw();
        setDrawnCard(card);
        setCardFlipping(true);
        setTimeout(() => setCardFlipping(false), 900);
        setTimeout(() => setDrawnCard(prev => (prev === card ? null : prev)), 2700);
      }, delay);
    };

    const onBankTx = (tx) => {
      soundManager.playCoin();
      setBankTx(tx);
      setTimeout(() => setBankTx(null), 4500);
    };

    const onLog = (msg) => setLogs(prev => [...prev.slice(-149), msg]);

    const onDiceRolled = (data) => {
      isAnimatingRef.current = true;
      setIsRollingOrMoving(true);
      const adimlar = (data && data.total) ? data.total : 7;
      // Zar 1350ms ekranda kalır; piyon sonra adım adım (180ms) yürür.
      const sure = 1350 + adimlar * 180 + 350;
      cardDelayRef.current = Math.max(1600, sure);
      setDiceResult(data);
      setTimeout(() => setDiceResult(null), 1350);
      setTimeout(() => {
        isAnimatingRef.current = false;
        setIsRollingOrMoving(false);
      }, Math.max(1600, sure) + 1200);
    };

    const onGameFull = (mesaj) => {
      setInGame(false);
      bildir(mesaj || 'Masa dolu!', 'hata');
    };
    const onJoinRejected = (mesaj) => {
      setInGame(false);
      bildir(mesaj || 'Masaya katılamadınız.', 'hata');
    };
    const onRoomKilled = (mesaj) => {
      setInGame(false);
      setGameState(null);
      if (mesaj) bildir(mesaj, 'bilgi');
    };
    const onBankrupt = () => {
      setInGame(false);
      setGameState(null);
      setPropertyOffer(null);
      setActivePaymentModal(null);
      setAuctionState(null);
      setDrawnCard(null);
      setShowAssetManager(false);
      setShowTapular(false);
      setSohbetAcik(false);
      setLogs([]);
      bildir('İflas ettiniz ve oyundan çekildiniz. Ana salona dönüyorsunuz.', 'bilgi');
    };
    const onOnlineUsers = (list) => setOnlineUsersList(list);
    const onInvite = (invite) => {
      soundManager.playCoin();
      setPendingInvite(invite);
    };
    const onChat = (msg) => setChatMessages(prev => [...prev.slice(-99), msg]);
    const onDuyuru = (d) => {
      soundManager.playCardDraw();
      bildir(`${d.gonderen}: ${d.mesaj}`, 'duyuru');
    };
    const onGameOver = (sonuc) => {
      soundManager.playCash();
      setGameOver(sonuc);
      // Kazanan/istatistik güncellendi; profildeki sayılar tazelensin.
      if (currentUserRef.current) {
        apiIstek('/api/profil').then(d => {
          if (d.success) {
            setCurrentUser(d.user);
            localStorage.setItem('monopoly_user', JSON.stringify(d.user));
          }
        }).catch(() => {});
      }
    };

    socket.on('connect', onConnect);
    socket.on('game_state_update', onGameState);
    socket.on('pending_payment', onPendingPayment);
    socket.on('property_offer', onPropertyOffer);
    socket.on('auction_update', onAuction);
    socket.on('card_drawn', onCardDrawn);
    socket.on('bank_transaction', onBankTx);
    socket.on('action_log', onLog);
    socket.on('dice_rolled', onDiceRolled);
    socket.on('game_full', onGameFull);
    socket.on('join_rejected', onJoinRejected);
    socket.on('room_killed', onRoomKilled);
    socket.on('bankrupt_success', onBankrupt);
    socket.on('online_users_update', onOnlineUsers);
    socket.on('table_invite', onInvite);
    socket.on('chat_message', onChat);
    socket.on('duyuru', onDuyuru);
    socket.on('game_over', onGameOver);

    return () => {
      socket.off('connect', onConnect);
      socket.off('game_state_update', onGameState);
      socket.off('pending_payment', onPendingPayment);
      socket.off('property_offer', onPropertyOffer);
      socket.off('auction_update', onAuction);
      socket.off('card_drawn', onCardDrawn);
      socket.off('bank_transaction', onBankTx);
      socket.off('action_log', onLog);
      socket.off('dice_rolled', onDiceRolled);
      socket.off('game_full', onGameFull);
      socket.off('join_rejected', onJoinRejected);
      socket.off('room_killed', onRoomKilled);
      socket.off('bankrupt_success', onBankrupt);
      socket.off('online_users_update', onOnlineUsers);
      socket.off('table_invite', onInvite);
      socket.off('chat_message', onChat);
      socket.off('duyuru', onDuyuru);
      socket.off('game_over', onGameOver);
    };
  }, []);

  // ---- Masa işlemleri ----
  const masayaKatil = (roomVeyaId) => {
    const roomId = typeof roomVeyaId === 'object' ? roomVeyaId.id : roomVeyaId;
    const ad = currentUserRef.current ? currentUserRef.current.username : playerNameRef.current;
    if (!ad || !ad.trim()) {
      bildir('Önce bir oyuncu adı belirlemelisiniz.', 'hata');
      return;
    }
    soundManager.playCardDraw();
    setLogs([]);
    socket.emit('join_game', {
      name: ad,
      icon: currentUserRef.current ? (currentUserRef.current.icon || selectedIcon) : selectedIcon,
      roomId: roomId || 'room_default'
    });
    setInGame(true);
    setPendingInvite(null);
  };

  const masaSil = (roomId) => {
    setOnay({
      baslik: 'MASAYI KAPATMAK İSTİYOR MUSUNUZ?',
      mesaj: 'Masa tamamen silinir ve içindeki oyuncuların oyunu sona erer.',
      onaylaMetni: '🗑️ Evet, Masayı Kapat',
      islem: async () => {
        setOnay(null);
        soundManager.playClick();
        setRoomsList(prev => prev.filter(r => r.id !== roomId));
        try {
          await apiIstek(`/api/rooms/${roomId}`, { method: 'DELETE' });
        } catch { /* soket yolu yedek */ }
        socket.emit('kill_room', { roomId });
        if (gameStateRef.current?.roomInfo?.id === roomId) setInGame(false);
      }
    });
  };

  const lobiyeDon = () => {
    setOnay({
      baslik: 'MASADAN AYRILIYOR MUSUNUZ?',
      mesaj: 'Masadan ayrılırsanız oyundan çekilirsiniz: paranız ve tapularınız masada KALMAZ. (Bağlantınız koparsa yeriniz 10 dakika saklanır; bu farklı bir durumdur.)',
      onaylaMetni: '🚪 Evet, Lobiye Dön',
      islem: () => {
        setOnay(null);
        soundManager.playCardDraw();
        socket.emit('leave_table');
        setInGame(false);
        setGameState(null);
        setLogs([]);
      }
    });
  };

  const iflasIste = () => {
    setOnay({
      baslik: 'İFLAS ETMEK İSTİYOR MUSUNUZ?',
      mesaj: 'İflas ederseniz tüm tapularınız alacaklıya (veya bankaya) devredilir ve bu oyundan çekilirsiniz. Bu işlem geri alınamaz.',
      onaylaMetni: '💥 Evet, İflas Et',
      islem: () => {
        setOnay(null);
        soundManager.playClick();
        socket.emit('declare_bankruptcy');
      }
    });
  };

  const cikisYap = () => {
    localStorage.removeItem('monopoly_user');
    tokenKaydet(null);
    setCurrentUser(null);
  };

  const sesAyarla = (deger) => {
    setVolumeState(deger);
    soundManager.setVolume(deger / 100);
    setIsMuted(deger === 0);
  };

  const ikonSecildi = (icon) => {
    setSelectedIcon(icon);
    socket.emit('update_player_icon', { newIcon: icon });
    if (currentUser) {
      const guncel = { ...currentUser, icon };
      setCurrentUser(guncel);
      localStorage.setItem('monopoly_user', JSON.stringify(guncel));
      apiIstek('/api/profil', { method: 'PUT', body: JSON.stringify({ icon }) }).catch(() => {});
    }
    setShowIconSelector(false);
  };

  // ============================ EKRAN SEÇİMİ ============================
  if (!inGame) {
    return (
      <div className="app-container lobi-sahnesi" style={{ position: 'relative', overflowY: 'auto', overflowX: 'hidden', background: 'linear-gradient(180deg, #48cae4 0%, #90e0ef 45%, #ade8f4 75%, #caf0f8 100%)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
        {/* Süs: yumuşak bulutlar */}
        <div className="fluffy-cloud" style={{ top: '12%', left: '8%', width: '110px', height: '38px' }} />
        <div className="fluffy-cloud" style={{ top: '22%', right: '10%', width: '150px', height: '46px', animationDelay: '3s' }} />
        <div className="fluffy-cloud" style={{ bottom: '18%', left: '14%', width: '90px', height: '32px', animationDelay: '6s' }} />

        {currentUser ? (
          <Lobi
            currentUser={currentUser}
            roomsList={roomsList}
            onlineUsersList={onlineUsersList}
            chatMessages={chatMessages}
            onMasayaKatil={masayaKatil}
            onMasaSil={masaSil}
            onCikis={cikisYap}
            onProfilAc={() => setShowProfil(true)}
            onYonetimAc={() => setShowYonetim(true)}
            onMasaKurAc={() => setShowMasaKur(true)}
          />
        ) : (
          <div style={{ margin: 'auto', width: '100%', display: 'flex', justifyContent: 'center', padding: '20px 0 70px 0' }}>
            <GirisEkrani
              selectedIcon={selectedIcon}
              setSelectedIcon={setSelectedIcon}
              playerName={playerName}
              setPlayerName={setPlayerName}
              onGiris={(user) => {
                setCurrentUser(user);
                setPlayerName(user.username);
                if (user.icon) setSelectedIcon(user.icon);
              }}
              onMisafir={() => masayaKatil('room_default')}
            />
          </div>
        )}

        {/* Ana ekran marka rozeti: TR bayrağı + alan adı + sürüm + tarih */}
        <SiteRozeti />
        <Bildirimler />

        {/* Modallar */}
        <MasaKurModali
          acik={showMasaKur}
          onKapat={() => setShowMasaKur(false)}
          kurucuAdi={benimAdim || 'Misafir'}
          onKuruldu={(room) => {
            setShowMasaKur(false);
            masayaKatil(room.id);
          }}
        />
        <ProfilModali
          acik={showProfil}
          onKapat={() => setShowProfil(false)}
          currentUser={currentUser}
          onGuncellendi={(user) => {
            setCurrentUser(user);
            localStorage.setItem('monopoly_user', JSON.stringify(user));
            if (user.icon) setSelectedIcon(user.icon);
          }}
        />
        <YonetimPaneli acik={showYonetim} onKapat={() => setShowYonetim(false)} />
        <DavetModali
          pendingInvite={pendingInvite}
          onKabul={() => masayaKatil(pendingInvite.roomId)}
          onRed={() => setPendingInvite(null)}
        />
        <OnayModali
          acik={!!onay}
          baslik={onay?.baslik}
          mesaj={onay?.mesaj}
          onaylaMetni={onay?.onaylaMetni}
          onOnay={() => onay?.islem()}
          onVazgec={() => setOnay(null)}
        />
      </div>
    );
  }

  // ============================ OYUN EKRANI ============================
  const benimMasamId = gameState?.roomInfo?.id;
  const masaKapatabilir = benimMasamId && benimMasamId !== 'room_default' &&
    (gameState?.roomInfo?.host === benimAdim || currentUser?.role === 'admin');

  return (
    <>
      <OyunEkrani
        gameState={gameState}
        diceResult={diceResult}
        logs={logs}
        isRollingOrMoving={isRollingOrMoving}
        propertyOffer={propertyOffer}
        auctionState={auctionState}
        isMuted={isMuted}
        volume={volume}
        onSesAyar={sesAyarla}
        onLobiyeDon={lobiyeDon}
        onMasaKapat={masaKapatabilir ? () => masaSil(benimMasamId) : null}
        onIkonSec={() => setShowIconSelector(true)}
        onKurallarAc={() => setShowRulesModal(true)}
        onMalvarligiAc={() => setShowAssetManager(true)}
        onTapularAc={() => setShowTapular(true)}
        onIflasIstegi={iflasIste}
        onSohbetToggle={() => setSohbetAcik(prev => !prev)}
        okunmamisMesaj={okunmamisMesaj}
      />

      {/* Oyun modalları — zar ekrandayken açılmazlar (animasyon sırası) */}
      {!diceResult && (
        <SatinAlmaModali
          propertyOffer={propertyOffer}
          gameState={gameState}
          myId={socket.id}
          onKapat={() => setPropertyOffer(null)}
        />
      )}
      {!diceResult && !showAssetManager && (
        <OdemeModali
          activePaymentModal={activePaymentModal}
          gameState={gameState}
          myId={socket.id}
          onKapat={() => setActivePaymentModal(null)}
          onMalvarligiAc={() => setShowAssetManager(true)}
          onIflasIstegi={iflasIste}
        />
      )}
      {!diceResult && <KartModali drawnCard={drawnCard} cardFlipping={cardFlipping} onKapat={() => { setDrawnCard(null); setCardFlipping(false); }} />}
      <MuzayedeModali auction={auctionState} gameState={gameState} myId={socket.id} />
      <BankaBildirimi bankTx={bankTx} />
      <KurallarModali acik={showRulesModal} onKapat={() => setShowRulesModal(false)} kurallar={gameState?.kurallar} />
      <IkonSecmeModali acik={showIconSelector} onKapat={() => setShowIconSelector(false)} onSecildi={ikonSecildi} />
      <MalvarligiModali acik={showAssetManager} onKapat={() => setShowAssetManager(false)} gameState={gameState} myId={socket.id} />
      <TapularModali acik={showTapular} onKapat={() => setShowTapular(false)} gameState={gameState} myId={socket.id} />
      <DavetModali
        pendingInvite={pendingInvite}
        onKabul={() => masayaKatil(pendingInvite.roomId)}
        onRed={() => setPendingInvite(null)}
      />
      <ZaferModali
        sonuc={gameOver}
        onKapat={() => {
          setGameOver(null);
          socket.emit('leave_table');
          setInGame(false);
          setGameState(null);
          setLogs([]);
        }}
      />
      <OnayModali
        acik={!!onay}
        baslik={onay?.baslik}
        mesaj={onay?.mesaj}
        onaylaMetni={onay?.onaylaMetni}
        onOnay={() => onay?.islem()}
        onVazgec={() => setOnay(null)}
      />
      <SohbetCekmecesi
        chatMessages={chatMessages}
        acikProp={sohbetAcik}
        onAcikDegistir={setSohbetAcik}
        onOkunmamisDegistir={setOkunmamisMesaj}
      />
      <SurumRozeti />
      <Bildirimler />
    </>
  );
}

export default App;
