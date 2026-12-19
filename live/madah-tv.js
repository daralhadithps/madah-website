/* MADAH TV: tayang playlist YouTube seperti saluran TV.
   Semua penonton nampak video yang sama pada saat yang sama, 24 jam.
   Kedudukan dikira dari jam: (masa kini - EPOK) dibahagi jumlah tempoh semua video.
   Senarai video + tempoh diambil dari pelayan live: https://<pelayan>/tv?list=<ID playlist>.
   Fail yang sama digunakan dalam aplikasi MADAH (repo madah-app: web/madah-tv.js) dan MADAH Live (repo madah-website: live/madah-tv.js). Ubah kedua-dua bersama. */
window.MadahTV = (() => {
  const EPOK = Date.UTC(2026, 0, 1, -8); // 1 Jan 2026, 12 tengah malam waktu Malaysia
  const SEGAR = 10 * 60e3;
  let senarai = null, kunci = '', masa = 0, janji = null, gagal = 0;
  const rosak = new Set(); // video yang tidak boleh dimainkan dalam aplikasi (pemilik tutup embed)
  let pemain = null, kini = '', tSemak = null, tajukCb = null;

  // Ambil senarai video. Pulangkan null jika gagal (aplikasi guna playlist biasa).
  function muat(host, pl) {
    const k = host + '|' + pl;
    if (!host || !pl) return Promise.resolve(null);
    if (k === kunci && senarai && Date.now() - masa < SEGAR) return Promise.resolve(senarai);
    if (k === kunci && janji) return janji;
    if (k === kunci && !senarai && Date.now() - gagal < 60e3) return Promise.resolve(null);
    kunci = k;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    janji = fetch(`https://${host}/tv?list=${encodeURIComponent(pl)}`, { signal: ac.signal })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        const v = (d?.video || []).filter(x => Array.isArray(x) && /^[\w-]{11}$/.test(x[0]) && x[1] > 0);
        if (v.length) { senarai = v; masa = Date.now(); } else gagal = Date.now();
        return senarai;
      })
      .catch(() => { gagal = Date.now(); return senarai; })
      .finally(() => { clearTimeout(t); janji = null; });
    return janji;
  }
  const sedia = () => !!senarai?.some(x => !rosak.has(x[0]));

  // Video yang sepatutnya sedang ditayangkan sekarang, dan pada saat ke berapa.
  function sekarang() {
    const v = (senarai || []).filter(x => !rosak.has(x[0]));
    const jumlah = v.reduce((a, x) => a + x[1], 0);
    if (!jumlah) return null;
    let t = ((Date.now() - EPOK) / 1000) % jumlah;
    for (let i = 0; i < v.length; i++) {
      if (t < v[i][1]) return { id: v[i][0], mula: t, tempoh: v[i][1], tajuk: v[i][2] || '', seterusnya: v[(i + 1) % v.length] };
      t -= v[i][1];
    }
    return null;
  }

  function url() {
    const k = sekarang(); if (!k) return '';
    return `https://www.youtube.com/embed/${k.id}?start=${Math.floor(k.mula)}&autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
  }
  const tajuk = () => sekarang()?.tajuk || '';

  function api() {
    if (window.YT?.Player) return Promise.resolve();
    return new Promise(ok => {
      const dulu = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { dulu?.(); ok(); };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
      }
    });
  }

  function tukar(k) {
    if (!pemain || !k) return;
    kini = k.id; tajukCb?.(k.tajuk || '');
    pemain.loadVideoById({ videoId: k.id, startSeconds: Math.floor(k.mula) });
  }
  // Selaraskan semula dengan jam (selepas jeda, iklan, atau internet perlahan)
  function selaras() {
    if (!pemain?.getPlayerState) return;
    const k = sekarang(); if (!k) return;
    if (k.id !== kini) { if (k.mula > 8) tukar(k); return; }
    const t = pemain.getCurrentTime?.() || 0;
    if (Math.abs(t - k.mula) > 20) pemain.seekTo(k.mula, true);
  }

  // Sambung pemain YouTube pada <iframe> yang dibina dengan url()
  async function ikat(iframe, onTajuk) {
    lepas();
    tajukCb = onTajuk || null;
    kini = sekarang()?.id || '';
    tajukCb?.(tajuk());
    await api();
    if (!iframe.isConnected) return;
    const p = new YT.Player(iframe, { events: {
      onStateChange: e => {
        if (e.data === YT.PlayerState.ENDED) {
          let k = sekarang();
          if (k && k.id === kini) k = { id: k.seterusnya[0], mula: 0, tajuk: k.seterusnya[2] || '' }; // jam sedikit ketinggalan
          tukar(k);
        } else if (e.data === YT.PlayerState.PLAYING) selaras();
      },
      onError: () => { rosak.add(kini); tukar(sekarang()); }
    } });
    pemain = p;
    tSemak = setInterval(() => {
      if (!iframe.isConnected) return lepas();
      if (p.getPlayerState?.() === YT.PlayerState.PLAYING) selaras();
    }, 30e3);
  }
  function lepas() { clearInterval(tSemak); tSemak = null; pemain = null; }

  return { muat, sedia, url, tajuk, ikat, lepas };
})();
