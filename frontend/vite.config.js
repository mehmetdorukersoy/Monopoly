import { execFileSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Git'ten tek satırlık bilgi okur. Kabuk kullanılmaz (execFileSync), böylece
// Windows ve Linux'ta tırnak/yüzde işareti sorunları çıkmaz. Git yoksa ya da
// klasör bir depo değilse program çökmez, verilen varsayılan döner.
function gitOku(argumanlar, varsayilan) {
  try {
    const cikti = execFileSync('git', argumanlar, {
      cwd: import.meta.dirname,
      stdio: ['ignore', 'pipe', 'ignore']
    })
    return cikti.toString().trim() || varsayilan
  } catch {
    return varsayilan
  }
}

// Sayfanın köşesinde gösterilecek sürüm bilgisi. Önce ortam değişkenine bakılır
// (deploy.sh bunları veriyor), yoksa doğrudan git'ten okunur.
const SURUM = process.env.VITE_SURUM || gitOku(['rev-parse', '--short', 'HEAD'], '')
const SURUM_TARIHI =
  process.env.VITE_SURUM_TARIHI ||
  gitOku(['log', '-1', '--format=%cd', '--date=format:%d.%m.%Y %H:%M'], '')

// https://vite.dev/config/
export default defineConfig({
  // Göreli yollar: sayfa ister kök adreste (site.com/) ister alt bir yolda
  // (site.com/~kullanici/) servis edilsin, CSS/JS dosyaları doğru bulunur.
  base: './',
  plugins: [react()],
  // Sürüm bilgisi derleme sırasında koda gömülür; tarayıcıda hesaplanmaz.
  define: {
    'import.meta.env.VITE_SURUM': JSON.stringify(SURUM),
    'import.meta.env.VITE_SURUM_TARIHI': JSON.stringify(SURUM_TARIHI)
  },
  server: {
    host: true,
    port: 5173
  }
})
