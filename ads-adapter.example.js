/* 激励视频广告适配层（示例）
 *
 * 游戏只认一个接口：
 *   window.DeepSeaAds = { showRewarded(placement) → Promise<boolean> }
 *   返回 true 表示玩家看完了广告，游戏才发奖励；false 或抛错都不发。
 * placement 是广告位名字：'free'（主页免费金币）、'relief'（救济金）、'sign'（签到翻倍）、'boss'（Boss 再领一份）、'offline'（离线收益双倍），
 * 可以用来在广告后台区分数据。
 *
 * 用法：在广告平台建好激励视频广告位，把下面的写法按平台文档改好，存成 ads-adapter.js，
 * 然后在 index.html 里放在 game.js 前面：
 *   <script src="ads-adapter.js"></script>
 *   <script src="game.js"></script>
 * 不加载适配层时，游戏会播放 3 秒的“测试广告”，方便开发。
 *
 * 下面是小游戏平台常见的写法（createRewardedVideoAd + onClose 里看 isEnded）。
 * TapTap 小游戏、微信小游戏、抖音小游戏的接口名字和参数各不相同，也会更新，一定要以平台最新文档为准。
 */
(function () {
  // 平台全局对象：按实际平台改，例如 TapTap 小游戏、微信小游戏、抖音小游戏各有自己的全局对象
  var api = window.tap || window.wx || window.tt;
  if (!api || !api.createRewardedVideoAd) return; // 不在小游戏环境：不注册，游戏用测试广告

  var AD_UNIT_ID = '在广告后台创建的激励视频广告位 ID';
  var ad = api.createRewardedVideoAd({ adUnitId: AD_UNIT_ID });
  var pending = null;

  ad.onClose(function (res) {
    // 有的平台旧版本 onClose 不带参数，视为看完
    var ended = !res || res.isEnded !== false;
    if (pending) { pending(ended); pending = null; }
  });
  ad.onError(function () {
    if (pending) { pending(false); pending = null; }
  });

  window.DeepSeaAds = {
    showRewarded: function (placement) {
      return new Promise(function (resolve) {
        pending = resolve;
        ad.show().catch(function () {
          // 第一次可能还没加载好：先加载再播
          return ad.load().then(function () { return ad.show(); });
        }).catch(function () {
          if (pending) { pending(false); pending = null; }
        });
      });
    },
  };
})();
