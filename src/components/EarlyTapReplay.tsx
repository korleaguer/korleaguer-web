/**
 * React가 붙기 전(hydration 전)에 누른 버튼을, 붙은 뒤 한 번 대신 눌러 준다(#520).
 * 화면이 그려진 뒤 React가 버튼에 동작을 붙이기까지 빠른 기기에서도 0.2~0.8초가 걸린다. 그사이 누른 버튼은 아무 일도 안 해서
 * '버튼이 안 먹는다'고 느꼈다. 앱은 화면을 넘길 때마다 웹을 새로 받아서 매 화면 이 구간이 생긴다.
 * - 다루는 것: 버튼 모양 요소(button, role=button·tab·radio·switch·checkbox·option)만. 링크는 브라우저·앱이 그대로 옮긴다.
 *   폼을 보내는 버튼은 브라우저가 폼을 보내므로 건드리지 않는다. 꺼진 버튼도 건드리지 않는다.
 * - React가 문서에 붙은 뒤(문서에 __reactContainer$ 표시)의 누름은 React가 스스로 다룬다(아직 안 붙은 묶음도 React가 다시 보낸다).
 * - 마지막 누름 하나만 기억한다. 그 요소에 React 표시(__reactProps$)가 붙으면 click()을 한 번 부른다. 3초가 지나거나 요소가
 *   문서에서 빠지면 버린다.
 * React보다 먼저 들어야 해서 head 안 인라인 스크립트다
 */
const SCRIPT = `(function () {
  var BUTTONS = 'button,[role="button"],[role="tab"],[role="radio"],[role="switch"],[role="checkbox"],[role="option"]';
  function marked(node, prefix) {
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) if (keys[i].lastIndexOf(prefix, 0) === 0) return true;
    return false;
  }
  var pending = null;
  var since = 0;
  function check() {
    if (!pending) return;
    if (!pending.isConnected || Date.now() - since > 3000) { pending = null; return; }
    if (marked(pending, "__reactProps$")) {
      var target = pending;
      pending = null;
      target.click();
      return;
    }
    requestAnimationFrame(check);
  }
  addEventListener("click", function (event) {
    if (!event.isTrusted || marked(document, "__reactContainer$")) return;
    var start = event.target;
    if (!start || !start.closest) return;
    var target = start.closest(BUTTONS);
    if (!target || target.closest("a[href]")) return;
    if (target.disabled || target.getAttribute("aria-disabled") === "true") return;
    if (target.tagName === "BUTTON" && target.type === "submit" && target.form) return;
    var waiting = pending;
    pending = target;
    since = Date.now();
    if (!waiting) requestAnimationFrame(check);
  }, true);
})();`;

export default function EarlyTapReplay() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
