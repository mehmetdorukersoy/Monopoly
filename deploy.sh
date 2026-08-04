#!/bin/bash
# =============================================================================
# Sunucuda yayina alma betigi (cPanel / CloudLinux Node.js Selector)
#
# Depoya yeni bir surum geldiginde .cpanel.yml bu betigi calistirir.
# Elle calistirmak icin:  bash ~/repositories/Monopoly/deploy.sh
#
# Yaptigi is: arayuzu derler, sunucu dosyalarini yayin dizinine kopyalar,
# bagimliliklari kurar ve uygulamayi yeniden baslatir.
# =============================================================================
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$HOME/monopoly"                                   # Passenger uygulamasinin kok dizini

# CloudLinux sanal ortami (surum klasoru degisebilir, o yuzden aranarak bulunur)
VENV="$(ls -d "$HOME"/nodevenv/monopoly/*/ 2>/dev/null | head -1)"
VENV="${VENV%/}"
if [ -z "$VENV" ]; then
  echo "HATA: ~/nodevenv/monopoly altinda sanal ortam bulunamadi." >&2
  exit 1
fi

# Sanal ortamdaki "npm", kendisine cagrilan her kurulumu zorla sanal ortama
# yonlendiren bir sarmalayicidir (arkada --prefix ekler). Arayuzu derlerken bunu
# istemiyoruz -- bagimliliklar frontend klasorune kurulmali. Bu yuzden gercek
# npm'in yolunu ogrenip dogrudan onu cagiriyoruz. Yol, activate betigi bir alt
# kabukta calistirilarak alinir; boylece bu kabugun PATH'i kirlenmez.
#
# "set +eu": activate betigi tanimsiz degiskene dokunuyor (CL_VIRTUAL_ENV);
# yukaridaki -u ayari yuzunden alt kabuk oluyor ve degisken bos kaliyordu.
NODE_BIN="$( set +eu; . "$VENV/bin/activate" >/dev/null 2>&1; printf '%s' "${CL_NODEHOME:-}/usr/bin" )"
NPM="$NODE_BIN/npm"
if [ ! -x "$NPM" ]; then
  echo "HATA: npm bulunamadi: $NPM" >&2
  exit 1
fi

# vite gibi araclarin basinda "#!/usr/bin/env node" yazar; node'un PATH'te
# bulunmasi gerekir. Buraya sanal ortamin bin klasoru DEGIL, gercek node'un
# klasoru eklenir -- yoksa sarmalayici npm yeniden devreye girer.
export PATH="$NODE_BIN:$PATH"

echo "== 1/6 Otomatik yayin izleyicisi tazeleniyor =="
# cron, depo icindeki izleyiciyi DOGRUDAN calistirmaz: bir surum geri alindiginda
# o dosya depodan kalkabilir ve izleyici sessizce olur. Bu yuzden depo disinda
# bir kopya tutulur ve her yayinda yenilenir.
# Kopyalama once gecici ada, sonra mv ile yapilir: mv atomiktir, o an calisan
# betigin okudugu dosyanin altini oymaz.
mkdir -p "$HOME/bin"
cp -a "$REPO/autodeploy.sh" "$HOME/bin/.monopoly-autodeploy.tmp"
mv -f "$HOME/bin/.monopoly-autodeploy.tmp" "$HOME/bin/monopoly-autodeploy.sh"

echo "== 2/6 Arayuz bagimliliklari kuruluyor =="
cd "$REPO/frontend"
"$NPM" install --no-audit --no-fund

echo "== 3/6 Arayuz derleniyor =="
# Sayfanin kosesindeki surum etiketi icin: hangi commit'ten derlendigi ve o
# commit'in tarihi. vite.config.js bunlari once ortamdan okur, bulamazsa
# kendisi git'e sorar. Buradan vermemizin sebebi, derlemenin her kosulda dogru
# depoyu ($REPO) gostermesini garantiye almak.
export VITE_SURUM="$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo bilinmiyor)"
export VITE_SURUM_TARIHI="$(git -C "$REPO" log -1 --format=%cd --date=format:'%d.%m.%Y %H:%M' 2>/dev/null || true)"
"$NPM" run build

echo "== 4/6 Arayuz yayin dizinine kopyalaniyor =="
# Eski derleme kalintilari kalmasin diye klasor bastan olusturulur.
rm -rf "$APP/public"
mkdir -p "$APP/public"
cp -a "$REPO/frontend/dist/." "$APP/public/"

echo "== 5/6 Sunucu dosyalari kopyalaniyor =="
# DIKKAT: users.json, saved_games.json ve ayarlar.json bilerek kopyalanmaz.
# Bunlar sunucudaki CANLI veridir (uyeler, kayitli oyunlar, yonetici ayarlari);
# her yayinda depodaki hallerine donmemeleri gerekir. Bu yuzden yalnizca kod
# dosyalari (*.js) ve package.json kopyalanir.
cp -a "$REPO"/backend/*.js         "$APP/"
cp -a "$REPO/backend/package.json" "$APP/package.json"

# Calisma zamani bagimliliklari sanal ortama kurulur; $APP/node_modules oraya
# isaret eden bir symlink'tir. --prefix mutlaka gercek dizini gostermeli:
# sanal ortamdaki package.json bir symlink olursa npm onu cozup uygulama kokune
# ayri bir node_modules aciyor ve duzen bozuluyor.
cp -a "$REPO/backend/package.json" "$VENV/lib/package.json"
"$NPM" install --prefix "$VENV/lib" --omit=dev --no-audit --no-fund

echo "== 6/6 Uygulama yeniden baslatiliyor =="
# Passenger, bu dosyanin tarihi degistiginde uygulamayi yeniden baslatir.
mkdir -p "$APP/tmp"
touch "$APP/tmp/restart.txt"

# Yayina alinan surumu isaretle. autodeploy.sh bu damgayi uzaktaki surumle
# karsilastirir; deponun HEAD'ine bakmaz. Boylece depo baska bir yolla
# ilerletilirse (ornegin cPanel panelindeki "Update from Remote") yeni surum
# yine de yayinlanir. Damga en sona yazilir: yayin yarida kalirsa yazilmaz ve
# bir sonraki calismada yeniden denenir.
git -C "$REPO" rev-parse HEAD > "$APP/.yayindaki-surum"

echo "Yayin tamamlandi: $(git -C "$REPO" rev-parse --short HEAD)"
