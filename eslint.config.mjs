import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/*
 * 글자 크기는 globals.css @theme의 역할 토큰(text-display, text-body …)만 쓴다(이슈 #204, DESIGN.md The Role Token Rule).
 * 막는 것: className 문자열·템플릿 안의 임의 크기(text-[13px], sm:text-[1.375rem]), Tailwind 기본 크기 이름(text-xs~text-9xl,
 * @theme에서 꺼서 써도 아무 일도 안 일어난다), JSX style의 fontSize.
 * 그림 글자(사진 원 안 이니셜, 상태 안내 이모지)는 그 줄에 eslint-disable 주석과 이유를 적어 예외로 둔다.
 */
const TYPE_MSG =
  "글자 크기는 역할 토큰(text-display·text-title·text-heading·text-summary·text-body·text-label·text-caption 등)만 쓴다. 새 크기가 필요하면 globals.css @theme와 DESIGN.md Typography에 역할부터 추가한다.";
// 임의 크기: text-[13px]·text-[.8rem]·text-[length:…]·text-[calc(…)]·text-(length:--x). 색(text-[#…], text-[var(--color…)])은 막지 않는다
const ARBITRARY = String.raw`(^|[\s:!])text-(\[(length:|[\d.]|calc\(|clamp\(|min\(|max\()|\(length:)`;
// Tailwind 기본 크기 이름 text-xs·sm·base·lg·xl·2xl~9xl(꺼져서 아무 스타일도 안 나온다). text-sm/6·text-lg!·!text-lg 형태도.
// esquery 정규식 안에는 '/'를 쓸 수 없어 \x2F로 적는다
const DEFAULT_SCALE = String.raw`(^|[\s:!])text-(xs|sm|base|lg|[2-9]?xl)($|[\s!]|\x2F)`;
// 역할 뒤 /줄간격(text-body/6)은 Tailwind가 굵기·자간을 빼고 만들어 역할이 깨진다. 줄 간격은 leading-*로 바꾼다
const ROLE_SLASH = String.raw`(^|[\s:!])text-(stat-form|stat-hero|display|title|article-title|stat|score|heading|reading|summary|button|body|label|meta|badge|caption|micro)\x2F`;
const ROLE_SLASH_MSG = "역할 토큰 뒤에 /줄간격을 붙이면 굵기·자간이 빠진다. 줄 간격은 leading-*로 덮어쓴다.";
// 아래쪽 여백 클래스(pb-[84px]·bottom-[calc(…+84px)]·scroll-pb-[84px] …) 안의 84px. 그래프 폭(w-[84px], w-[calc(100%-84px)])은 걸리지 않는다
const TAB_BAR_PX = String.raw`(^|[\s:!])-?(p[by]|m[by]|bottom|inset(-y)?|scroll-[pm][by])-\[[^\]\s]*\b84px`;
const BOTTOM_PROPS = "/^(bottom|paddingBottom|marginBottom|scrollPaddingBottom|scrollMarginBottom)$/";
// 번호 정규식 /^[1-9]\d{0,9}$/의 앞부분([1-9]\d{0,)
const ID_REGEX = String.raw`\[1-9\]\\d\{0,`;
// data-app 속성 이름(data-appear 같은 다른 이름은 빼고)
const DATA_APP = String.raw`data-app($|[^\w-])`;


/*
 * 폴더 방향 규칙(ARCHITECTURE.md 2절)에 쓰는 import 경로 패턴. AREAS는 src/components 아래 화면 영역 폴더다(새 영역을 만들면 더한다).
 */
const AREAS = ["admin", "compare", "home", "my", "news", "player", "players", "records", "videos"];
const LIB_UP = {
  regex: "^@/(components|app)(/|$)",
  message: "lib는 화면 조각(components)과 라우트(app)를 모른다(ARCHITECTURE.md 2절). 필요한 값은 lib로 옮긴다.",
};
const APP_FROM_COMPONENTS = {
  regex: "^@/app(/|$)",
  message: "화면 조각은 라우트 폴더(app)를 모른다(ARCHITECTURE.md 2절). 서버 함수는 lib/actions에 둔다.",
};
const UP_RELATIVE = {
  regex: "^\\.\\./",
  message: "위 폴더로 올라가는 상대 경로 대신 @/ 경로를 쓴다(폴더 방향 규칙이 @/ 경로로 검사한다).",
};
const SHARED_TO_AREA = {
  regex: "^(@/components/|\\./)[^/]+/",
  message: "공용 조각은 화면 영역 폴더(home·my …)를 모른다(ARCHITECTURE.md 2절). 그 조각도 여러 영역이 쓰면 공용 자리로 옮긴다.",
};
const otherArea = (area) => ({
  regex: `^@/components/(?!${area}/)[^/]+/`,
  message: `화면 영역 폴더(${area})는 다른 영역 폴더를 모른다(ARCHITECTURE.md 2절). 두 영역이 쓰는 조각은 공용 자리(src/components/ 바로 아래)로 옮긴다.`,
});


