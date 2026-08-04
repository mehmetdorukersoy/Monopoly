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
  local damga="$HOME/monopoly/.yayindaki-surum"

  cd "$repo"
  git fetch --quiet origin "$dal"

  local yayinda uzak
  uzak="$(git rev-parse "origin/$dal")"

  # Karsilastirma deponun HEAD'i ile DEGIL, gercekten yayina alinmis surumle
  # yapilir. Sebep: cPanel panelindeki "Update from Remote" dugmesi depoyu
  # ilerletir ama yayina almaz; HEAD'e baksaydik "her sey guncel" sanip yeni
  # surumu hic yayinlamazdik. Damgayi deploy.sh, yayin bittikten sonra yazar.
  yayinda="$(cat "$damga" 2>/dev/null || echo yok)"

  # Degisiklik yoksa sessizce cik: cron gunlugu bosuna sismesin.
  if [ "$yayinda" = "$uzak" ]; then
    return 0
  fi

  echo "==================================================================="
  echo "$(date '+%F %T')  yayinlanacak: ${yayinda:0:7} -> ${uzak:0:7}"

  # Bu klon bir calisma alani degil, yayin kopyasidir; uzaktaki hale birebir
  # esitlenir. Sunucuda elle yapilmis degisiklik varsa bilerek atilir.
  git reset --hard "origin/$dal"

  # Yeni surumde yayin betigi yoksa durup sesli sikayet et; sessizce gecme.
  if [ ! -f "$repo/deploy.sh" ]; then
    echo "HATA: $repo/deploy.sh yok. Yayin yapilmadi." >&2
    return 1
  fi

  bash "$repo/deploy.sh"

  # Damgayi burada da yaziyoruz. deploy.sh zaten yaziyor, ama o dosya depodan
  # geliyor: eski bir surumunde bu satir bulunmayabilir. Damga yazilmazsa her
  # calismada bastan yayin yapilir ve sonsuz donguye girilir. Izleyici depo
  # disinda durdugu icin bu satir her zaman gecerlidir.
  git -C "$repo" rev-parse HEAD > "$damga"

  echo "$(date '+%F %T')  yayin tamamlandi: $(git -C "$repo" rev-parse --short HEAD)"
}

main "$@"
