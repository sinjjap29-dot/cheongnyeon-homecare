/* 사장님 상담 관리(/admin)
 * - 상태 바꾸기: 상담중 · 계약 확정 · 시공 완료 · 취소
 * - 리마인드 대상: 오직 상태가 '상담중'이고 아직 리마인드를 안 보낸 건만(HC_isRemindTarget). 보낼 때 한 번 더 검사한다.
 * - 리마인드 문자: sms: 로 사장님 폰 문자 앱을 열어 0원으로 보내고, 그 건을 발송 완료(일시)로 기록해 다시 못 보내게 막는다.
 * - 재케어: 시공 완료 고객만 따로 모아 본다(마케팅 수신 동의 여부 표시. 광고 문자는 동의한 분께만, 앞에 (광고)와 수신거부 방법을 붙여야 함).
 */
(function () {
  // 시연용 비밀번호 'hc-admin-2026' 의 SHA-256. 바꾸려면 새 비밀번호의 SHA-256 값으로 교체.
  // 주의: 공개 페이지라 이 잠금은 진짜 보안이 아니다(시연용). 실제 운영은 서버 로그인으로.
  var PASS_HASH = '749313fcf2b708397f9936670594c58e39e5b150d574a2ad4eda3dbd38a45074';
  var S = window.HC_STORE, STATUSES = window.HC_STATUSES, isTarget = window.HC_isRemindTarget;
  var $ = function (s) { return document.querySelector(s); };
  var tab = 'all', cache = [];
  // 다른 창에서 상태를 바꿔도 바로 반영(오래된 화면에서 잘못 보내지 않게)
  addEventListener('storage', function () { if (!$('#app').hidden) render(); });

  function sha256(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
      return [].map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function open() { $('#lock').hidden = true; $('#app').hidden = false; render(); }
  if (sessionStorage.getItem('hc.admin') === '1') open();
  $('#lock-form').addEventListener('submit', function (e) {
    e.preventDefault();
    sha256($('#pw').value).then(function (h) {
      if (h === PASS_HASH) { sessionStorage.setItem('hc.admin', '1'); open(); }
      else { $('#lock-msg').textContent = '비밀번호가 맞지 않아요.'; $('#pw').select(); }
    });
  });
  $('#logout').addEventListener('click', function () { sessionStorage.removeItem('hc.admin'); location.reload(); });
  $('#seed').addEventListener('click', function () { S.seedDemo().then(function () { toast('시연용 샘플 5건을 넣었어요.'); render(); }); });
  $('#mode').textContent = window.HC_STORE_MODE === 'local' ? ' · 시안: 이 브라우저에만 저장' : '';

  [].forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
    b.addEventListener('click', function () {
      tab = b.getAttribute('data-tab');
      [].forEach.call(document.querySelectorAll('[data-tab]'), function (x) { x.setAttribute('aria-selected', x === b); });
      render();
    });
  });

  var HELP = {
    all: '모든 상담 건이에요. 상태를 바꾸면 바로 저장돼요.',
    remind: '상담중이면서 아직 리마인드를 안 보낸 고객만 보여요. 계약 확정·시공 완료·취소 고객은 여기 나오지 않아요.',
    done: '시공 완료 고객이에요. 재케어 안내는 마케팅 수신에 동의한 분께만, 문자 앞에 (광고)와 수신거부 방법을 붙여 보내세요.',
  };

  function md(dateStr) {
    var d = dateStr ? new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : '')) : new Date();
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function when(iso) {
    var d = new Date(iso);
    return md(iso) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function remindBody(l) {
    var name = l.name.replace(/^\[가짜\]\s*/, '');
    return name + '님, 요청하신 ' + md(l.wishDate || l.createdAt) + ' 홈케어 상담 건 진행 여부 확인차 연락드렸습니다. - 청년부부홈케어';
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function render() {
    S.list().then(function (all) {
      cache = all;
      var groups = { all: all, remind: all.filter(isTarget), done: all.filter(function (l) { return l.status === '시공 완료'; }) };
      Object.keys(groups).forEach(function (k) { $('[data-count="' + k + '"]').textContent = groups[k].length; });
      $('#tab-help').textContent = HELP[tab];
      var list = groups[tab], ul = $('#list');
      ul.innerHTML = '';
      $('#empty').hidden = list.length > 0;
      list.forEach(function (l) {
        var li = el('li', 'item s-' + STATUSES.indexOf(l.status));
        var head = el('div', 'item-h');
        head.appendChild(el('b', 'name', l.name));
        var sel = el('select', 'status'); sel.setAttribute('aria-label', l.name + ' 상태');
        STATUSES.forEach(function (s) { var o = el('option', null, s); o.value = s; o.selected = s === l.status; sel.appendChild(o); });
        sel.addEventListener('change', function () { S.update(l.id, { status: sel.value }).then(function () { toast(l.name + ' → ' + sel.value); render(); }); });
        head.appendChild(sel);
        li.appendChild(head);
        li.appendChild(el('p', 'meta', [l.service, l.region, l.size].filter(Boolean).join(' · ')));
        var info = el('p', 'meta2');
        info.textContent = '☎ ' + l.phone + (l.wishDate ? ' · 희망 ' + md(l.wishDate) : '') + ' · 접수 ' + when(l.createdAt) +
          (l.kids ? ' · 아이' : '') + (l.pets ? ' · 반려동물' : '');
        li.appendChild(info);
        var tags = el('p', 'tags');
        tags.appendChild(el('span', l.marketingConsent ? 'tag tag-ok' : 'tag', l.marketingConsent ? '마케팅 수신 동의' : '마케팅 미동의'));
        if (l.remindedAt) tags.appendChild(el('span', 'tag tag-sent', '리마인드 발송 완료 ' + when(l.remindedAt)));
        li.appendChild(tags);

        var btns = el('div', 'btns');
        var call = el('a', 'b-line', '전화'); call.href = 'tel:' + l.phone.replace(/-/g, ''); btns.appendChild(call);
        if (isTarget(l)) {
          // 진짜 링크(sms:)라야 휴대폰에서 문자 앱이 확실히 열린다. 누르는 순간 발송 완료로 기록
          var r = el('a', 'b-main', '리마인드 문자 보내기');
          r.href = 'sms:' + l.phone.replace(/-/g, '') + '?&body=' + encodeURIComponent(remindBody(l));
          r.addEventListener('click', function (e) { remind(l.id, e); });
          btns.appendChild(r);
        }
        li.appendChild(btns);
        ul.appendChild(li);
      });
    });
  }

  /** 누를 때 저장소에 한 번 더 확인('상담중' + 미발송)하고 발송 완료로 기록. 아니면 문자 앱을 열지 않는다 */
  function remind(id, e) {
    var l = cache.find(function (x) { return x.id === id; });
    if (!l || !isTarget(l)) { e.preventDefault(); toast('상담중이면서 아직 안 보낸 고객에게만 보낼 수 있어요.'); render(); return; }
    S.markReminded(id).then(function () {
      toast(l.name + '님 리마인드를 발송 완료로 기록했어요.');
      render();
    }, function (err) { toast(err.message); render(); });
  }

  var t;
  function toast(m) { var e = $('#toast'); e.textContent = m; e.classList.add('is-on'); clearTimeout(t); t = setTimeout(function () { e.classList.remove('is-on'); }, 2800); }
})();
