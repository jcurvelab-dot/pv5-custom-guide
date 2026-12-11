# PV5 개조 업체 안내 — 업데이트 가이드

화면은 전부 `data/*.json`에서 만들어집니다. **HTML·JS는 건드리지 않고 JSON만 고치면** 목록·개수·지역별 보기·최종 업데이트 날짜가 자동으로 바뀝니다.

## 폴더 구조
```
index.html            화면 뼈대(문구는 data/site.json)
assets/css/style.css  디자인
assets/js/app.js      데이터 → 화면(필터·검색·카드·지역별·상세)
assets/js/fx.js       3D 연출(스크롤 깜빡이·도어·틸트·커서)
data/companies.json   업체 목록  ← 가장 자주 고침
data/categories.json  개조 종류(9개)
data/site.json        제목·문구·차량 이미지/램프 위치·시도 목록
images/companies/     업체 사진 (<id>.jpg)
images/hero, kia/     기아 공식 차량 이미지
scripts/validate.mjs  데이터 점검
.github/workflows/    점검 통과 시 자동 배포
```

## 업체 추가
`data/companies.json` 맨 아래에 항목을 하나 복사해 붙이고 고칩니다. `id`는 겹치지 않는 숫자.
```json
{
  "id": 40,
  "name": "업체명",
  "region_sido": "경기",
  "region_detail": "경기 ○○시 (동네)",
  "categories": ["camper", "flat"],
  "work": "작업 내용 한두 문장",
  "price_public": "업체가 공개한 가격 그대로 (없으면 빈 문자열)",
  "price_note": "공개가 조건(없으면 빈 문자열)",
  "tel": ["031-123-4567"],
  "links": [{"label": "홈페이지", "href": "https://..."}],
  "photo": "images/companies/40.jpg",
  "photo_credit": "업체명",
  "official_partner": false,
  "updated": "2026-12-20"
}
```
- 종류(`categories`): camper 캠핑카 · flat 차박/평탄화 · office 이동식 사무실 · shelf 선반/적재 · wrap 랩핑/외장 · electric 전기/냉난방 · truck 탑차/특장 · care 케어/정비 · cold 냉동/냉장
- 사진은 **그 업체 본인 페이지에 올라온 것만**, `images/companies/<id>.jpg`(가로 1000px 안팎, 200KB 이하 권장)로 넣고 `photo_credit`에 업체명을 적습니다. 사진이 없으면 `"photo": ""`.
- 가격은 업체가 공개한 것만. 확인 안 되면 `price_public`을 비워 두면 “가격은 업체 문의”로 나옵니다.
- 시·도(`region_sido`)는 `data/site.json`의 `sidos` 목록에 있는 이름이어야 합니다. 여러 지역 영업이면 `"sido_also": ["서울"]`.
- 번호가 없으면 `"tel": []` 로 두고 `"contact_note": "홈페이지 문의"` 같은 안내를 적습니다.
- 수정하면 그 업체의 `updated`를 오늘 날짜로 바꿉니다. 화면 아래 “마지막 업데이트”는 전체 중 가장 최신 날짜로 자동 표시됩니다.

## 업체 수정·삭제
해당 항목을 고치거나 지우면 끝입니다. 개수·필터 숫자·지역별 보기는 자동 계산됩니다. 사진을 지웠다면 `images/companies/`의 파일도 같이 지우세요(점검에서 “사용하지 않는 사진” 경고).

## 점검 (배포 전 자동으로도 돕니다)
```
node scripts/validate.mjs
```
필수 항목 누락, 전화번호 형식, 없는 사진 파일, 없는 종류/시·도, 금지 문구(즉시출고·할인재고·무조건·보장·KIAMAN·누적 출고·⚠️ 등), 제목의 “부천”을 잡아냅니다. 오류가 있으면 배포가 멈춥니다.

## 올리는 법
1. 파일 수정 → 2. `node scripts/validate.mjs` → 3. `git add -A && git commit -m "업체 업데이트" && git push`
`main`에 push되면 GitHub Actions가 점검 후 GitHub Pages에 자동 배포합니다(1~2분).
미리 보기: 폴더에서 `python3 -m http.server 8000` 후 http://localhost:8000

## 지켜야 할 것
- 업체 정보는 공개 자료 기준 → 화면 안내 문구 유지, 시공 전 업체 직접 확인.
- 차량 이미지는 기아 공식 이미지만. 문이 열리는 장면은 공식 이미지를 이용한 연출입니다(문구 유지).
- 파랑/하늘/민트/보라 톤. 남색·주황(UI)·유리 효과·흰 블러 금지.