/*
 * 리뷰에서 되풀이된 지적(이슈 #620): 정해 둔 한 곳 밖에서 같은 값·같은 판별을 다시 쓰면 막는다.
 * 고칠 때 한 곳만 고쳐지고 나머지가 어긋나는 일을 리뷰 전에 잡는다. allow는 그 일을 맡은 파일이라 늘 허용하고,
 * frozen은 규칙을 넣을 때 이미 어기던 파일이다(얼림). 얼린 파일은 그 일을 맡은 곳으로 옮겨 목록에서 지운다. 목록을 늘리지 않는다.
 */
const TAB_BAR_MSG =
  "화면 아래 여백(브라우저 홈 표시줄·아이폰 앱 탭 막대)은 globals.css의 var(--screen-bottom-inset)·var(--app-tab-bar)로만 쓴다. 높이 숫자(84px)나 safe-area-inset-bottom을 따로 적으면 값이 바뀔 때 한 곳만 고쳐진다.";
const DATA_APP_MSG =
  "앱(웹뷰) 안인지는 lib/app.ts(isInApp·isIosApp·useInApp)로, 모양은 globals.css의 in-app·in-ios-app 변형으로 가른다. data-app을 직접 읽지 않는다.";
const HISTORY_MSG =
  "창을 열고 닫을 때의 주소 기록은 lib/useHistorySheet.ts로 다룬다. history.pushState·replaceState를 직접 부르면 뒤로 가기·앱 돌아오기(router.refresh) 처리가 어긋난다.";
const API_BASE_MSG = "api 주소는 lib/apiUrl.ts의 apiUrl()로 만든다. process.env.API_BASE_URL을 직접 읽으면 기본 주소가 바뀔 때 한 곳만 고쳐진다.";
const ID_MSG = "선수·기사 번호 검사는 lib/ids.ts의 정규식(PLAYER_ID 등)을 쓴다. 같은 정규식을 복사하지 않는다.";

const RESTRICTED = {
  // 글자 크기 역할 토큰(위). 공유 그림(1200×630 OG 이미지)은 화면 글자가 아니라 그림이라 대상 밖
  typeScale: {
    allow: ["src/app/opengraph-image.tsx", "src/app/**/og/**", "src/lib/og.tsx"],
    selectors: [
      { selector: `Literal[value=/${ARBITRARY}/]`, message: TYPE_MSG },
      { selector: `TemplateElement[value.raw=/${ARBITRARY}/]`, message: TYPE_MSG },
      { selector: `Literal[value=/${DEFAULT_SCALE}/]`, message: TYPE_MSG },
      { selector: `TemplateElement[value.raw=/${DEFAULT_SCALE}/]`, message: TYPE_MSG },
      { selector: `Literal[value=/${ROLE_SLASH}/]`, message: ROLE_SLASH_MSG },
      { selector: `TemplateElement[value.raw=/${ROLE_SLASH}/]`, message: ROLE_SLASH_MSG },
      { selector: "JSXAttribute[name.name='style'] Property[key.name='fontSize']", message: TYPE_MSG },
      { selector: "JSXAttribute[name.name='style'] Property[key.value='fontSize']", message: TYPE_MSG },
    ],
  },
  // 아이폰 탭 막대 높이와 홈 표시줄 안전 영역. 그래프 폭 같은 다른 84px은 막지 않는다(아래쪽 여백·calc 안의 84px만)
  tabBar: {
    allow: [],
    selectors: [
      { selector: "Literal[value=/safe-area-inset-bottom/]", message: TAB_BAR_MSG },
      { selector: "TemplateElement[value.raw=/safe-area-inset-bottom/]", message: TAB_BAR_MSG },
      { selector: `Literal[value=/${TAB_BAR_PX}/]`, message: TAB_BAR_MSG },
      { selector: `TemplateElement[value.raw=/${TAB_BAR_PX}/]`, message: TAB_BAR_MSG },
      { selector: `Property[key.name=${BOTTOM_PROPS}][value.value=84]`, message: TAB_BAR_MSG },
      { selector: `Property[key.name=${BOTTOM_PROPS}][value.value='84px']`, message: TAB_BAR_MSG },
      { selector: "BinaryExpression[operator='+'] > Literal[value=84]", message: TAB_BAR_MSG },
    ],
  },
  dataApp: {
    allow: ["src/lib/app.ts"],
    selectors: [
      { selector: `Literal[value=/${DATA_APP}/]`, message: DATA_APP_MSG },
      { selector: `TemplateElement[value.raw=/${DATA_APP}/]`, message: DATA_APP_MSG },
      { selector: "JSXAttribute[name.name='data-app']", message: DATA_APP_MSG },
      { selector: "MemberExpression[object.property.name='dataset'][property.name='app']", message: DATA_APP_MSG },
    ],
  },
  history: {
    // LoginFinisher는 창이 아니라 로그인 실패 표시(?login=failed)를 주소에서 지운다
    allow: ["src/lib/useHistorySheet.ts", "src/components/LoginFinisher.tsx"],
    // 훅보다 먼저 만든 창들(useHistorySheet 머리 주석). 훅으로 옮기면 지운다
    frozen: ["src/components/SeasonReportRows.tsx", "src/components/home/LinkedTeams.tsx", "src/components/player/GameCalendar.tsx"],
    selectors: [
      { selector: "CallExpression[callee.property.name=/^(pushState|replaceState)$/]", message: HISTORY_MSG },
      { selector: "CallExpression[callee.property.value=/^(pushState|replaceState)$/]", message: HISTORY_MSG },
    ],
  },
  apiBase: {
    allow: ["src/lib/apiUrl.ts"],
    selectors: [
      { selector: "MemberExpression[object.object.name='process'][object.property.name='env'][property.name='API_BASE_URL']", message: API_BASE_MSG },
      { selector: "MemberExpression[object.object.name='process'][object.property.name='env'][property.value='API_BASE_URL']", message: API_BASE_MSG },
      { selector: "VariableDeclarator[init.object.name='process'][init.property.name='env'] Property[key.name='API_BASE_URL']", message: API_BASE_MSG },
    ],
  },
  idPattern: {
    allow: ["src/lib/ids.ts"],
    selectors: [
      { selector: `Literal[regex.pattern=/${ID_REGEX}/]`, message: ID_MSG },
      { selector: `Literal[value=/${ID_REGEX}/]`, message: ID_MSG },
      { selector: `TemplateElement[value.raw=/${ID_REGEX}/]`, message: ID_MSG },
    ],
  },
};

