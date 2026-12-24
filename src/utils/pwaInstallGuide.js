// 「添加到主屏幕」分步教程数据：iOS（Safari）与 Android（Chrome / 其他浏览器）
// 单独抽为纯数据模块，便于渲染与单元测试。
export const PWA_GUIDE_TIPS = [
  '在微信 / QQ / 抖音等 App 内置浏览器里打开时，界面右上角只有「…」，需要先选「在浏览器打开」，再按下面的步骤操作。',
  'iOS 必须使用 Safari（其他浏览器没有「添加到主屏幕」菜单）。',
  '当前站点若是 http:// 地址，Android Chrome 可能只提供「添加到主屏幕」（桌面快捷方式）；配置 HTTPS 后才会出现完整的「安装应用」。',
  '添加到主屏幕后，桌面图标名称为「Omni-Tune」，打开后为全屏独立窗口，不显示浏览器地址栏。',
]

export const PWA_IOS_STEPS = [
  {
    key: 'ios-open',
    title: '用 Safari 打开本页面，点地址栏的「页面菜单」',
    description:
      '必须是系统自带的 Safari。在微信 / QQ 里点开链接时，先点右上角「…」→「在默认浏览器中打开」。打开后点底部地址栏最左边的「页面菜单」按钮（图标像几条横线）。',
    illustration: 'ios-safari',
    screenshot: '/guide/ios-page-menu.png',
    screenshotAlt: 'Safari 底部地址栏左侧的页面菜单按钮，红色箭头指向它',
  },
  {
    key: 'ios-share',
    title: '在弹出的菜单里点「共享」',
    description: '在页面菜单里找到第一项「共享」（方框 + 向上箭头的图标），点它打开分享菜单。',
    illustration: 'ios-share',
    screenshot: '/guide/ios-share.png',
    screenshotAlt: 'Safari 页面菜单，红色箭头指向第一项「共享」',
  },
  {
    key: 'ios-add',
    title: '在分享菜单里向上滑，点「添加到主屏幕」',
    description:
      '分享菜单弹出后手指向上滑动，在「添加到个人收藏」「在页面上查找」下方找到「添加到主屏幕」（图标是方框里一个加号），点它。',
    illustration: 'ios-add',
    screenshot: '/guide/ios-add-home.png',
    screenshotAlt: '分享菜单，红色箭头指向「添加到主屏幕」',
  },
  {
    key: 'ios-confirm',
    title: '点右上角「添加」',
    description: '确认名称为「Omni-Tune」后，点右上角的「添加」即可。',
    illustration: 'ios-confirm',
  },
  {
    key: 'ios-done',
    title: '回到桌面打开 Omni-Tune',
    description: '桌面会出现一个 Omni-Tune 图标，点开即是全屏独立应用，不再显示地址栏。',
    illustration: 'done',
  },
]

export const PWA_ANDROID_STEPS = [
  {
    key: 'android-open',
    title: '用 Chrome 打开本页面',
    description:
      '推荐使用 Chrome。其他浏览器（Edge、小米/华为自带浏览器等）菜单名称可能叫「添加到桌面」或「添加至主屏幕」，步骤类似。',
    illustration: 'android-chrome',
  },
  {
    key: 'android-menu',
    title: '点右上角的「⋮」菜单',
    description: '在 Chrome 右上角点三个竖点的菜单按钮。',
    illustration: 'android-menu',
  },
  {
    key: 'android-install',
    title: '点「安装应用」或「添加到主屏幕」',
    description:
      '菜单里找到「安装应用」（部分版本显示「添加到主屏幕」）。如果页面下方直接弹出了安装提示条，也可以直接点「安装」。',
    illustration: 'android-add',
  },
  {
    key: 'android-confirm',
    title: '确认安装',
    description: '在弹窗里点「安装」，等待几秒完成。',
    illustration: 'android-confirm',
  },
  {
    key: 'android-done',
    title: '在桌面或应用列表里打开 Omni-Tune',
    description: '图标名为「Omni-Tune」，打开后同样是全屏独立窗口。',
    illustration: 'done',
  },
]
