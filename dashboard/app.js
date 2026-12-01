// Token Radar's page: the board, the detail view and the filters, all from window.RADAR.
// One self-contained script, no fetch and no network: the data arrives as
// window.RADAR from data.js, and everything below renders from that object.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) return;

  // A dollar amount, shortened the way the board shows it: billions, millions, thousands, then raw dollars.
  function usdText(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  // A percentage with one decimal and a leading + when it is positive; a dash when it is unknown.
  function pctText(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  // An age in days, or in years once it passes a year.
  function ageText(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  // Escape a string for HTML, so a protocol name can never break out of its cell.
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---- Header stats and footer: the snapshot date, the board size, and the coverage counts.
  document.getElementById('stat-asof').textContent = R.as_of;
  document.getElementById('stat-board').textContent = String(R.board_size);
  document.getElementById('stat-watchlist').textContent = String(R.watchlist_size);
  document.getElementById('stat-early').textContent = String(R.early_size);
  document.getElementById('stat-above').textContent = String(R.above_floor_size);
  document.getElementById('foot-source').textContent = R.source;
  document.getElementById('foot-asof').textContent = R.as_of;

  // ---- Top 10: the first ten rows, each a button that opens its detail view.
  var topList = document.getElementById('top10-list');
  R.rows.slice(0, 10).forEach(function (r) {
    var item = document.createElement('li');
    item.innerHTML = '<button class="top10-row" data-slug="' + escapeHtml(r.slug) + '"><span class="top10-rank">#' +
      r.rank + '</span> <span class="top10-name">' + escapeHtml(r.name) + '</span> <span class="top10-cat">' +
      escapeHtml(r.category || '—') + '</span> <span class="top10-value">' + usdText(r.implied_value_usd) + '</span></button>';
    topList.appendChild(item);
  });

  // ---- Filter selects: one option per category and per chain present on the board.
  var cats = {}, chains = {};
  R.rows.forEach(function (r) {
    if (r.category) cats[r.category] = true;
    r.chains.forEach(function (ch) { chains[ch] = true; });
  });
  var categorySelect = document.getElementById('category');
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    categorySelect.appendChild(o);
  });
  var chainSelect = document.getElementById('chain');
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    chainSelect.appendChild(o);
  });

  // ---- Board rendering, sorting and filtering.
  var boardState = { sort: 'rank', dir: 1, q: '', category: '', chain: '', watchlistOnly: false };
  var boardBody = document.getElementById('board-body');
  var countLine = document.getElementById('count');
  var emptyNote = document.getElementById('empty');

  // The rows the current filters leave visible, in the current sort order.
  // Rows with a missing sort key sink to the bottom either way.
  function filteredRows() {
    var q = boardState.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (boardState.watchlistOnly && !r.watchlist) return false;
      if (boardState.category && r.category !== boardState.category) return false;
      if (boardState.chain && r.chains.indexOf(boardState.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = boardState.sort;
    rows.sort(function (a, b) {
      var av = a[key], bv = b[key];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'string') return av.localeCompare(bv) * boardState.dir;
      return (av - bv) * boardState.dir;
    });
    return rows;
  }

  // Draw the board from the filtered rows: one row per protocol, with its
  // badges (watchlist, farm first), its weekly change, and its value range.
  function drawBoard() {
    var rows = filteredRows();
    boardBody.innerHTML = '';
    rows.forEach(function (r) {
      var rowEl = document.createElement('tr');
      rowEl.dataset.slug = r.slug;
      var range = usdText(r.implied_value_bear_usd) + ' – ' + usdText(r.implied_value_bull_usd);
      var badges = (r.watchlist ? ' <span class="badge">watchlist</span>' : '') +
        (r.rank <= 20 ? ' <span class="badge badge-high">farm first</span>' : '');
      var changeCls = r.change_7d === null ? '' : (r.change_7d >= 0 ? ' up' : ' down');
      rowEl.innerHTML = '<td>' + r.rank + '</td><td class="name">' + escapeHtml(r.name) + badges +
        '</td><td>' + escapeHtml(r.category || '—') +
        '</td><td>' + escapeHtml(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') +
        '</td><td>' + usdText(r.tvl_usd) + '</td><td class="change' + changeCls + '">' + pctText(r.change_7d) + '</td><td>' + ageText(r.age_days) +
        '</td><td class="value">' + usdText(r.implied_value_usd) + '</td><td class="range">' + range + '</td>';
      boardBody.appendChild(rowEl);
    });
    countLine.textContent = rows.length + ' of ' + R.rows.length + ' protocols';
    emptyNote.hidden = rows.length > 0;
  }

  // Click a heading to sort by it; click again to flip the direction. Rank
  // sorts ascending by default, everything else descending.
  document.querySelectorAll('#board-table th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      var key = th.dataset.sort;
      if (boardState.sort === key) boardState.dir = -boardState.dir;
      else { boardState.sort = key; boardState.dir = key === 'rank' ? 1 : -1; }
      drawBoard();
    });
  });
  document.getElementById('q').addEventListener('input', function (e) { boardState.q = e.target.value; drawBoard(); });
  categorySelect.addEventListener('change', function (e) { boardState.category = e.target.value; drawBoard(); });
  chainSelect.addEventListener('change', function (e) { boardState.chain = e.target.value; drawBoard(); });
  document.getElementById('watchlist-only').addEventListener('change', function (e) { boardState.watchlistOnly = e.target.checked; drawBoard(); });

  // ---- Live token view: the protocols that already trade, shown at the market's own value.
  var liveTableBody = document.getElementById('live-body');
  R.live.forEach(function (p) {
    var rowEl = document.createElement('tr');
    rowEl.innerHTML = '<td class="name">' + escapeHtml(p.name) + '</td><td>' + escapeHtml(p.category || '—') + '</td><td>' +
      escapeHtml(p.chains.slice(0, 3).join(', ')) + '</td><td>' + usdText(p.tvl_usd) + '</td><td>' + pctText(p.change_7d) +
      '</td><td>' + usdText(p.mcap_usd) + '</td><td>' + (p.mcap_tvl === null ? '—' : p.mcap_tvl.toFixed(3) + '×') + '</td>';
    liveTableBody.appendChild(rowEl);
  });

  // ---- Tabs: the pre-token board and the live-token table share the page; the filters and the count belong to the board.
  var preTab = document.getElementById('tab-pre');
  var liveTab = document.getElementById('tab-live');
  var boardPane = document.querySelector('.board');
  var livePane = document.getElementById('live-section');
  var filterBar = document.querySelector('.filters');
  function showLiveTab(on) {
    preTab.classList.toggle('active', !on);
    liveTab.classList.toggle('active', on);
    preTab.setAttribute('aria-selected', String(!on));
    liveTab.setAttribute('aria-selected', String(on));
    boardPane.hidden = on;
    livePane.hidden = !on;
    filterBar.style.visibility = on ? 'hidden' : 'visible';
    document.getElementById('count').style.visibility = on ? 'hidden' : 'visible';
  }
  preTab.addEventListener('click', function () { showLiveTab(false); });
  liveTab.addEventListener('click', function () { showLiveTab(true); });

  // ---- Detail dialog: one protocol's rank, its farm plan, and how its value is worked out.
  var detailDialog = document.getElementById('detail');
  var detailContent = document.getElementById('detail-body');
  // One plain sentence naming what most lifts this row and what most holds
  // it back, from the model's own numbers: the curve multiple at its TVL
  // and the spike discount on its own seven-day move. The spike factor is
  // ONE-WAY: it only ever discounts a rise, so it can never exceed 1.00 —
  // there is no branch here that reads a fall as headroom, and "near 1"
  // is said only when the factor is within 0.95–1.05.
  function rankReason(r) {
    var lifts = [];
    var drags = [];
    if (r.multiple >= 0.2) lifts.push('a rich curve multiple (' + r.multiple.toFixed(3) + '× at its size)');
    else if (r.multiple >= 0.08) lifts.push('a mid curve multiple (' + r.multiple.toFixed(3) + '× at its size)');
    if (r.spike_discount <= 0.95) drags.push('its TVL spiked against its category (spike discount ×' + r.spike_discount.toFixed(2) + ')');
    else if (r.spike_discount >= 0.95 && r.spike_discount <= 1.05 && r.growth_idio_pct >= 0) lifts.push('a weekly move that tracked its category (spike factor ×' + r.spike_discount.toFixed(2) + ', near 1)');
    if (r.growth_idio_pct < 0) drags.push('its TVL fell against its category — the spike factor stays at exactly ×1.00, because a fall is never paid for');
    if (r.multiple <= 0.05) drags.push('a thin curve multiple at its size (' + r.multiple.toFixed(3) + '×)');
    var sentence = 'Ranked #' + r.rank + ' because it is ' + usdText(r.tvl_usd) + ' of TVL';
    if (lifts.length > 0) sentence += ' and ' + lifts.join(', ');
    sentence += '.';
    if (drags.length > 0) sentence += ' Held back by ' + drags.join(', ') + '.';
    return sentence;
  }
  function showDetail(slug) {
    var r = null;
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) { r = R.rows[i]; break; }
    if (!r) return;
    var rangePct = Math.round((r.implied_value_bull_usd - r.implied_value_bear_usd) / r.implied_value_usd * 100);
    var steps = r.farm_steps.map(function (s, i) {
      return '<li><span class="step-n">' + (i + 1) + '.</span> ' + escapeHtml(s) + '</li>';
    }).join('');
    var mcapNote = r.mcap_usd ? '<p class="detail-sub">Note: this protocol records a market cap of ' +
      usdText(r.mcap_usd) + ' but no token id, so the watchlist still lists it — the value above is the model’s, not the market’s.</p>' : '';
    detailContent.innerHTML =
      '<h2>#' + r.rank + ' ' + escapeHtml(r.name) + '</h2>' +
      '<p class="detail-sub">' + escapeHtml(r.category || 'No category') + ' · ' + escapeHtml(r.chains.join(', ')) +
      (r.watchlist ? ' · <span class="badge">on the watchlist</span>' : '') + '</p>' +
      '<p class="detail-why">' + escapeHtml(rankReason(r)) + '</p>' +
      '<p class="detail-verdict">' + escapeHtml(r.farm_verdict) + '</p>' +
      '<h3>Farm plan</h3><ol class="farm">' + steps + '</ol>' +
      '<h3>How the value is worked out</h3>' +
      '<dl class="factors">' +
      '<div><dt>TVL</dt><dd>' + usdText(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7d change</dt><dd>' + pctText(r.change_7d) + '</dd></div>' +
      '<div><dt>Own growth (vs category)</dt><dd>' + pctText(r.growth_idio_pct) + '</dd></div>' +
      '<div><dt>Curve multiple</dt><dd>' + r.multiple.toFixed(3) + '× (fitted, 128 peers)</dd></div>' +
      '<div><dt>Curve value</dt><dd>' + usdText(r.curve_value_usd) + '</dd></div>' +
      '<div><dt>Spike discount</dt><dd>×' + r.spike_discount.toFixed(3) + (r.growth_idio_pct < 0 ? ' (fall: never lifted)' : '') + '</dd></div>' +
      '<div><dt>Implied value</dt><dd class="value">' + usdText(r.implied_value_usd) + '</dd></div>' +
      '<div><dt>Range (bear – bull)</dt><dd>' + usdText(r.implied_value_bear_usd) + ' – ' + usdText(r.implied_value_bull_usd) + ' (±' + rangePct + '%)</dd></div>' +
      '</dl>' +
      '<p class="detail-formula">curve(' + usdText(r.tvl_usd) + ') = ' + usdText(r.curve_value_usd) +
      ' × ' + r.spike_discount.toFixed(3) + ' × 0.60 = ' + usdText(r.implied_value_usd) + '. Spike is one-way: exp(−idio/100) when idio &gt; 0, else 1.00. Bear × 0.50, bull × 0.70.</p>' + mcapNote;
    if (typeof detailDialog.showModal === 'function') detailDialog.showModal();
  }
  // A click on a board row — or on a top-10 button — opens that protocol's detail view.
  boardBody.addEventListener('click', function (e) {
    var rowEl = e.target.closest('tr');
    if (rowEl && rowEl.dataset.slug) showDetail(rowEl.dataset.slug);
  });
  topList.addEventListener('click', function (e) {
    var b = e.target.closest('[data-slug]');
    if (b) showDetail(b.dataset.slug);
  });

  drawBoard();
})();
