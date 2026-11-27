// util.js — 表示の小道具（数字・日付・HTMLエスケープ・保存）
'use strict';
const U = {
  /** 4桁以上はカンマ（作業場の共通ルール） */
  yen(n) { return n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('ja-JP') + '円'; },
  num(n, d) { if (n == null || isNaN(n)) return '—'; return (d ? (+n).toFixed(d) : Math.round(n)).toLocaleString('ja-JP'); },
  pct(p, d) { return p == null || isNaN(p) ? '—' : (100 * p).toFixed(d == null ? 1 : d) + '%'; },
  odds(o) { if (o == null) return '—'; return o >= 1000 ? Math.round(o).toLocaleString('ja-JP') + '倍' : (+o).toFixed(1) + '倍'; },
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },

  /** 日付は 'YYYYMMDD' で持つ（APIと同じ） */
  today() { const d = new Date(Date.now() + 9 * 3600e3); return d.toISOString().slice(0, 10).replace(/-/g, ''); },
  shiftDay(ds, n) { const d = new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(4, 6) - 1, +ds.slice(6, 8) + n)); return d.toISOString().slice(0, 10).replace(/-/g, ''); },
  dateLabel(ds) {
    const d = new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(4, 6) - 1, +ds.slice(6, 8)));
    return `${+ds.slice(4, 6)}/${+ds.slice(6, 8)}（${'日月火水木金土'[d.getUTCDay()]}）`;
  },
  md(ds) { return ds ? `${+ds.slice(4, 6)}/${+ds.slice(6, 8)}` : ''; },
  toMin(hm) { const m = /^(\d{1,2}):(\d{2})/.exec(hm || ''); return m ? +m[1] * 60 + +m[2] : null; },
  nowMinJst() { const d = new Date(Date.now() + 9 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); },
  /** 締切までの残り（当日だけ）。過ぎたら null */
  countdown(ds, den) {
    if (ds !== U.today()) return null;
    const m = U.toMin(den); if (m == null) return null;
    const left = m - U.nowMinJst();
    if (left < 0) return null;
    return left >= 60 ? `あと${Math.floor(left / 60)}時間${left % 60}分` : `あと${left}分`;
  },

  /** 端末に保存（読めない環境でも落とさない） */
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  /** 🪤 localStorage は naoto-web.github.io の自作アプリ全部で約5MBを共有。このアプリの写し（1日約80KB）が消されずにたまり、
   *  2026-11-27 にスマホで満杯（7.5MB・232個＝全体の74%）→ 他のアプリが保存できなくなっていた。
   *  ⇒ 写しは直近 KEEP_DAYS 日分だけ残す（本物はGAS側にあるので消して困らない）。入らなかったら全部の写しを消してもう一度 */
  set(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(k, s); return; } catch (e) { /* 満杯 */ }
    U.prune(0);
    try { localStorage.setItem(k, s); } catch (e) { console.warn('保存できませんでした（容量不足）', k); }
  },
  KEEP_DAYS: 3,
  /** 日付つきの写し（kai_day_YYYYMMDD…／kai_race_YYYYMMDD…）のうち、今日から keep 日より前のものを消す */
  prune(keep) {
    try {
      const border = U.shiftDay(U.today(), -(keep == null ? U.KEEP_DAYS : keep));
      const del = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i), m = /^kai_(?:day|race)_(\d{8})/.exec(k || '');
        if (m && (keep === 0 || m[1] < border)) del.push(k);
      }
      del.forEach(k => localStorage.removeItem(k));
      return del.length;
    } catch (e) { return 0; }
  },

  /** 並び文字列（例 "123 45 6 7"）→ ライン配列 */
  parseNarabi(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).map(g => g.replace(/[^0-9]/g, '').split('').map(Number)); },
  /** ライン構造（例 "3:2:2"）＝2車以上のラインの車数を大きい順・単騎は1（hansei.js structOf と同じ定義）。ラインが無ければ '—' */
  structOf(narabi) { const g = U.parseNarabi(narabi).map(x => x.length); const L = g.filter(n => n >= 2); if (!L.length) return '—'; return L.sort((a, b) => b - a).concat(g.filter(n => n === 1)).join(':'); },
  /** 金額の短い表記（円なし・▲＝マイナス）＝今日タブの1行表示用（2026-10-21 Naoto） */
  money(v) { if (v == null || isNaN(v)) return '—'; const a = Math.round(Math.abs(v)).toLocaleString('ja-JP'); return v < 0 ? '▲' + a : a; },
  carHtml(n) { return `<span class="car c${n}">${n}</span>`; },
  /** 目（"1-9-5"）を車番の色バッジで（ハイフンなし）。small＝表の中用の小さめ */
  comboHtml(k, small) { return `<span class="combo${small ? ' sm' : ''}">${String(k).split('-').map(n => `<span class="car c${n}">${n}</span>`).join('')}</span>`; },
  /** 目の「決まり方」を並びから判定（2026-10-09 Naoto「差しなのか押し切りなのか、ライン決着なのか別線なのか」）
   *  1着の役割＝ライン先頭→押し切り／番手→番手差し／3番手以降→3番手差し／単騎→単騎
   *  2・3着＝1着と同じライン→ライン決着（3着まで同じ→ライン3車）／違う→別線。ラインが無い（ガールズ等）は判定しない */
  comboKind(k, lines) {
    if (!lines || !lines.some(g => g.length >= 2)) return [];
    const at = {}; lines.forEach((g, i) => g.forEach((n, p) => { at[n] = { line: i, pos: p, size: g.length }; }));
    const [a, b, c] = String(k).split('-').map(Number);
    const A = at[a], B = at[b], C = at[c];
    if (!A || !B || !C) return [];
    const out = [];
    if (A.size === 1) out.push({ t: '単騎', c: 'k-solo' });
    else if (A.pos === 0) out.push({ t: '押し切り', c: 'k-oshi' });
    else if (A.pos === 1) out.push({ t: '番手差し', c: 'k-sashi' });
    else out.push({ t: '3番手差し', c: 'k-sashi' });
    if (A.size > 1 && B.line === A.line) out.push(C.line === A.line ? { t: 'ライン3車', c: 'k-line' } : { t: 'ライン決着', c: 'k-line' });
    else out.push({ t: '別線', c: 'k-betsu' });
    return out;
  },
  kindHtml(k, lines) { return U.comboKind(k, lines).map(x => `<span class="kind ${x.c}">${x.t}</span>`).join(''); },
  /** 事故（[[車番, state],...]）のいちばん重い種類＝一覧のバッジ用。落車＞失格＞事故。欠場は出さない（Naoto 10/9・元データで除外済み） */
  jikoMain(js) {
    if (!js || !js.length) return null;
    const s = js.map(x => x[1]).join(' ');
    if (/落/.test(s)) return '落車';
    if (/失格/.test(s)) return '失格';
    return '事故';
  },
  /** 検証中の案の切り替え（2026-10-14・§6.163.1）→ 2026-10-20 §6.169「モデルは1本」で廃止＝常に本番（Bは本番の買い目v6に取り込んだ）。chipsは出さない */
  PLANS: [['', '本番']],
  plan() { return ''; },
  planChips() { return ''; },
  /** 2026-10-20 Naoto「過去のやつも直してほしい」＝今の買い目（v7＝スジ×3着・1的中6,000円の変動額）が本番に入る前の日は、APIが凍結確率とオッズのスナップから
   *  今の買い目で組み直した券面を見せる（当時の本番の券面は出さない＝Naoto「残す必要ない」）。10/20は朝の券面が旧・締切前の組み直しから新の混在日なので、この日までを組み直し扱い */
  // 2026-10-21 §6.179＝6車男子の見送りを本番に入れたのが10/21夜＝10/21は朝から6車を買っていた混在日 → 10/21まで組み直し扱い（10/22〜は本番の券面）
  NOW_SINCE: '20261022',
  GFUKU_NOTE: 'ガールズ（2車複）＝本線（3連単）とは別口・全額仮想（2026-10-26〜）。2車複の池で5番人気以内、かつ「3連単の池（本命を少し強めた補正つき）が見ている確率」が2車複の池の値段の1.3倍以上の目を各100円。過去データ＝2024年9月〜で127.6%・2023年10月〜2024年8月は89.6%（Naoto判断で導入・戻す線なし）。精算は確定の2車複オッズ。',
  GIRLS_NOTE:'ガールズは本線では買いません（2026-10-24〜・過去データ 64.9%）。ここは「もし買っていたら」＝見送る前の買い方（モデル上位12点・1レース3,000円の払戻均等・固いゲートあり）で組んだ券面（確定オッズ・全額仮想・本線の成績には入らない）。ガールズ専用モデルを研究中。',
  K6_NOTE: '6車男子は本線では買いません（今のやり方の過去成績 74.4%）。ここは「もし買っていたら」＝番手→同じラインの先頭→（同じラインの3番手 or 別ラインの先頭）の目を、モデル確率の上位から1的中3,000円（100円未満の目は買わない）で組んだ券面（締切10分前のオッズで選び確定払戻で精算・全額仮想・本線の成績には入らない）。',
  /** モデルの切替（2026-10-20 本体 §6.176・アプリ要件定義 §12）＝本線／万車（高配当狙い・別口・仮想）。選んだ方は端末に記憶・既定＝本線。
   *  万車のときは API に plan=MANSHA を渡す（凍結確率×オッズのスナップでその場で組む＝案の切替と同じ経路）。本線の数字には一切混ぜない */
  MODELS: [['', '本線'], ['MANSHA', '万車']],
  model() { const m = U.get('kai_model', ''); return U.MODELS.some(x => x[0] === m) ? m : ''; },
  modelBtns() { const m = U.model(); return U.MODELS.map(([id, l]) => `<button type="button" class="mbtn ${m === id ? 'on' : ''}" data-model="${id}">${l}</button>`).join(''); },
  planFor(d) { if (U.model() === 'MANSHA') return 'MANSHA'; return d && d < U.NOW_SINCE ? 'NOW' : ''; },
  MANSHA_NOTE: '荒れ予測が上位20%相当のレースで、締切10分前のオッズで100倍以上の目からモデル確率の上位10点を100円ずつ（1R 1,000円・7車男子だけ・全額仮想）。本線の券面・成績とは別に数えています。',
  stLabel: { pre: '発売前', on: '発売中', closed: '締切', result: '結果' }
};
// 起動のたびに古い写しを掃除（2026-11-27 満杯の対策）
U.prune();
