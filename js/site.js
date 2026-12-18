/* 청년부부홈케어 홈: 전·후 슬라이더, 공간 도감 탭, 10초 진단서(문자·톡톡), 상담 예약 */
(function () {
  var PHONE = '01079390251';
  var TALK = 'https://talk.naver.com/wov1911';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  /* 사진이 아직 없으면 자리 표시만(깨진 그림 대신) */
  $$('img[data-ph]').forEach(function (img) {
    var miss = function () { var b = img.closest('.ph'); if (!b.dataset.file) b.dataset.file = img.getAttribute('src').split('/').pop(); b.classList.add('is-missing'); };
    if (img.complete && !img.naturalWidth) miss(); else img.addEventListener('error', miss);
  });

  /* 머리글 그림자 */
  var head = $('.gnb');
  var onScroll = function () { head.classList.toggle('is-scrolled', scrollY > 8); };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* 등장 효과: 화면 아래 끝을 지난 것은 모두 보이게(빠르게 넘겨도 빈칸이 남지 않게) */
  var pend = $$('[data-reveal]');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) pend.forEach(function (el) { el.classList.add('is-in'); });
  else {
    var ticking = false;
    var check = function () {
      ticking = false;
      var lim = innerHeight * 0.92;
      pend = pend.filter(function (el) {
        if (el.getBoundingClientRect().top < lim) { el.classList.add('is-in'); return false; }
        return true;
      });
      if (!pend.length) removeEventListener('scroll', onS);
    };
    var onS = function () { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
    addEventListener('scroll', onS, { passive: true }); addEventListener('resize', onS); check();
  }

  /* 탭 공통(전·후 슬라이더 탭, 공간 도감 탭): 화살표 키로도 이동 */
  $$('[role="tablist"]').forEach(function (list) {
    var tabs = $$('[role="tab"]', list);
    var pick = function (t, focus) {
      tabs.forEach(function (x) {
        var on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1;
        var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on;
      });
      if (focus) t.focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (k) { e.preventDefault(); pick(tabs[(i + k + tabs.length) % tabs.length], true); }
      });
    });
  });

  /* 전·후 드래그 슬라이더: 손가락·마우스로 밀거나, 키보드 화살표(가려진 range 입력) */
  $$('.ba').forEach(function (ba) {
    var range = $('input[type=range]', ba);
    var set = function (v) { ba.style.setProperty('--pos', v + '%'); range.value = Math.round(v); };
    var drag = false, pos = 50, auto = false, phase = 0, last = 0, idleUntil = 0, seen = false;
    var AMP = 32, SPEED = (Math.PI * 2) / 6000; // 6초에 한 번 왕복
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var put = function (v) { pos = Math.max(0, Math.min(100, v)); set(pos); };
    var hold = function () { idleUntil = performance.now() + 3000; }; // 손을 떼고 3초 뒤 다시 자동
    var fromX = function (x) { var r = ba.getBoundingClientRect(); put(((x - r.left) / r.width) * 100); };
    ba.addEventListener('pointerdown', function (e) { drag = true; hold(); ba.setPointerCapture(e.pointerId); fromX(e.clientX); });
    ba.addEventListener('pointermove', function (e) { if (drag) { hold(); fromX(e.clientX); } });
    ba.addEventListener('pointerup', function () { drag = false; hold(); });
    ba.addEventListener('pointercancel', function () { drag = false; hold(); });
    range.addEventListener('input', function () { hold(); put(+range.value); });
    range.addEventListener('focus', hold);
    put(50);
    // 자동으로 천천히 왔다 갔다. 직접 움직이면 멈추고, 3초 동안 안 만지면 그 자리에서 다시 자동
    function tick(t) {
      if (!auto) return;
      var dt = last ? Math.min(t - last, 64) : 16; last = t;
      if (!drag && t > idleUntil) {
        if (Math.abs(pos - 50) > AMP) { // 끝까지 밀어 둔 경우: 천천히 안쪽으로 돌아오기
          put(pos + (pos > 50 ? -1 : 1) * dt * 0.04); idleUntil = 1;
        } else {
          if (idleUntil) { phase = Math.asin((pos - 50) / AMP); idleUntil = 0; } // 멈췄던 자리에서 이어가기
          phase += dt * SPEED; put(50 + AMP * Math.sin(phase));
        }
      }
      requestAnimationFrame(tick);
    }
    function start() { if (auto || reduce) return; auto = true; last = 0; requestAnimationFrame(tick); }
    function stop() { auto = false; }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { if (!seen) { seen = true; idleUntil = performance.now() + 600; } start(); } else stop();
      }, { threshold: .35 }).observe(ba);
    }
  });

  /* 10초 맞춤 케어 진단서 */
  var form = $('#diag-form'), card = $('#diag-card');
  var val = function (name) { var el = form.elements[name]; return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  var CARE = {
    '입주·이사 청소': ['공사 분진·창틀 레일 먼지 집중', '주방·욕실 물때와 찌든 때 딥클리닝', '피톤치드 마무리'],
    '거주 청소': ['생활 먼지·주방 기름때·욕실 물때', '창틀·베란다 레일', '건식·습식 딥클리닝'],
    '매트리스 케어': ['보이지 않는 진드기·각질 먼지', '고온 스팀 살균 + UV 살균', '피톤치드 마무리'],
    '소파·패브릭 케어': ['얼룩·생활 오염', '고온 스팀 살균', '건식·습식 딥클리닝'],
    '단체·공공시설(의자 등)': ['다수 의자 대량 오염', '건식·습식 딥클리닝', '현장 확인 후 일정 안내'],
  };
  function summary() {
    var who = [val('kids') && '아이', val('pets') && '반려동물'].filter(Boolean).join('·');
    return {
      service: val('service'), nhs: (form.querySelector('input[name=nhs]:checked') || {}).value || '',
      region: val('region'), size: val('size'), who: who,
      wishDate: val('wishDate'), contact: val('contact'),
    };
  }
  function lines(s) {
    return [
      '[청년부부홈케어 견적 문의]',
      '서비스: ' + s.service,
      s.nhs ? '새집증후군 케어: ' + s.nhs : '',
      '지역: ' + s.region,
      '평수·품목: ' + (s.size || '상담 때 말씀드릴게요'),
      '아이·반려동물: ' + (s.who || '없음'),
      s.wishDate ? '희망일: ' + s.wishDate : '',
      s.contact ? '연락처: ' + s.contact : '',
      '사진 첨부해서 보내 드릴게요.',
    ].filter(Boolean);
  }
  function render() {
    var s = summary();
    var care = (CARE[s.service] || []).slice();
    if (s.nhs) care.push('새집증후군 케어(' + s.nhs + '): 수납장·서랍 탈거 분진 제거 → 천연세제 습식 → 고온 스팀·UV → 피톤치드', '작업 후 환기 방법·입실 가능 시점 현장 안내');
    if (s.who) care.push('친환경 세제·고온 스팀 위주로 진행(' + s.who + ' 안심)');
    if (val('pets')) care.push('반려동물 냄새·오줌 얼룩 부위 미리 알려 주세요');
    $('#dc-title').textContent = s.region + ' · ' + s.service + (s.nhs ? ' + 새집증후군 케어' : '');
    $('#dc-meta').textContent = [s.size || '평수·품목 미입력', s.who ? s.who + ' 있음' : '', s.wishDate ? s.wishDate + ' 희망' : ''].filter(Boolean).join(' · ');
    $('#dc-care').innerHTML = '';
    care.forEach(function (c) { var li = document.createElement('li'); li.textContent = c; $('#dc-care').appendChild(li); });
    var body = lines(s).join('\n');
    // 문자 앱 열기(0원, 손님 폰에서 직접 보냄). iOS·안드로이드 모두 열리는 ?&body= 형식
    $('#dc-sms').href = 'sms:' + PHONE + '?&body=' + encodeURIComponent(body);
    $('#dc-text').value = body;
    card.hidden = false;
    card.classList.remove('is-pop'); void card.offsetWidth; card.classList.add('is-pop');
    // 상담 예약 폼에도 같은 선택을 넘김
    $('#rv-summary').textContent = s.region + ' · ' + s.service + (s.nhs ? ' + 새집증후군 케어(' + s.nhs + ')' : '') + (s.size ? ' · ' + s.size : '');
    $('#rv-date').value = $('#rv-date').value || s.wishDate;
    if (s.contact && !$('#rv-phone').value) $('#rv-phone').value = s.contact;
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });

  /* 문의 내용 복사 → 톡톡 열기 */
  $('#dc-talk').addEventListener('click', function (e) {
    e.preventDefault();
    var text = $('#dc-text').value, done = function () { toast('문의 내용을 복사했어요. 톡톡 창에 붙여넣기 해 주세요.'); window.open(TALK, '_blank', 'noopener'); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { $('#dc-text').select(); document.execCommand('copy'); done(); });
    else { $('#dc-text').select(); document.execCommand('copy'); done(); }
  });

  /* 상담 예약 남기기 → 관리 화면 목록(상담중) */
  var rv = $('#rv-form');
  rv.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('#rv-msg'); msg.className = 'rv-msg';
    var s = summary();
    window.HC_STORE.add({
      name: rv.elements.name.value, phone: rv.elements.phone.value, wishDate: rv.elements.wishDate.value,
      service: s.service + (s.nhs ? ' + 새집증후군 케어(' + s.nhs + ')' : ''), region: s.region, size: s.size, kids: val('kids'), pets: val('pets'),
      privacyConsent: rv.elements.privacy.checked, marketingConsent: rv.elements.marketing.checked,
    }).then(function () {
      // 예약 내용을 문자로 보냄: 휴대폰 문자 앱이 받는 번호·내용이 채워진 채로 열린다(손님이 전송만 누르면 됨)
      var to = (window.HC_CONFIG && window.HC_CONFIG.reserveSmsTo) || PHONE;
      var body = '[청년부부홈케어 상담 예약]\n이름: ' + rv.elements.name.value + '\n전화: ' + rv.elements.phone.value +
        '\n희망일: ' + (rv.elements.wishDate.value || '미정') + '\n서비스: ' + s.service + (s.nhs ? ' + 새집증후군 케어(' + s.nhs + ')' : '') +
        (s.region ? '\n지역: ' + s.region : '') + (s.size ? '\n평수·품목: ' + s.size : '');
      location.href = 'sms:' + to.replace(/-/g, '') + '?&body=' + encodeURIComponent(body);
      rv.reset();
      msg.textContent = '상담 예약이 접수됐어요. 문자 창이 열리면 전송을 눌러 주세요. 확인 후 연락드릴게요.' + (window.HC_STORE_MODE === 'local' ? ' (시안 시연: 이 브라우저의 /admin 에서 확인할 수 있어요)' : '');
      msg.classList.add('is-ok');
    }, function (err) { msg.textContent = err.message; msg.classList.add('is-err'); });
  });

  var tEl;
  function toast(t) {
    var el = $('#toast'); el.textContent = t; el.classList.add('is-on');
    clearTimeout(tEl); tEl = setTimeout(function () { el.classList.remove('is-on'); }, 3200);
  }

  /* 맨 아래 고정 띠의 문자 버튼: 기본 문의 문구 */
  $$('[data-sms]').forEach(function (a) {
    a.href = 'sms:' + PHONE + '?&body=' + encodeURIComponent('[청년부부홈케어 견적 문의]\n서비스: \n새집증후군 케어: (필요 없음 / 입주청소와 함께 / 단독)\n지역: \n평수·품목: \n사진 첨부해서 보내 드릴게요.');
  });
})();

