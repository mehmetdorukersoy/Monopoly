#!/bin/bash
# =============================================================================
# GitHub'daki depoyu izler; yeni bir commit geldiginde yayina alir.
# Sunucudaki cron bunu belirli araliklarla calistirir. Degisiklik yoksa
# hicbir sey yapmaz ve ciktiya bir sey yazmaz.
#
# ONEMLI: cron bu dosyayi depodan DEGIL, deploy.sh'in biraktigi kopyadan
# calistirir (~/bin/monopoly-autodeploy.sh). Sebep: bu betik depoyu "git reset
# --hard" ile uzaktaki hale esitliyor; izleyici deponun icinden calisiyor olsa,
# onu icermeyen bir surume donuldugunde izleyici kendini silmis olurdu ve
# otomatik yayin sessizce dururdu. Depodaki bu dosya kaynaktir; her yayinda
# ~/bin altina kopyalanir.
#
# Elle calistirmak icin:  bash ~/bin/monopoly-autodeploy.sh
#
# NOT: Govde bir fonksiyon icine alindi. Bu betik calisirken guncellenebilir;
# fonksiyon sayesinde bash dosyanin tamamini once ayristirir, boylece yarim
# kalmis bir dosyayi calistirmaya calismaz.
# =============================================================================
set -euo pipefail

# cron'un PATH'i dardir; git cPanel'in kendi dizininde duruyor.
export PATH="/usr/local/cpanel/3rdparty/lib/path-bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"

main() {
  local repo="$HOME/repositories/Monopoly"
  local dal="main"

  cd "$repo"
  git fetch --quiet origin "$dal"

  local yerel uzak
  yerel="$(git rev-parse HEAD)"
  uzak="$(git rev-parse "origin/$dal")"

  # Degisiklik yoksa sessizce cik: cron gunlugu bosuna sismesin.
  if [ "$yerel" = "$uzak" ]; then
    return 0
  fi

  echo "==================================================================="
  echo "$(date '+%F %T')  yeni surum: ${yerel:0:7} -> ${uzak:0:7}"

  # Bu klon bir calisma alani degil, yayin kopyasidir; uzaktaki hale birebir
  # esitlenir. Sunucuda elle yapilmis degisiklik varsa bilerek atilir.
  git reset --hard "origin/$dal"

  # Yeni surumde yayin betigi yoksa durup sesli sikayet et; sessizce gecme.
  if [ ! -f "$repo/deploy.sh" ]; then
    echo "HATA: $repo/deploy.sh yok. Yayin yapilmadi." >&2
    return 1
  fi

  bash "$repo/deploy.sh"

  echo "$(date '+%F %T')  yayin tamamlandi."
}

main "$@"
