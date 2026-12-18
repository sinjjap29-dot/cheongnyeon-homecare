/* 상담 데이터 저장소(데이터 레이어)
 * 화면(site.js·admin.js)은 window.HC_STORE 의 아래 다섯 함수만 쓴다. 저장 방식을 바꿀 때는 이 파일만 고치면 된다.
 *   list()                → Promise<Lead[]>   최신 순
 *   add(lead)             → Promise<Lead>     상태는 항상 '상담중'으로 시작
 *   update(id, patch)     → Promise<Lead>
 *   markReminded(id)      → Promise<Lead>     상담중 + 미발송일 때만 기록(아니면 오류)
 *   seedDemo()            → Promise<void>     시연용 샘플 넣기
 *
 * Lead = { id, createdAt, name, phone, service, region, size, kids, pets, wishDate,
 *          privacyConsent, marketingConsent, status, remindedAt, memo }
 * status: '상담중' | '계약 확정' | '시공 완료' | '취소'
 *
 * 지금(시안 단계): 브라우저 localStorage — 접수한 그 브라우저 안에만 저장된다(다른 기기에서 보이지 않음).
 * 실제 운영: 아래 WeeglooStore 의 TODO 를 채우고 맨 아래 HC_STORE 를 바꾸면 된다(위글루 CMS/DB 등 서버 저장).
 */
(function () {
  var KEY = 'hc.leads.v1';
  var STATUSES = ['상담중', '계약 확정', '시공 완료', '취소'];

  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function write(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 80); }

  function normalize(input) {
    return {
      id: uid(),
      createdAt: new Date().toISOString(),
      name: clean(input.name, 30),
      phone: clean(input.phone, 20).replace(/[^0-9-]/g, ''),
      service: clean(input.service), region: clean(input.region), size: clean(input.size),
      kids: !!input.kids, pets: !!input.pets,
      wishDate: clean(input.wishDate, 10),
      privacyConsent: !!input.privacyConsent,
      marketingConsent: !!input.marketingConsent,
      status: '상담중',
      remindedAt: null,
      memo: clean(input.memo, 300),
    };
  }

  /** 리마인드 대상: 오직 '상담중'이면서 아직 안 보낸 건 — 계약 확정·시공 완료·취소 고객은 절대 들어오지 않는다 */
  function isRemindTarget(l) { return l.status === '상담중' && !l.remindedAt; }

  var LocalStore = {
    list: function () { return Promise.resolve(read().sort(function (a, b) { return b.createdAt < a.createdAt ? -1 : 1; })); },
    add: function (input) {
      if (!input.privacyConsent) return Promise.reject(new Error('개인정보 수집·이용 동의가 필요해요.'));
      var lead = normalize(input);
      if (!lead.name || lead.phone.replace(/-/g, '').length < 9) return Promise.reject(new Error('이름과 전화번호를 확인해 주세요.'));
      var list = read(); list.push(lead); write(list);
      return Promise.resolve(lead);
    },
    update: function (id, patch) {
      var list = read(), l = list.find(function (x) { return x.id === id; });
      if (!l) return Promise.reject(new Error('없는 상담 건이에요.'));
      if (patch.status && STATUSES.indexOf(patch.status) < 0) return Promise.reject(new Error('알 수 없는 상태예요.'));
      ['status', 'memo'].forEach(function (k) { if (k in patch) l[k] = patch[k]; });
      write(list);
      return Promise.resolve(l);
    },
    markReminded: function (id) {
      var list = read(), l = list.find(function (x) { return x.id === id; });
      if (!l || !isRemindTarget(l)) return Promise.reject(new Error('상담중이면서 아직 안 보낸 고객에게만 보낼 수 있어요.'));
      l.remindedAt = new Date().toISOString(); write(list);
      return Promise.resolve(l);
    },
    seedDemo: function () {
      var d = function (days) { var t = new Date(); t.setDate(t.getDate() + days); return t.toISOString().slice(0, 10); };
      var base = [
        { name: '[가짜] 김민지', phone: '010-0000-0001', service: '입주·이사 청소', region: '인천', size: '32평', kids: true, wishDate: d(5), marketingConsent: true },
        { name: '[가짜] 이준호', phone: '010-0000-0002', service: '소파·패브릭 케어', region: '서울', size: '3인 소파', pets: true, wishDate: d(3), marketingConsent: false },
        { name: '[가짜] 박서연', phone: '010-0000-0003', service: '매트리스 케어', region: '경기', size: '퀸 1개', wishDate: d(9), marketingConsent: true },
        { name: '[가짜] 최도윤', phone: '010-0000-0004', service: '거주 청소', region: '인천', size: '24평', kids: true, pets: true, wishDate: d(-6), marketingConsent: true },
        { name: '[가짜] 정하은', phone: '010-0000-0005', service: '입주·이사 청소 + 새집증후군 케어(입주청소와 함께)', region: '인천', size: '18평', wishDate: d(12), marketingConsent: false },
      ];
      var list = read();
      base.forEach(function (b, i) {
        var l = normalize(Object.assign({ privacyConsent: true }, b));
        l.createdAt = new Date(Date.now() - (i + 1) * 36e5 * 7).toISOString();
        l.status = ['상담중', '상담중', '계약 확정', '시공 완료', '상담중'][i];
        if (i === 4) l.remindedAt = new Date(Date.now() - 36e5).toISOString();
        list.push(l);
      });
      write(list);
      return Promise.resolve();
    },
  };

  /* 실제 운영용 자리(위글루 CMS/DB 등). 같은 다섯 함수를 서버 요청으로 채운다.
   * 주의: 관리 키·토큰을 이 파일(공개 페이지)에 넣지 않는다. 쓰기는 서버(또는 위글루 ServiceUser 로그인) 뒤에서만. */
  var WeeglooStore = {
    list: function () { return Promise.reject(new Error('TODO: 위글루 연결 전이에요.')); },
    add: function () { return Promise.reject(new Error('TODO: 위글루 연결 전이에요.')); },
    update: function () { return Promise.reject(new Error('TODO: 위글루 연결 전이에요.')); },
    markReminded: function () { return Promise.reject(new Error('TODO: 위글루 연결 전이에요.')); },
    seedDemo: function () { return Promise.resolve(); },
  };

  window.HC_STATUSES = STATUSES;
  window.HC_isRemindTarget = isRemindTarget;
  window.HC_STORE_MODE = 'local'; // 'local' = 이 브라우저에만 저장(시안)
  window.HC_STORE = LocalStore;
  void WeeglooStore;
})();