// no-restricted-syntax는 규칙 하나라 뒤 묶음이 앞 묶음을 통째로 덮는다. 그래서 예외 파일마다 '그 파일에 걸리는 묶음만' 다시 적은 설정을 만든다.
// 예외 목록끼리 같은 파일을 가리키지 않게 한다(글롭 src/app/**/og/** 아래 파일을 다른 묶음에 적으면 뒤 설정이 앞 예외를 지운다)
const exempt = (group) => [...group.allow, ...(group.frozen ?? [])];
const selectorsFor = (file) =>
  Object.values(RESTRICTED)
    .filter((group) => !exempt(group).includes(file))
    .flatMap((group) => group.selectors);
const exceptionFiles = [...new Set(Object.values(RESTRICTED).flatMap(exempt))];
const restrictedSyntax = [
  { files: ["src/**/*.{ts,tsx}"], ignores: exceptionFiles, rules: { "no-restricted-syntax": ["error", ...selectorsFor(null)] } },
  ...exceptionFiles.map((file) => ({ files: [file], rules: { "no-restricted-syntax": ["error", ...selectorsFor(file)] } })),
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...restrictedSyntax,
  /*
   * 타입 정보를 쓰는 규칙(이슈 #620, 리뷰에서 되풀이된 '새 종류 값'·'늘 참인 조건' 지적).
   * switch-exhaustiveness-check: 상태처럼 값이 정해진 타입을 switch로 가를 때 빠진 값이 있으면 실패한다. default가 있어도 값을 모두
   * 적는다(default는 웹이 아직 모르는 새 값을 받는 자리로 남긴다). 새 값이 api 타입에 생기면 가르는 곳을 모두 lint가 알려 준다.
   * no-unnecessary-condition: 타입상 늘 참·늘 거짓인 조건. 넣을 때 41곳이 걸려 경고로 둔다. 옛 api 응답·빈 값을 막는 일부러 둔
   * 검사도 걸리니 경고를 보고 지우기 전에 api가 정말 그 값을 늘 주는지 확인한다
   */
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unnecessary-condition": "warn",
    },
  },
  // 폴더 방향(ARCHITECTURE.md 2절): app(라우트) → components → lib. lib는 components·app을, components는 app을 모른다.
  // components 바로 아래 공용 조각은 영역 폴더를, 영역 폴더(home·my …)는 다른 영역 폴더를 모른다. 두 영역이 쓰는 조각은 공용 자리로 옮긴다.
  // 위 폴더로 올라가는 상대 경로(../)는 쓰지 않는다(@/ 경로로만 부르면 아래 규칙이 빠짐없이 본다).
  // 같은 파일에 여러 묶음이 걸리면 뒤 묶음의 설정이 앞 묶음을 덮으므로, 묶음마다 필요한 규칙을 모두 적는다.
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [LIB_UP, UP_RELATIVE] }],
    },
  },
  {
    files: ["src/components/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [APP_FROM_COMPONENTS, UP_RELATIVE, SHARED_TO_AREA] }],
    },
  },
  ...AREAS.map((area) => ({
    files: [`src/components/${area}/**/*.{ts,tsx}`],
    rules: {
      "no-restricted-imports": ["error", { patterns: [APP_FROM_COMPONENTS, UP_RELATIVE, otherArea(area)] }],
    },
  })),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