/* 설정 파일(js/config.js) 값 반영: A/S 기간·배상책임보험 */
(function () {
  var c = window.HC_CONFIG || {};
  var as = document.querySelector('[data-cfg-text="as"]');
  if (as && typeof c.asDays === 'number' && c.asDays > 0) as.textContent = '작업 후 ' + c.asDays + '일 안에 다시 봐 드립니다.';
  var ins = document.querySelector('[data-cfg="insurance"]');
  if (ins && c.insurance) { ins.querySelector('[data-cfg-text="insurance"]').textContent = String(c.insurance); ins.hidden = false; }
})();

/* 후기: 상황별 보기 + 10건 전체 보기 */
(function () {
  var list = document.getElementById('rv-list'); if (!list) return;
  var more = document.getElementById('rv-more');
  var btns = document.querySelectorAll('.rv-filter button');
  var cards = list.querySelectorAll('.rc');
  var f = 'all', open = false;
  var mq = window.matchMedia('(max-width:768px)');
  var pos = document.getElementById('rv-pos');
  function shown() { return [].filter.call(cards, function (c) { return !c.hidden; }); }
  function count() {
    if (!pos) return;
    var v = shown(); if (!v.length) { pos.textContent = ''; return; }
    var i = Math.round(list.scrollLeft / (v[0].offsetWidth + 12));
    pos.textContent = Math.min(i + 1, v.length) + ' / ' + v.length;
  }
  function draw() {
    var mobile = mq.matches;
    cards.forEach(function (c) {
      var ok = f === 'all' || c.dataset.cat.split(' ').indexOf(f) > -1;
      c.hidden = !ok || (!mobile && f === 'all' && !open && c.classList.contains('is-extra'));
    });
    list.scrollLeft = 0; count();
    more.hidden = mobile || f !== 'all';
    more.textContent = open ? '핵심 후기만 보기' : '후기 10건 전체 보기';
    more.setAttribute('aria-expanded', String(open));
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      f = b.dataset.f;
      btns.forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      draw();
    });
  });
  more.addEventListener('click', function () {
    open = !open; draw();
    if (!open) list.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  list.addEventListener('scroll', function () { window.requestAnimationFrame(count); }, { passive: true });
  if (mq.addEventListener) mq.addEventListener('change', draw); else mq.addListener(draw);
  draw();
})();

/* 설정 파일: 새집증후군 추가 공정(확인된 것만 켜기) */
(function () {
  var list = (window.HC_CONFIG || {}).newHomeExtras || [];
  var box = document.getElementById('nh-extra'); if (!box || !list.length) return;
  var ul = box.querySelector('ul');
  list.forEach(function (t) { var li = document.createElement('li'); li.textContent = String(t); ul.appendChild(li); });
  box.hidden = false;
})();
