import type { HlsSource } from "@videojs/react/media/hlsjs-video";

let native: boolean | undefined;

/**
 * HLS 영상을 어느 길로 틀지(영상 메뉴와 경기 상세 창, 이슈 #512). Apple 기기면 "native"(기기 내장 HLS), 아니면 undefined(hls.js).
 *
 * hls.js는 ManagedMediaSource가 있으면 그쪽으로 영상을 넣는다(아이폰, 아이패드, 맥 Safari). 그런데 실제 아이폰 앱에서 이 길로는
 * 쇼츠가 아예 재생되지 않았다(12-09, 시뮬레이터에서는 재생됨). iOS 27의 ManagedMediaSource가 재생 시작 직후 멈추는 보고가 있고
 * hls.js 없이도 재현된다(video-dev/hls.js#8177). 이 기기들은 HLS를 스스로 틀 수 있으니 그 길로 보낸다.
 * 크롬·안드로이드 등은 hls.js 그대로다. 기기 내장 HLS는 540p 상한(maxAutoResolution)을 따르지 않고 화질을 스스로 고른다.
 */
export function hlsPlayback(): "native" | undefined {
  if (typeof window === "undefined") return undefined;
  native ??=
    "ManagedMediaSource" in window &&
    document.createElement("video").canPlayType("application/vnd.apple.mpegurl") !== "";
  return native ? "native" : undefined;
}

/** hls.js가 재생목록을 받을 때 쓰는 로더 클래스(설정의 pLoader)와 그 생성자가 받는 hls.js 설정. hls.js를 직접 불러오지 않고 플레이어 타입에서 꺼낸다 */
type PlaylistLoaderClass = NonNullable<NonNullable<NonNullable<HlsSource["engine"]>["hlsJs"]>["pLoader"]>;
type HlsConfig = ConstructorParameters<PlaylistLoaderClass>[0];

/**
 * 매니페스트 글에서 자막·캡션 트랙의 '기본으로 켜기'(DEFAULT=YES)를 DEFAULT=NO로 바꾼다(이슈 #546).
 *
 * MLB 하이라이트 매니페스트는 영어 자막(WebVTT, 'Bouncing ball left side' 같은 중계 설명)을 DEFAULT=YES로 둔다.
 * hls.js는 이 표시를 보고 자막을 골라 받고, 플레이어(Video.js)는 그 트랙을 기본 트랙(<track default>)으로 만들어 브라우저가 저절로 켠다.
 * 그래서 hls.js로 트는 안드로이드·PC 크롬에서만 자막이 기본으로 보였다. Apple 기기(아이폰·아이패드·맥 Safari)는 기기 내장 HLS로 틀어
 * 이 로더를 거치지 않고 기기가 자막을 정한다. 아이폰 앱에서는 꺼져 있었다(12-09 확인. 맥 Safari·아이패드는 확인하지 않았다).
 * 12-09 정함(자율 모드라 추천대로): 아이폰처럼 기본으로 숨긴다. 표시만 떼므로 자막 트랙은 남아, 경기 상세 창 조작부의 자막 단추로 켤 수 있다.
 */
function withoutDefaultSubtitles(manifest: string): string {
  return manifest.replace(/^#EXT-X-MEDIA:.*\bTYPE=(?:SUBTITLES|CLOSED-CAPTIONS)\b.*$/gm, (line) =>
    line.replace(/([:,])DEFAULT=YES(?=[,\r]|$)/, "$1DEFAULT=NO"),
  );
}

/**
 * 첫 매니페스트를 받으면 withoutDefaultSubtitles를 거쳐 hls.js에 넘기는 재생목록 로더. 받는 일은 hls.js 기본 로더(config.loader)가 그대로 한다.
 * hls.js는 `new pLoader(config)`로 만들고, 생성자가 객체를 돌려주면 그 객체가 new의 결과가 된다(hls.js 문서의 pLoader 예처럼 load만 바꾼다).
 * 기본 로더를 상속하지 않고 설정에서 꺼내는 것은 이 파일이 hls.js 본체(약 640KB)를 불러오지 않게 하려서다(영상을 띄울 때 받는다, 이슈 #518)
 */
class NoDefaultSubtitlesLoader {
  constructor(config: HlsConfig) {
    const loader = new config.loader(config) as InstanceType<PlaylistLoaderClass>;
    const load = loader.load.bind(loader);
    loader.load = (context, loaderConfig, callbacks) => {
      if (context.type !== "manifest") return load(context, loaderConfig, callbacks);
      load(context, loaderConfig, {
        ...callbacks,
        onSuccess: (response, stats, loadedContext, networkDetails) => {
          if (typeof response.data === "string") response.data = withoutDefaultSubtitles(response.data);
          callbacks.onSuccess(response, stats, loadedContext, networkDetails);
        },
      });
    };
    return loader;
  }
}

/**
 * hls.js 설정(영상 메뉴와 경기 상세 창이 함께 쓴다): 자막을 기본으로 켜지 않는다(withoutDefaultSubtitles).
 * 기기 내장 HLS(hlsPlayback "native")는 이 설정을 읽지 않는다. 늘 같은 객체를 넘긴다(플레이어는 이 설정이 바뀌면 hls.js를 새로 만든다)
 */
export const HLS_ENGINE: HlsSource["engine"] = {
  hlsJs: { pLoader: NoDefaultSubtitlesLoader as unknown as PlaylistLoaderClass },
};
